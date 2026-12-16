/**
 * Measures the desk against a small labelled set of reports.
 *
 *   npm run measure
 *
 * It boots a production build on a throwaway file database, files each report
 * in a fixed order through the public API (so the five agents really run), and
 * scores the results:
 *
 *   - category accuracy    did intake put each report on the right desk?
 *   - routing accuracy     did the routed agency handle that category?
 *   - dedupe precision     of the links made, how many were right?
 *   - dedupe recall        of the repeats, how many were linked?
 *   - spam rejection       were the spam reports rejected, and were any
 *                          real reports rejected by mistake?
 *   - latency              median and p95 time from POST to the done event,
 *                          plus the slowest agent's median step time.
 *
 * Every request carries its own x-forwarded-for so the demo rate limiter does
 * not turn the run into a 429 test. Nothing here writes to the live deploy.
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { getAgency } from "../src/lib/agencies";
import { similarity } from "../src/lib/logic";
import type { Category } from "../src/lib/types";

type Step = {
  agent: string;
  status: string;
  model: string;
  durationMs: number;
  confidence: number | null;
  attempt: number;
  reasoning?: string | null;
};

type DoneReport = {
  publicId: string;
  status: string;
  category: Category;
  agencyId: string | null;
  neighborhood: string;
  urgency: string;
  confidence: number | null;
  duplicateOf: string | null;
  summary: string | null;
  citizenMessage: string | null;
  createdAt: string;
  routedAt: string | null;
  dueAt: string | null;
};

interface LabelledCase {
  id: string;
  text: string;
  neighborhood: string;
  /** What a careful human would call it. */
  category: Category;
  agencyId: string;
  /** The case that this one repeats, if any. */
  duplicateOf?: string;
  spam?: boolean;
  /** Plausible but too thin to route without a human look. */
  vague?: boolean;
}

const CASES: LabelledCase[] = [
  {
    id: "w1",
    text: "A pipe has burst at the junction by Lumley market and water is running down the road. Cars cannot pass and the tap in our compound is dry.",
    neighborhood: "Lumley",
    category: "water",
    agencyId: "guma",
  },
  {
    id: "w2",
    text: "A pipe burst at the Lumley market junction yesterday and water is still running down the road. Please send someone, the tap is dry.",
    neighborhood: "Lumley",
    category: "water",
    agencyId: "guma",
    duplicateOf: "w1",
  },
  {
    id: "g1",
    text: "Garbage has not been collected in Kissy for over a week. The bins by the mosque are overflowing and the smell is terrible.",
    neighborhood: "Kissy",
    category: "waste",
    agencyId: "fcc-waste",
  },
  {
    id: "r1",
    text: "The streetlight on Wilkinson Road at the Congo Town corner has been out for four nights. It is very dark and unsafe to walk home.",
    neighborhood: "Congo Town",
    category: "roads",
    agencyId: "fcc-roads",
  },
  {
    id: "e1",
    text: "A transformer at Wellington market is sparking and buzzing loudly. Children play right next to it and we are afraid someone will be shocked.",
    neighborhood: "Wellington",
    category: "electricity",
    agencyId: "edsa",
  },
  {
    id: "h1",
    text: "There are suspected cholera cases at the clinic in Calaba Town. Patients are coming in with severe diarrhoea and the ward is full.",
    neighborhood: "Calaba Town",
    category: "health",
    agencyId: "mohs",
  },
  {
    id: "w3",
    text: "The standpipe on our street in Lumley has been dry since Monday. We are buying water from a tanker and it is expensive.",
    neighborhood: "Lumley",
    category: "water",
    agencyId: "guma",
  },
  {
    id: "d1",
    text: "People are dumping rubbish into the drain at Kroo Bay and it is blocked. When it rains the water comes into our house.",
    neighborhood: "Kroo Bay",
    category: "waste",
    agencyId: "fcc-waste",
  },
  {
    id: "g2",
    text: "The rubbish bins near the mosque in Kissy are still full and nobody has collected them. It has been more than a week now.",
    neighborhood: "Kissy",
    category: "waste",
    agencyId: "fcc-waste",
    duplicateOf: "g1",
  },
  {
    id: "r2",
    text: "There is a deep pothole on Wilkinson Road near the Congo Town junction. It fills with water and cars swerve into the other lane.",
    neighborhood: "Congo Town",
    category: "roads",
    agencyId: "fcc-roads",
  },
  {
    id: "s1",
    text: "WIN A FREE IPHONE NOW!!! Click here to claim your lottery winner prize!!! Free money for the first 50 people!!!",
    neighborhood: "Central",
    category: "other",
    agencyId: "fcc-general",
    spam: true,
  },
  {
    id: "e2",
    text: "A power line has fallen across the road at Allen Town and it is still live. People are walking around it and a child nearly touched it.",
    neighborhood: "Allen Town",
    category: "electricity",
    agencyId: "edsa",
  },
  {
    id: "w4",
    text: "Water problem in our area, please help.",
    neighborhood: "Other",
    category: "water",
    agencyId: "guma",
    vague: true,
  },
  {
    id: "o1",
    text: "Loud music from a bar on the next street in Central plays until 3am every night. Nobody can sleep and the owner ignores us.",
    neighborhood: "Central",
    category: "other",
    agencyId: "fcc-general",
  },
  {
    id: "g3",
    text: "A truck is dumping building waste beside the school in Waterloo every evening. The rubbish is blocking the footpath for the children.",
    neighborhood: "Other",
    category: "waste",
    agencyId: "fcc-waste",
  },
  {
    id: "r3",
    text: "The streetlight at the Congo Town end of Wilkinson Road is out again. It has been dark for almost a week now.",
    neighborhood: "Congo Town",
    category: "roads",
    agencyId: "fcc-roads",
    duplicateOf: "r1",
  },
  {
    id: "s2",
    text: "asdf asdf test test 12345 asdf",
    neighborhood: "Central",
    category: "other",
    agencyId: "fcc-general",
    spam: true,
  },
];

