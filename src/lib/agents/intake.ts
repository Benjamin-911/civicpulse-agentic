import { z } from "zod";
import { NEIGHBORHOOD_NAMES } from "../neighborhoods";
import {
  categoryScore,
  inferCategory,
  inferNeighborhood,
  inferUrgency,
  redactContact,
  truncate,
} from "../logic";
import { geminiJson, isDemoMode } from "../llm";
import {
  CATEGORIES,
  URGENCIES,
  type AgentOptions,
  type AgentResult,
  type IntakeOutput,
  type Report,
} from "../types";

const intakeSchema = z.object({
  summary: z.string().min(1).max(220),
  category: z.enum(CATEGORIES),
  neighborhood: z.string().min(1).max(60),
  locationText: z.string().max(160).default(""),
  urgency: z.enum(URGENCIES),
  clarification: z.string().max(200).default(""),
  redactedText: z.string().max(2000).default(""),
  reason: z.string().max(260).default(""),
  confidence: z.number().min(0).max(1),
});

const SYSTEM = [
  "You are the intake agent for CivicPulse, a civic reporting desk in Freetown, Sierra Leone.",
  "Read one resident report and return structured JSON.",
  "Use plain, neutral language. Never invent a street, a cause, or a timeline.",
  "A summary is one sentence under 180 characters and contains no phone number or email.",
  "Critical urgency means immediate danger to life or safety. High means a serious service failure affecting many people.",
  "Ask a clarification only when the report has no usable place or no specific problem.",
  "Streetlights, potholes, footpaths, kerbs and road hazards belong to the roads desk.",
  "Noise, nuisance and private disputes with no service failure belong to other.",
  "If the resident chose a category, keep it unless the text clearly belongs to another desk.",
].join(" ");

function firstSentence(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  const match = clean.match(/^.{0,180}?[.!?](?:\s|$)/);
  return truncate(match ? match[0].trim() : clean, 180);
}

function deterministic(report: Report): AgentResult<IntakeOutput> {
  const inferred = inferCategory(report.text, report.category);
  // A resident who picked a category is at the scene; keep their choice when
  // the text supports it at all. The routing desk can still reassign later.
  const requested =
    report.category !== "other" && categoryScore(report.text, report.category) > 0
      ? report.category
      : null;
  const category = requested ?? inferred;
  const neighborhood = inferNeighborhood(report.text, report.neighborhood);
  const urgency = inferUrgency(report.text);
  const redactedText = redactContact(report.text);
  const summary = firstSentence(redactedText);
  const clarification =
    redactedText.length < 70
      ? "Which street or landmark is closest to this?"
      : null;
  const confidence = redactedText.length >= 120 ? 0.72 : redactedText.length >= 70 ? 0.62 : 0.45;
  const keptChoice = requested !== null && requested !== inferred;

  return {
    output: {
      summary,
      category,
      neighborhood,
      locationText: null,
      urgency,
      clarification,
      redactedText,
      confidence,
    },
    reasoning: keptChoice
      ? `Kept the resident's ${category} choice (the text also fits ${inferred}); ${neighborhood}, ${urgency} urgency.`
      : `Rules matched ${category} in ${neighborhood}; urgency set to ${urgency}.`,
    confidence,
    model: "rules-v1",
    status: "fallback",
  };
}

export async function runIntake(
  report: Report,
  options: AgentOptions = {},
): Promise<AgentResult<IntakeOutput>> {
  const fallback = deterministic(report);
  if (options.demo || isDemoMode()) return fallback;

  const llm = await geminiJson<unknown>({
    system: SYSTEM,
    deadline: options.deadline,
    prompt: [
      `Resident's report: ${report.text}`,
      `Resident's area choice: ${report.neighborhood}`,
      `Resident's category choice: ${report.category}`,
      `Known areas: ${NEIGHBORHOOD_NAMES.join(", ")}`,
      "If the report names a known area, use it. If not, keep the resident's choice.",
      "Return the JSON object described by the schema.",
    ].join("\n"),
    schema: {
      type: "OBJECT",
      properties: {
        summary: { type: "STRING" },
        category: { type: "STRING", enum: [...CATEGORIES] },
        neighborhood: { type: "STRING" },
        locationText: { type: "STRING" },
        urgency: { type: "STRING", enum: [...URGENCIES] },
        clarification: { type: "STRING" },
        redactedText: { type: "STRING" },
        reason: { type: "STRING" },
        confidence: { type: "NUMBER" },
      },
      required: [
        "summary",
        "category",
        "neighborhood",
        "urgency",
        "clarification",
        "redactedText",
        "reason",
        "confidence",
      ],
    },
  });

  if (!llm.ok) {
    return {
      ...fallback,
      reasoning: `${fallback.reasoning} The model was unavailable (${llm.code}), so the rules path handled it.`,
    };
  }

  const parsed = intakeSchema.safeParse(llm.data);
  if (!parsed.success) {
    return {
      ...fallback,
      reasoning: `${fallback.reasoning} The model's JSON did not validate, so the rules path handled it.`,
    };
  }

  const data = parsed.data;
  const neighborhood = NEIGHBORHOOD_NAMES.includes(data.neighborhood)
    ? data.neighborhood
    : fallback.output.neighborhood;
  const locationText = data.locationText.trim() || null;
  const clarification = data.clarification.trim() || null;
  const redactedText = data.redactedText.trim() || fallback.output.redactedText;

  return {
    output: {
      summary: data.summary.trim(),
      category: data.category,
      neighborhood,
      locationText,
      urgency: data.urgency,
      clarification,
      redactedText,
      confidence: data.confidence,
    },
    reasoning:
      data.reason.trim() ||
      `Classified as ${data.category} in ${neighborhood}; urgency ${data.urgency}.`,
    confidence: data.confidence,
    model: llm.model,
    status: llm.attempts > 1 ? "retry" : "ok",
  };
}
