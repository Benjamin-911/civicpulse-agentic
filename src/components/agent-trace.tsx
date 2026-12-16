import { formatDuration, formatPercent } from "@/lib/format";
import { AGENT_BLURBS, AGENT_LABELS } from "@/lib/labels";
import type { PublicStep } from "@/lib/public";
import { AGENT_NAMES } from "@/lib/types";
import { StepStatusPill } from "./badges";

interface AgentTraceProps {
  steps: PublicStep[];
  running?: boolean;
}

function StepMark({
  index,
  state,
}: {
  index: number;
  state: "done" | "active" | "pending" | "blocked" | "error";
}) {
  const base =
    "relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-[12px] font-bold";

  if (state === "done") {
    return (
      <span className={`${base} border-primary bg-primary text-white`}>
        <svg
          aria-hidden="true"
          width="15"
          height="15"
          viewBox="0 0 16 16"
          fill="none"
        >
          <path
            d="m3.5 8.5 3 3 6-7"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span className="sr-only">Step {index + 1} complete</span>
      </span>
    );
  }

  if (state === "active") {
    return (
      <span
        className={`${base} border-primary bg-primary-soft text-primary`}
        aria-hidden="true"
      >
        <span className="absolute inset-0 animate-ping rounded-full border border-primary/40" />
        <span className="h-2 w-2 rounded-full bg-primary" />
      </span>
    );
  }

  if (state === "blocked") {
    return (
      <span
        className={`${base} border-line-strong bg-surface-2 text-muted`}
        aria-hidden="true"
      >
        –
      </span>
    );
  }

  if (state === "error") {
    return (
      <span
        className={`${base} border-bad/30 bg-bad-soft text-bad`}
        aria-hidden="true"
      >
        !
      </span>
    );
  }

  return (
    <span
      className={`${base} border-line bg-surface text-muted`}
      aria-hidden="true"
    >
      {index + 1}
    </span>
  );
}

export function AgentTrace({ steps, running = false }: AgentTraceProps) {
  return (
    <ol className="relative">
      {AGENT_NAMES.map((name, index) => {
        const step = steps.find((candidate) => candidate.agent === name);
        const isActive = running && index === steps.length;

        const markState = step
          ? step.status === "blocked"
            ? "blocked"
            : step.status === "error"
              ? "error"
              : "done"
          : isActive
            ? "active"
            : "pending";

        return (
          <li
            key={name}
            className="relative grid grid-cols-[36px_1fr] gap-3 pb-5 last:pb-0"
          >
            {index < AGENT_NAMES.length - 1 ? (
              <span
                aria-hidden="true"
                className="absolute bottom-0 left-[17px] top-9 w-px bg-line"
              />
            ) : null}

            <StepMark index={index} state={markState} />

            <div className="min-w-0 pt-0.5">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <h3 className="text-sm font-semibold text-ink">
                  {AGENT_LABELS[name]}
                </h3>
                {step ? <StepStatusPill status={step.status} /> : null}
                {step && step.confidence !== null ? (
                  <span className="text-[11px] text-muted">
                    {formatPercent(step.confidence)} confidence
                  </span>
                ) : null}
              </div>

              <p
                className={`mt-1 text-[13px] leading-relaxed ${
                  step ? "text-ink-soft" : "text-muted"
                }`}
              >
                {step
                  ? step.reasoning
                  : isActive
                    ? "Working…"
                    : AGENT_BLURBS[name]}
              </p>

              {step ? (
                <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] font-medium uppercase tracking-[0.08em] text-muted">
                  <span>{step.model}</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatDuration(step.durationMs)}</span>
                  {step.attempt > 1 ? (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>retried {step.attempt - 1}×</span>
                    </>
                  ) : null}
                </div>
              ) : null}

              {step ? (
                <details className="group mt-2 rounded-lg border border-line bg-surface-2/70">
                  <summary className="cursor-pointer list-none px-3 py-2 text-[11px] font-semibold text-ink-soft marker:content-none">
                    Inspect input & output
                    <span
                      aria-hidden="true"
                      className="float-right text-muted transition-transform group-open:rotate-90"
                    >
                      ›
                    </span>
                  </summary>
                  <div className="space-y-2 border-t border-line px-3 py-2">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
                        Input
                      </p>
                      <pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-md bg-surface p-2 text-[11px] leading-relaxed text-ink-soft">
                        {JSON.stringify(step.input, null, 1)}
                      </pre>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
                        Output
                      </p>
                      <pre className="mt-1 max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-md bg-surface p-2 text-[11px] leading-relaxed text-ink-soft">
                        {JSON.stringify(step.output, null, 1)}
                      </pre>
                    </div>
                  </div>
                </details>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
