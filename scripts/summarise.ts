/**
 * Summarises the last few measurement runs.
 *
 *   npm run measure          # a few times, each writes measurements/<stamp>.json
 *   npm run summarise        # docs/measurement-summary.md
 *
 * One run of 17 reports is a small sample and the model is noisy, so the
 * write-up quotes a spread: per-run numbers plus the median and range. This
 * script refuses to mix partial runs and says how many it found.
 */
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { getAgency } from "../src/lib/agencies";
import type { Category } from "../src/lib/types";

interface RunFile {
  startedAt: string;
  base: string;
  storage: string;
  model: string;
  metrics: {
    total: number;
    categoryCorrect: number;
    categoryAccuracy: number;
    routedCount: number;
    routingCorrect: number;
    routingAccuracy: number;
    expectedLinks: number;
    correctLinks: number;
    falseLinks: number;
    missedLinks: number;
    dedupePrecision: number | null;
    dedupeRecall: number | null;
    dedupeF1: number | null;
    spamRejected: number;
    spamTotal: number;
    spamRecall: number;
    realRejected: number;
    latencyMedianMs: number;
    latencyP95Ms: number;
    fallbackNotes: number;
    modelSteps: number;
    ruleSteps: number;
  };
  results: Array<{
    id: string;
    publicId: string | null;
    status: string | null;
    category: string | null;
    agencyId: string | null;
    duplicateOf: string | null;
    totalMs: number;
    error: string | null;
    label: {
      id: string;
      category: string;
      agencyId: string;
      duplicateOf?: string;
      spam?: boolean;
      vague?: boolean;
    };
  }>;
}

const EXPECTED_CASES = 17;

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

function pct(value: number | null): string {
  return value === null ? "n/a" : `${Math.round(value * 100)}%`;
}

function fixed(value: number, places = 1): string {
  return value.toFixed(places);
}