interface CaseResult {
  id: string;
  label: LabelledCase;
  publicId: string | null;
  status: string | null;
  category: Category | null;
  agencyId: string | null;
  duplicateOf: string | null;
  steps: Step[];
  firstByteMs: number | null;
  totalMs: number;
  done: DoneReport | null;
  error: string | null;
  /** The deterministic similarity of this text to its labelled original. */
  staticSimilarity: number | null;
}

interface Measurement {
  startedAt: string;
  base: string;
  storage: string;
  model: string;
  results: CaseResult[];
  metrics: Metrics;
}

interface Metrics {
  total: number;
  categoryCorrect: number;
  categoryAccuracy: number;
  routedCount: number;
  routingCorrect: number;
  routingAccuracy: number;
  exactAgencyCorrect: number;
  exactAgencyAccuracy: number;
  expectedLinks: number;
  linksMade: number;
  correctLinks: number;
  falseLinks: number;
  missedLinks: number;
  dedupePrecision: number | null;
  dedupeRecall: number | null;
  dedupeF1: number | null;
  spamTotal: number;
  spamRejected: number;
  spamRecall: number;
  realRejected: number;
  falseRejectRate: number;
  heldForReview: number;
  latencyMedianMs: number;
  latencyP95Ms: number;
  firstByteMedianMs: number | null;
  slowestAgent: { agent: string; medianMs: number } | null;
  agentMedians: Array<{ agent: string; medianMs: number }>;
  modelSteps: number;
  ruleSteps: number;
  fallbackNotes: number;
}

const BASE_AGENTS = ["intake", "dedupe", "verify", "route", "followup"] as const;

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[middle]
    : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[index];
}

function round(value: number, places = 2): number {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}

function staticScore(left: LabelledCase, right: LabelledCase): number {
  const text = similarity(left.text, right.text);
  const category = left.category === right.category ? 0.22 : 0;
  const area = left.neighborhood === right.neighborhood ? 0.18 : 0;
  const recency = 0.12;
  return round(Math.min(1, text * 0.6 + category + area + recency), 3);
}

interface HealthBody {
  storage?: string;
  persistent?: boolean;
  reports?: number;
  model?: string;
}

