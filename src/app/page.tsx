import Link from "next/link";
import { CategoryBadge, StatusBadge, UrgencyBadge } from "@/components/badges";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { SubmitForm } from "@/components/submit-form";
import { ensureSeeded } from "@/lib/demo-seed";
import {
  listReports,
  storageIsPersistent,
  storageMode,
} from "@/lib/db";
import { formatRelative } from "@/lib/format";
import { AGENT_BLURBS, AGENT_LABELS } from "@/lib/labels";
import { isDemoMode, llmLabel } from "@/lib/llm";
import { calculateAnalytics } from "@/lib/logic";
import { AGENT_NAMES } from "@/lib/types";

export const dynamic = "force-dynamic";

const STORAGE_LABEL = {
  turso: "Turso (persistent)",
  file: "SQLite file (local)",
  memory: "Ephemeral demo store",
} as const;

export default async function HomePage() {
  await ensureSeeded();

  const reports = await listReports({ limit: 500 });
  const recent = reports.slice(0, 5);
  const analytics = calculateAnalytics(reports);
  const persistent = storageIsPersistent();
  const demo = isDemoMode();

  const stats = [
    {
      label: "Open cases",
      value: String(analytics.open),
      hint: "with a desk now",
    },
    {
      label: "Median route",
      value:
        analytics.medianRouteMinutes === null
          ? "—"
          : analytics.medianRouteMinutes < 1
            ? "<1 min"
            : `${analytics.medianRouteMinutes} min`,
      hint: "report to dispatch",
    },
    {
      label: "Duplicates linked",
      value: String(analytics.duplicates),
      hint: "no double dispatch",
    },
    {
      label: "Resolved",
      value: String(analytics.resolved),
      hint: "closed by a desk",
    },
  ];

  return (
    <>
      <SiteHeader current="/" />

      <main id="main">
        {/* ------------------------------------------------------------- hero */}
        <section className="relative overflow-hidden border-b border-line">
          <div
            aria-hidden="true"
            className="map-grid pointer-events-none absolute inset-0 opacity-40"
          />
          <div className="relative mx-auto grid max-w-6xl gap-10 px-4 pb-14 pt-12 sm:px-6 lg:grid-cols-[1.12fr_0.88fr] lg:items-center lg:pb-20 lg:pt-16 lg:px-8">
            <div>
              <p className="eyebrow">
                Open Agentic Web Challenge 2027 · Freetown
              </p>
              <h1 className="mt-3 max-w-2xl text-[2.35rem] leading-[1.08] tracking-tight text-ink sm:text-5xl lg:text-[3.4rem]">
                One report. Five agents. A case that does not disappear.
              </h1>
              <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-ink-soft sm:text-base">
                CivicPulse is a civic desk for Freetown. A resident sends a
                messy report; five agents classify it, catch duplicates, check
                that it is real, route it to the right agency, and set a
                response target — while showing every step.
              </p>

              <div className="mt-6 flex flex-wrap gap-2">
                <a href="#report" className="btn btn-primary">
                  Report an issue
                </a>
                <Link href="/console" className="btn btn-secondary">
                  See the agency console
                </Link>
              </div>

              <p className="mt-4 max-w-xl text-[13px] leading-relaxed text-muted">
                The desk is also a public agent network: another agentic site can
                call it.{" "}
                <Link
                  href="/ask"
                  className="underline decoration-line-strong underline-offset-2 hover:text-primary"
                >
                  Ask the desk
                </Link>
              </p>

              <ul className="mt-6 flex flex-wrap gap-x-4 gap-y-2 text-[12px] font-medium text-ink-soft">
                {[
                  "No account",
                  "Built for 2G",
                  "No image or webfont downloads",
                  "Human review stays in",
                ].map((item) => (
                  <li key={item} className="flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full bg-primary"
                    />
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            <div className="card relative overflow-hidden">
              <div className="flex items-center justify-between gap-2 border-b border-line bg-surface-2 px-4 py-3">
                <p className="eyebrow">Desk snapshot</p>
                <p className="flex items-center gap-1.5 text-[11px] font-semibold text-warn">
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full bg-warn"
                  />
                  Demo data
                </p>
              </div>

              <dl className="grid grid-cols-2 gap-px bg-line">
                {stats.map((stat) => (
                  <div key={stat.label} className="bg-surface px-4 py-4">
                    <dt className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">
                      {stat.label}
                    </dt>
                    <dd className="mt-1 font-serif text-3xl leading-none text-ink">
                      {stat.value}
                    </dd>
                    <p className="mt-1 text-[11px] text-muted">{stat.hint}</p>
                  </div>
                ))}
              </dl>

              <div className="space-y-1.5 border-t border-line px-4 py-3 text-[11px] text-muted">
                <p>
                  <span className="font-semibold text-ink-soft">Model:</span>{" "}
                  {llmLabel()}
                  {demo ? " (key not set)" : ""}
                </p>
                <p>
                  <span className="font-semibold text-ink-soft">Storage:</span>{" "}
                  {STORAGE_LABEL[storageMode()]}
                  {persistent ? "" : " · resets on a cold start"}
                </p>
                <p>
                  Seeded demo cases produced by the real pipeline — not live
                  citizen traffic.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ------------------------------------------------------------- desk */}
        <section
          id="report"
          className="mx-auto max-w-6xl scroll-mt-16 px-4 py-12 sm:px-6 lg:px-8"
        >
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="eyebrow">The live desk</p>
              <h2 className="mt-1 text-2xl text-ink sm:text-3xl">
                Send a report. Watch the hand-offs.
              </h2>
            </div>
            <p className="max-w-sm text-[13px] leading-relaxed text-ink-soft">
              The trace below is the real pipeline: each line is written when an
              agent finishes, not staged after the fact.
            </p>
          </div>

          <div className="mt-5">
            <SubmitForm />
          </div>
        </section>

        {/* ---------------------------------------------------------- recent */}
        <section className="border-y border-line bg-surface-2">
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="eyebrow">On the desk</p>
                <h2 className="mt-1 text-2xl text-ink sm:text-3xl">
                  Recent cases
                </h2>
              </div>
              <Link href="/dashboard" className="link-quiet text-sm font-semibold">
                Open the dashboard →
              </Link>
            </div>

            <div className="card mt-5 overflow-hidden">
              {recent.length === 0 ? (
                <p className="px-4 py-8 text-sm text-muted">
                  No cases yet. Send the first report above.
                </p>
              ) : (
                recent.map((report) => (
                  <Link
                    key={report.publicId}
                    href={`/reports/${report.publicId}`}
                    className="block border-b border-line last:border-b-0 hover:bg-surface-2"
                  >
                    <div className="flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[11px] font-semibold text-muted">
                            {report.publicId}
                          </span>
                          <CategoryBadge category={report.category} />
                          {report.urgency === "high" ||
                          report.urgency === "critical" ? (
                            <UrgencyBadge urgency={report.urgency} />
                          ) : null}
                        </div>
                        <p className="mt-1 truncate text-[13px] text-ink-soft">
                          {report.summary ?? report.text}
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted">
                          {report.neighborhood} ·{" "}
                          {formatRelative(report.createdAt)}
                          {report.duplicateOf
                            ? ` · linked to ${report.duplicateOf}`
                            : ""}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <StatusBadge status={report.status} />
                        <span aria-hidden="true" className="text-muted">
                          →
                        </span>
                      </div>
                    </div>
                  </Link>
                ))
              )}
            </div>
          </div>
        </section>

        {/* ----------------------------------------------------------- agents */}
        <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="eyebrow">The crew</p>
            <h2 className="mt-1 text-2xl text-ink sm:text-3xl">
              Five narrow agents, not one clever prompt
            </h2>
            <p className="mt-2 text-[14px] leading-relaxed text-ink-soft">
              Each agent has one job, one typed output and one deterministic
              fallback. When a model call fails, the case still moves — and the
              step says exactly what happened.
            </p>
          </div>

          <ol className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {AGENT_NAMES.map((name, index) => (
              <li key={name} className="card p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold text-muted">
                    0{index + 1}
                  </span>
                  <span
                    aria-hidden="true"
                    className="h-6 w-6 rounded-full bg-primary-soft"
                  />
                </div>
                <h3 className="mt-3 text-[15px] font-semibold text-ink">
                  {AGENT_LABELS[name]}
                </h3>
                <p className="mt-1.5 text-[12px] leading-relaxed text-ink-soft">
                  {AGENT_BLURBS[name]}
                </p>
              </li>
            ))}
          </ol>
        </section>

        {/* ------------------------------------------------------------- why */}
        <section className="border-t border-line">
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
            <div className="grid gap-4 md:grid-cols-3">
              <article className="card p-5">
                <p className="eyebrow">The gap</p>
                <h2 className="mt-2 text-lg text-ink">
                  A report is not a case
                </h2>
                <p className="mt-2 text-[13px] leading-relaxed text-ink-soft">
                  A message to a Facebook group or a busy phone line is easy to
                  lose. There is no shared view, no owner and no clock. Residents
                  re-report the same burst pipe because nothing came back.
                </p>
              </article>

              <article className="card p-5">
                <p className="eyebrow">The constraint</p>
                <h2 className="mt-2 text-lg text-ink">
                  Built for the phone people own
                </h2>
                <p className="mt-2 text-[13px] leading-relaxed text-ink-soft">
                  No account, no app install, no webfont and no hero image. The
                  submit page is a textarea and a trace. The server does the
                  sorting, so the phone only reads text.
                </p>
              </article>

              <article className="card p-5">
                <p className="eyebrow">The safeguard</p>
                <h2 className="mt-2 text-lg text-ink">
                  Agents propose. People decide.
                </h2>
                <p className="mt-2 text-[13px] leading-relaxed text-ink-soft">
                  A vague or sensitive case goes to a human review queue instead
                  of being auto-closed. Contact details are pulled out and never
                  rendered on the public case page.
                </p>
              </article>
            </div>

            <div className="mt-4 flex flex-col gap-4 rounded-card border border-primary/25 bg-primary px-5 py-6 text-white sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.15em] text-white/70">
                  Under the hood
                </p>
                <h2 className="mt-1 font-serif text-2xl">
                  Typed contracts, visible failure, no hidden magic
                </h2>
                <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-white/80">
                  Read the pipeline design, the failure paths and the honest
                  limits of this prototype.
                </p>
              </div>
              <Link
                href="/architecture"
                className="btn shrink-0 bg-white text-primary hover:bg-white/90"
              >
                Read the architecture
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
