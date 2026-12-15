import { z } from "zod";
import { buildCitizenMessage, computeSla, formatDue } from "../logic";
import { geminiJson, isDemoMode } from "../llm";
import type {
  Agency,
  AgentOptions,
  AgentResult,
  FollowupOutput,
  Report,
} from "../types";

const followupSchema = z.object({
  citizenMessage: z.string().min(20).max(420),
  confidence: z.number().min(0).max(1),
});

const SYSTEM = [
  "You are the follow-up agent for CivicPulse, a civic reporting desk.",
  "Write one short, plain-language message to the resident.",
  "Thank them, name the agency, state the response target, mention any linked duplicate, and include the public ID.",
  "Do not promise a fix. Do not invent a timeline beyond the response target. Do not include a phone number.",
  "Never say the agency has received, seen, accepted or started the report: in this prototype the case is recorded and routed to the agency's desk, not delivered.",
].join(" ");

function deterministic(
  report: Report,
  agency: Agency,
  dueAt: string,
  slaHours: number,
  duplicateOf: string | null,
): AgentResult<FollowupOutput> {
  const citizenMessage = buildCitizenMessage({
    publicId: report.publicId,
    agencyName: agency.name,
    dueAt,
    duplicateOf,
  });

  return {
    output: {
      slaHours,
      dueAt,
      citizenMessage,
      confidence: 0.86,
    },
    reasoning: `Computed a ${slaHours}h response target (${formatDue(dueAt)}) and wrote a plain-language update.`,
    confidence: 0.86,
    model: "rules-v1",
    status: "ok",
  };
}

export async function runFollowup(
  report: Report,
  agency: Agency,
  options: AgentOptions = {},
): Promise<AgentResult<FollowupOutput>> {
  const slaHours = computeSla(agency.slaHours, report.urgency);
  const dueAt = new Date(
    new Date(report.updatedAt).getTime() + slaHours * 3_600_000,
  ).toISOString();
  const fallback = deterministic(
    report,
    agency,
    dueAt,
    slaHours,
    report.duplicateOf,
  );

  if (options.demo || isDemoMode()) return fallback;

  const llm = await geminiJson<unknown>({
    system: SYSTEM,
    deadline: options.deadline,
    prompt: [
      `Report ${report.publicId} in ${report.neighborhood}: ${report.summary ?? report.text}`,
      `Agency: ${agency.name}. Urgency: ${report.urgency}. Response target: ${formatDue(dueAt)} (${slaHours}h).`,
      report.duplicateOf
        ? `This report is linked to the earlier case ${report.duplicateOf}.`
        : "This is a new case, not a duplicate.",
      "Write the resident message.",
    ].join("\n"),
    schema: {
      type: "OBJECT",
      properties: {
        citizenMessage: { type: "STRING" },
        confidence: { type: "NUMBER" },
      },
      required: ["citizenMessage", "confidence"],
    },
  });

  if (!llm.ok) {
    return {
      ...fallback,
      reasoning: `${fallback.reasoning} The model was unavailable (${llm.code}), so the rules path handled it.`,
    };
  }

  const parsed = followupSchema.safeParse(llm.data);
  if (!parsed.success) {
    return {
      ...fallback,
      reasoning: `${fallback.reasoning} The model's JSON did not validate, so the rules path handled it.`,
    };
  }

  let citizenMessage = parsed.data.citizenMessage.trim();
  if (!citizenMessage.includes(report.publicId)) {
    citizenMessage = `${citizenMessage} Reference: ${report.publicId}.`;
  }

  return {
    output: {
      slaHours,
      dueAt,
      citizenMessage,
      confidence: parsed.data.confidence,
    },
    reasoning: `Wrote the resident update for ${agency.name}; response target ${formatDue(dueAt)}.`,
    confidence: parsed.data.confidence,
    model: llm.model,
    status: llm.attempts > 1 ? "retry" : "ok",
  };
}