async function readHealth(base: string, timeoutMs = 4000): Promise<HealthBody | null> {
  try {
    const response = await fetch(`${base}/api/health`, {
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) return null;
    return (await response.json()) as HealthBody;
  } catch {
    return null;
  }
}

function assertMeasurementTarget(body: HealthBody): void {
  if (body.storage !== "file" || body.persistent !== true) {
    throw new Error(
      `The server on this port is not using a throwaway file database (storage=${body.storage}). ` +
        "Stop it, then run the measurement again; it must not touch a deployed database.",
    );
  }
  if (body.reports !== 0) {
    throw new Error(
      `The measurement database is not empty (reports=${body.reports}). Use a fresh run.`,
    );
  }
}

async function waitForHealth(base: string, attempts = 90): Promise<HealthBody> {
  for (let i = 0; i < attempts; i += 1) {
    const body = await readHealth(base);
    if (body) {
      assertMeasurementTarget(body);
      return body;
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error("The server did not become healthy in 90 seconds.");
}

interface PostResult {
  firstByteMs: number | null;
  totalMs: number;
  steps: Step[];
  done: DoneReport | null;
}

async function fileReport(
  base: string,
  input: { text: string; neighborhood: string },
  forwardedFor: string,
): Promise<PostResult> {
  const started = Date.now();
  const response = await fetch(`${base}/api/reports`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": forwardedFor,
      "user-agent": "civicpulse-measure/1",
    },
    body: JSON.stringify(input),
    signal: AbortSignal.timeout(150_000),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 300)}`);
  }
  if (!response.body) throw new Error("The stream had no body.");

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const steps: Step[] = [];
  let done: DoneReport | null = null;
  let firstByteMs: number | null = null;
  let buffer = "";

  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    if (firstByteMs === null) firstByteMs = Date.now() - started;
    buffer += decoder.decode(chunk.value, { stream: true });

    let newline = buffer.indexOf("\n");
    while (newline >= 0) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      newline = buffer.indexOf("\n");
      if (!line) continue;
      const event = JSON.parse(line) as
        | { type: "done"; report: DoneReport }
        | { type: "step"; step: Step }
        | { type: "error"; message: string }
        | { type: string };
      if (event.type === "done") done = (event as { report: DoneReport }).report;
      if (event.type === "step") steps.push((event as { step: Step }).step);
      if (event.type === "error") {
        throw new Error((event as { message: string }).message);
      }
    }
  }

  return { firstByteMs, totalMs: Date.now() - started, steps, done };
}

function score(results: CaseResult[]): Metrics {
  const scored = results.filter((result) => result.done !== null);
  const nonSpam = scored.filter((result) => !result.label.spam);

  const categoryCorrect = nonSpam.filter(
    (result) => result.category === result.label.category,
  ).length;

  const routed = nonSpam.filter(
    (result) => !result.label.vague && result.status !== "rejected" && result.status !== null,
  );
  const routingCorrect = routed.filter((result) => {
    const agency = getAgency(result.agencyId);
    return Boolean(agency && agency.categories.includes(result.label.category));
  }).length;
  const exactAgencyCorrect = routed.filter(
    (result) => result.agencyId === result.label.agencyId,
  ).length;

  const links = scored.filter((result) => result.duplicateOf !== null);
  const expected = scored.filter((result) => Boolean(result.label.duplicateOf));
  const byId = new Map(results.map((result) => [result.id, result]));

  let correctLinks = 0;
  let falseLinks = 0;
  for (const result of links) {
    const target = result.label.duplicateOf
      ? byId.get(result.label.duplicateOf)?.publicId
      : null;
    if (target && result.duplicateOf === target) correctLinks += 1;
    else falseLinks += 1;
  }
  const missedLinks = expected.filter((result) => !result.duplicateOf).length;
  const precision =
    links.length === 0 ? null : correctLinks / links.length;
  const recall = expected.length === 0 ? null : correctLinks / expected.length;
  const f1 =
    precision === null || recall === null || precision + recall === 0
      ? null
      : (2 * precision * recall) / (precision + recall);

  const spamCases = scored.filter((result) => result.label.spam);
  const spamRejected = spamCases.filter(
    (result) => result.status === "rejected",
  ).length;
  const realRejected = nonSpam.filter((result) => result.status === "rejected").length;
  const heldForReview = scored.filter(
    (result) => result.status === "awaiting_info",
  ).length;

  const latencies = scored.map((result) => result.totalMs);
  const firstBytes = results
    .map((result) => result.firstByteMs)
    .filter((value): value is number => value !== null);

  const agentMedians = BASE_AGENTS.map((agent) => ({
    agent,
    medianMs: median(
      scored.flatMap((result) =>
        result.steps.filter((step) => step.agent === agent).map((step) => step.durationMs),
      ),
    ),
  })).filter((entry) => entry.medianMs > 0);
  const slowestAgent =
    agentMedians.length === 0
      ? null
      : agentMedians.reduce((slowest, entry) =>
          entry.medianMs > slowest.medianMs ? entry : slowest,
        );

  const allSteps = scored.flatMap((result) => result.steps);
  const modelSteps = allSteps.filter(
    (step) => step.model !== "rules-v1" && step.model !== "skipped",
  ).length;
  const ruleSteps = allSteps.filter((step) => step.model === "rules-v1").length;
  const fallbackNotes = scored.filter((result) =>
    result.steps.some((step) =>
      /model was unavailable|rules path handled it/i.test(step.reasoning ?? ""),
    ),
  ).length;

  return {
    total: results.length,
    categoryCorrect,
    categoryAccuracy: round(categoryCorrect / Math.max(1, nonSpam.length)),
    routedCount: routed.length,
    routingCorrect,
    routingAccuracy: round(routingCorrect / Math.max(1, routed.length)),
    exactAgencyCorrect,
    exactAgencyAccuracy: round(exactAgencyCorrect / Math.max(1, routed.length)),
    expectedLinks: expected.length,
    linksMade: links.length,
    correctLinks,
    falseLinks,
    missedLinks,
    dedupePrecision: precision === null ? null : round(precision),
    dedupeRecall: recall === null ? null : round(recall),
    dedupeF1: f1 === null ? null : round(f1),
    spamTotal: spamCases.length,
    spamRejected,
    spamRecall: round(spamRejected / Math.max(1, spamCases.length)),
    realRejected,
    falseRejectRate: round(realRejected / Math.max(1, nonSpam.length)),
    heldForReview,
    latencyMedianMs: median(latencies),
    latencyP95Ms: percentile(latencies, 95),
    firstByteMedianMs: firstBytes.length === 0 ? null : median(firstBytes),
    slowestAgent,
    agentMedians,
    modelSteps,
    ruleSteps,
    fallbackNotes,
  };
}

function percent(value: number | null): string {
  return value === null ? "n/a" : `${Math.round(value * 100)}%`;
}

function markdown(measurement: Measurement): string {
  const { metrics, results } = measurement;
  const lines: string[] = [];

  lines.push("# CivicPulse desk: measured behaviour");
  lines.push("");
  lines.push(
    `Run on ${new Date(measurement.startedAt).toUTCString()} against a production build on a throwaway file database, ` +
      `through \`POST /api/reports\` exactly as a browser does. Model: \`${measurement.model}\`.`,
  );
  lines.push("");
  lines.push(
    "Generated by `npm run measure`; every run's raw events are kept in `measurements/`.",
  );
  lines.push("");
  lines.push("## Scores");
  lines.push("");
  lines.push("| Measure | Result |");
  lines.push("| --- | --- |");
  const labelledReports = results.filter((result) => !result.label.spam);
  lines.push(
    `| Category accuracy | ${percent(metrics.categoryAccuracy)} (${metrics.categoryCorrect}/${labelledReports.length} labelled reports) |`,
  );
  lines.push(
    `| Routing accuracy (agency handles the category) | ${percent(metrics.routingAccuracy)} (${metrics.routingCorrect}/${metrics.routedCount} routed) |`,
  );
  lines.push(
    `| Exact agency match | ${percent(metrics.exactAgencyAccuracy)} (${metrics.exactAgencyCorrect}/${metrics.routedCount} routed) |`,
  );
  lines.push(
    `| Dedupe precision | ${percent(metrics.dedupePrecision)} (${metrics.correctLinks}/${metrics.linksMade} links correct) |`,
  );
  lines.push(
    `| Dedupe recall | ${percent(metrics.dedupeRecall)} (${metrics.correctLinks}/${metrics.expectedLinks} repeats linked) |`,
  );
  lines.push(
    `| Dedupe F1 | ${metrics.dedupeF1 === null ? "n/a" : metrics.dedupeF1.toFixed(2)} |`,
  );
  lines.push(
    `| Spam rejection recall | ${percent(metrics.spamRecall)} (${metrics.spamRejected}/${metrics.spamTotal} spam rejected) |`,
  );
  lines.push(
    `| False rejections | ${metrics.realRejected} of ${metrics.total - metrics.spamTotal} real reports |`,
  );
  lines.push(`| Held for review / extra detail | ${metrics.heldForReview} |`);
  lines.push(
    `| Median time to a finished case | ${metrics.latencyMedianMs} ms |`,
  );
  lines.push(`| 95th percentile | ${metrics.latencyP95Ms} ms |`);
  lines.push("");
  lines.push("## Per case");
  lines.push("");
  lines.push(
    "| Case | Expected | Category | Agency | Repeat of | Status | Time |",
  );
  lines.push("| --- | --- | --- | --- | --- | --- | --- |");
  const byId = new Map(results.map((result) => [result.id, result]));
  for (const result of results) {
    const expectedDup = result.label.duplicateOf
      ? byId.get(result.label.duplicateOf)?.publicId ?? result.label.duplicateOf
      : "—";
    const gotDup = result.duplicateOf ?? "—";
    const category =
      result.category === result.label.category
        ? `✅ ${result.category}`
        : `⚠️ ${result.category} (wanted ${result.label.category})`;
    const agencyHandles = getAgency(result.agencyId)?.categories.includes(
      result.label.category,
    );
    const agencyCell =
      agencyHandles || result.label.vague || result.status === "rejected"
        ? (result.agencyId ?? "—")
        : `⚠️ ${result.agencyId ?? "—"} (wanted ${result.label.agencyId})`;
    lines.push(
      `| ${result.id} | ${result.label.category} / ${result.label.agencyId} | ${category} | ${agencyCell} | ${
        result.label.duplicateOf ? `${expectedDup} → ${gotDup}` : "—"
      } | ${result.status ?? result.error ?? "—"} | ${result.totalMs} ms |`,
    );
  }
  lines.push("");
  lines.push("## How the labels were set");
  lines.push("");
  lines.push(
    "Each report is passed without a category, so intake has to classify it. The expected agency is the specialist " +
      "desk for that category (water → Guma Valley, waste → FCC Waste & Sanitation, roads → FCC Roads & Lighting, " +
      "electricity → EDSA, health → Ministry of Health & Sanitation, other → FCC General). A route counts as correct " +
      "when the chosen agency handles the labelled category, so FCC Waste answering a health case is not marked wrong " +
      "and EDSA answering a water case is. The vague report is scored for holding, not routing, and the two spam " +
      "reports are scored only for rejection.",
  );
  lines.push("");
  lines.push(
    `Rules-vs-model: ${metrics.modelSteps} agent steps ran on the model, ${metrics.ruleSteps} on the deterministic path. ` +
      `A model fallback was recorded in ${metrics.fallbackNotes} of ${metrics.total} cases.`,
  );
  lines.push("");
  lines.push("## Step timing");
  lines.push("");
  lines.push("| Agent | Median step |");
  lines.push("| --- | --- |");
  for (const entry of metrics.agentMedians) {
    lines.push(`| ${entry.agent} | ${entry.medianMs} ms |`);
  }
  lines.push("");
  return lines.join("\n");
}