async function main() {
  const lastArg = process.argv.find((value) => value.startsWith("--last="));
  const wanted = lastArg ? Number(lastArg.split("=")[1]) : 3;
  const dir = path.join(process.cwd(), "measurements");
  const names = (await readdir(dir)).filter((name) => name.endsWith(".json"));

  const runs: RunFile[] = [];
  for (const name of names) {
    const parsed = JSON.parse(await readFile(path.join(dir, name), "utf8")) as RunFile;
    if (parsed.metrics.total === EXPECTED_CASES) runs.push(parsed);
  }
  runs.sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  const chosen = runs.slice(-Math.max(1, wanted));

  if (chosen.length === 0) {
    console.error("No complete runs found in measurements/. Run `npm run measure` first.");
    process.exitCode = 1;
    return;
  }

  const lines: string[] = [];
  lines.push("# CivicPulse desk: measurement summary");
  lines.push("");
  lines.push(
    `${chosen.length} full run(s) of ${EXPECTED_CASES} labelled reports, through \`POST /api/reports\` on a production build over a throwaway file database. ` +
      `Model: \`${chosen[chosen.length - 1].model}\`. Each run starts from an empty database, so dedupe is scored against cases filed earlier in the same run.`,
  );
  lines.push("");
  lines.push("## Per run");
  lines.push("");
  lines.push("| Measure | " + chosen.map((_, index) => `Run ${index + 1}`).join(" | ") + " | Median | Range |");
  lines.push("| --- |" + chosen.map(() => " --- |").join("") + " --- | --- |");

  const row = (
    label: string,
    values: number[],
    format: (value: number) => string,
  ) => {
    lines.push(
      `| ${label} | ${values.map(format).join(" | ")} | ${format(median(values))} | ${format(
        Math.min(...values),
      )}–${format(Math.max(...values))} |`,
    );
  };

  row("Category accuracy", chosen.map((run) => run.metrics.categoryAccuracy), pct);
  row("Routing accuracy", chosen.map((run) => run.metrics.routingAccuracy), pct);

  const precision = chosen
    .map((run) => run.metrics.dedupePrecision)
    .filter((value): value is number => value !== null);
  const recall = chosen
    .map((run) => run.metrics.dedupeRecall)
    .filter((value): value is number => value !== null);
  if (precision.length > 0) row("Dedupe precision", precision, pct);
  if (recall.length > 0) row("Dedupe recall", recall, pct);

  row("Spam rejection", chosen.map((run) => run.metrics.spamRecall), pct);
  row(
    "False rejections (of 15 real)",
    chosen.map((run) => run.metrics.realRejected),
    (value) => `${value}`,
  );
  row(
    "Median time to a finished case",
    chosen.map((run) => run.metrics.latencyMedianMs / 1000),
    (value) => `${fixed(value)} s`,
  );
  row(
    "95th percentile",
    chosen.map((run) => run.metrics.latencyP95Ms / 1000),
    (value) => `${fixed(value)} s`,
  );
  row(
    "Cases with a model fallback",
    chosen.map((run) => run.metrics.fallbackNotes),
    (value) => `${value}/${EXPECTED_CASES}`,
  );

  lines.push("");
  lines.push("## Per case across runs");
  lines.push("");
  lines.push(
    "| Case | Expected | Category right | Route right | Repeat handled | Median time |",
  );
  lines.push("| --- | --- | --- | --- | --- | --- |");

  const first = chosen[0];
  const orderedIds = first.results.map((result) => result.id);

  for (const id of orderedIds) {
    const perRun = chosen
      .map((run) => {
        const result = run.results.find((item) => item.id === id);
        if (!result) return null;
        const byId = new Map(run.results.map((item) => [item.id, item.publicId]));
        return { result, byId };
      })
      .filter((value): value is NonNullable<typeof value> => value !== null);

    const sample = perRun[0].result.label;
    const categoryRight = perRun.filter(
      (entry) => entry.result.category === entry.result.label.category,
    ).length;
    const routedRuns = perRun.filter(
      (entry) => !entry.result.label.vague && entry.result.status !== "rejected",
    );
    const routeRight = routedRuns.filter((entry) => {
      const agency = getAgency(entry.result.agencyId);
      return Boolean(
        agency && agency.categories.includes(entry.result.label.category as Category),
      );
    }).length;

    let repeat = "—";
    if (sample.duplicateOf) {
      const linked = perRun.filter((entry) => {
        const target = entry.byId.get(sample.duplicateOf as string);
        return Boolean(target && entry.result.duplicateOf === target);
      }).length;
      repeat = `linked ${linked}/${perRun.length}`;
    } else if (!sample.spam) {
      const stayed = perRun.filter((entry) => entry.result.duplicateOf === null).length;
      repeat = `no link ${stayed}/${perRun.length}`;
    }

    const times = perRun.map((entry) => entry.result.totalMs);
    lines.push(
      `| ${id} | ${sample.category} / ${sample.agencyId} | ${categoryRight}/${perRun.length} | ${
        routedRuns.length === 0 ? "—" : `${routeRight}/${routedRuns.length}`
      } | ${repeat} | ${fixed(median(times) / 1000)} s |`,
    );
  }

  lines.push("");
  lines.push("## Read this with the limits");
  lines.push("");
  lines.push(
    "- The set is small: 17 reports, 3 repeats, 2 spam, 1 deliberately vague. A single run moves several points.",
  );
  lines.push(
    "- Reports are filed without a category, so intake classifies them and a category error can cascade into the route.",
  );
  lines.push(
    "- Dedupe is scored on the 3 repeats and the other 14 reports: a link on a non-repeat is a precision error.",
  );
  lines.push(
    "- If the model is unavailable, an agent records a fallback and the deterministic path handles that step. Those runs are kept, not filtered.",
  );
  lines.push("");
  lines.push("## What changed before these runs");
  lines.push("");
  lines.push(
    "An earlier build of the same set scored 87–93% on category and routing and 67–100% on dedupe. " +
      "The failures it exposed were fixed before the runs above: streetlights are now explicitly the roads desk's, " +
      "\"street\" is no longer a road-defect keyword (it was sending a noise complaint to Roads), a weak model link can " +
      "no longer cancel a dispatch, and the model gets a third attempt. The earlier runs are kept in `measurements/`.",
  );
  lines.push("");
  lines.push("Raw runs: `measurements/*.json` (one file per run, full trace per case).");
  lines.push("");

  const out = path.join(process.cwd(), "docs", "measurement-summary.md");
  await writeFile(out, lines.join("\n"));
  console.log(lines.join("\n"));
  console.log(`\nWrote ${out}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