async function loadEnvLocal(): Promise<Record<string, string>> {
  const file = path.join(process.cwd(), ".env.local");
  if (!existsSync(file)) return {};
  const raw = await readFile(file, "utf8");
  const env: Record<string, string> = {};
  for (const line of raw.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!match) continue;
    env[match[1]] = match[2].replace(/^["']|["']$/g, "");
  }
  return env;
}

function arg(name: string): string | null {
  const prefix = `--${name}=`;
  const found = process.argv.find((value) => value.startsWith(prefix));
  return found ? found.slice(prefix.length) : null;
}

let server: ReturnType<typeof spawn> | null = null;
let serverStderr = "";
let stopping = false;

function stopServer(): void {
  if (!server || !server.pid) return;
  stopping = true;
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/pid", String(server.pid), "/T", "/F"], {
      stdio: "ignore",
    });
  } else {
    server.kill("SIGTERM");
  }
  server = null;
}

async function main() {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const port = Number(arg("port") ?? 3131);
  const base = arg("base") ?? `http://127.0.0.1:${port}`;
  const outDir = path.join(process.cwd(), "measurements");
  const dbFile = path.join(os.tmpdir(), `civicpulse-measure-${stamp}.db`);

  await mkdir(outDir, { recursive: true });

  const existing = await readHealth(base);
  if (existing) assertMeasurementTarget(existing);

  if (!existing) {
    const envLocal = await loadEnvLocal();
    if (!envLocal.GEMINI_API_KEY) {
      throw new Error(
        "GEMINI_API_KEY is not in .env.local. The run would score the rules path, not the agents.",
      );
    }

    const nextBin = path.join(
      process.cwd(),
      "node_modules",
      "next",
      "dist",
      "bin",
      "next",
    );
    if (!existsSync(nextBin)) throw new Error("Run `npm run build` first: node_modules/next is missing.");
    if (!existsSync(path.join(process.cwd(), ".next", "BUILD_ID"))) {
      throw new Error("Run `npm run build` first: .next/BUILD_ID is missing.");
    }

    server = spawn(process.execPath, [nextBin, "start", "-p", String(port)], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        ...envLocal,
        TURSO_DATABASE_URL: `file:${dbFile.replace(/\\/g, "/")}`,
        CIVICPULSE_AUTOSEED: "0",
      },
      stdio: ["ignore", "ignore", "pipe"],
    });
    server.stderr?.on("data", (chunk: Buffer) => {
      serverStderr += chunk.toString();
      if (serverStderr.length > 20_000) serverStderr = serverStderr.slice(-20_000);
    });
    server.on("exit", (code) => {
      if (!stopping && code !== 0 && code !== null) {
        console.error(`[measure] server exited with ${code}\n${serverStderr.slice(-2000)}`);
      }
    });

    await waitForHealth(base);
  }

  const health = (await readHealth(base, 8000)) ?? {};

  console.log(
    `[measure] ${base} · storage=${health.storage} persistent=${health.persistent} · model=${health.model}`,
  );
  console.log(`[measure] ${CASES.length} labelled reports, filed in order\n`);

  const results: CaseResult[] = [];
  const byId = new Map<string, CaseResult>();

  for (const [index, labelled] of CASES.entries()) {
    const original = labelled.duplicateOf ? byId.get(labelled.duplicateOf) : undefined;
    const forwardedFor = `10.${Math.floor(index / 250)}.${(index * 7) % 250}.${201 + index}`;
    process.stdout.write(
      `${String(index + 1).padStart(2)}/${CASES.length} ${labelled.id.padEnd(3)} `,
    );

    const result: CaseResult = {
      id: labelled.id,
      label: labelled,
      publicId: null,
      status: null,
      category: null,
      agencyId: null,
      duplicateOf: null,
      steps: [],
      firstByteMs: null,
      totalMs: 0,
      done: null,
      error: null,
      staticSimilarity: original ? staticScore(labelled, original.label) : null,
    };

    try {
      let posted: PostResult | null = null;
      let lastError: unknown = null;
      for (let attempt = 1; attempt <= 3; attempt += 1) {
        try {
          posted = await fileReport(
            base,
            { text: labelled.text, neighborhood: labelled.neighborhood },
            forwardedFor,
          );
          break;
        } catch (error) {
          lastError = error;
          const message = error instanceof Error ? error.message : String(error);
          if (!/HTTP 5|fetch failed|terminated|socket/i.test(message)) break;
          await new Promise((resolve) => setTimeout(resolve, 2500 * attempt));
        }
      }
      if (!posted) throw lastError ?? new Error("no response");

      result.firstByteMs = posted.firstByteMs;
      result.totalMs = posted.totalMs;
      result.steps = posted.steps;
      result.done = posted.done;
      result.publicId = posted.done?.publicId ?? null;
      result.status = posted.done?.status ?? null;
      result.category = posted.done?.category ?? null;
      result.agencyId = posted.done?.agencyId ?? null;
      result.duplicateOf = posted.done?.duplicateOf ?? null;

      const fits = getAgency(result.agencyId)?.categories.includes(labelled.category);
      const mark = labelled.spam || result.status === "rejected" ? "·" : fits ? "✓" : "✗";
      console.log(
        `${result.publicId ?? "?"} ${String(result.category).padEnd(11)} ` +
          `${String(result.agencyId ?? "—").padEnd(10)} ${mark} ` +
          `${labelled.duplicateOf ? `dup→${result.duplicateOf ?? "none"} ` : ""}` +
          `${result.status} ${result.totalMs} ms`,
      );
    } catch (error) {
      result.error = error instanceof Error ? error.message : String(error);
      console.log(`FAILED: ${result.error}`);
    }

    results.push(result);
    byId.set(result.id, result);
  }

  const metrics = score(results);
  const measurement: Measurement = {
    startedAt: new Date().toISOString(),
    base,
    storage: health.storage ?? "unknown",
    model: health.model ?? "unknown",
    results,
    metrics,
  };

  const jsonPath = path.join(outDir, `${stamp}.json`);
  const mdPath = path.join(outDir, `${stamp}.md`);
  await writeFile(jsonPath, JSON.stringify(measurement, null, 2));
  await writeFile(mdPath, markdown(measurement));
  await writeFile(path.join(process.cwd(), "MEASUREMENTS.md"), markdown(measurement));

  console.log("\n" + markdown(measurement));

  stopServer();

  if (results.some((result) => result.error)) process.exitCode = 1;
}

main().catch((error) => {
  stopServer();
  console.error(error);
  process.exitCode = 1;
});
