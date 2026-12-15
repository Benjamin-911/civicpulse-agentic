import type { Metadata } from "next";
import Link from "next/link";
import { DeskAssistant } from "@/components/desk-assistant";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import "./assistant.css";

export const metadata: Metadata = {
  title: "Ask the desk · CivicPulse",
  description:
    "File one civic report for Freetown in plain language and get its case ID, or look up a case. Runs in your browser on the five-agent desk.",
};

const ANSWERS = [
  "How many cases are open, and the median time from report to dispatch",
  "The open water, waste, electricity, roads or health cases",
  "One case's status, owning agency and response target, by public ID",
  "Which agency owns a problem, and how long its response target is",
];

const DECLINES = [
  "Texts, emails or push alerts — it cannot take a phone number or email here",
  "Accounts, logins, or changing and closing a case",
  "A promise that an agency has been notified or a crew is coming",
  "Emergencies — call the emergency services or the utility directly",
];

export default function AskPage() {
  return (
    <>
      <SiteHeader current="/ask" />

      <main id="main" className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <p className="eyebrow">Open agentic web · agentic website</p>
        <h1 className="mt-3 max-w-3xl text-[2rem] leading-[1.1] tracking-tight text-ink sm:text-4xl">
          A civic desk an agent can call.
        </h1>
        <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-ink-soft">
          CivicPulse publishes its desk as an agent network: a public{" "}
          <a
            className="underline decoration-line-strong underline-offset-2 hover:text-primary"
            href="/agent-manifest.json"
          >
            manifest
          </a>{" "}
          and a public{" "}
          <a
            className="underline decoration-line-strong underline-offset-2 hover:text-primary"
            href="/civicpulse.network.json"
          >
            network definition
          </a>{" "}
          that any agentic website can read and run in its own visitor&rsquo;s
          browser. The browser here runs that network on your key, and its tools
          call the live CivicPulse API.
        </p>

        <DeskAssistant />

        <section className="mt-10 grid gap-4 sm:grid-cols-2">
          <div className="card p-5">
            <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-muted">
              What it answers
            </h2>
            <ul className="mt-3 space-y-2 text-[14px] leading-relaxed text-ink-soft">
              {ANSWERS.map((item) => (
                <li key={item} className="flex gap-2">
                  <span
                    aria-hidden="true"
                    className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary"
                  />
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <div className="card p-5">
            <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-muted">
              What it says it cannot do
            </h2>
            <ul className="mt-3 space-y-2 text-[14px] leading-relaxed text-ink-soft">
              {DECLINES.map((item) => (
                <li key={item} className="flex gap-2">
                  <span
                    aria-hidden="true"
                    className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-warn"
                  />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <p className="mt-6 text-[13px] leading-relaxed text-muted">
          The desk snapshot and its base cases are seeded demo data, produced by
          the real pipeline. They are not live citizen traffic. Routing records
          a desk and a response target; the prototype does not email or call an
          agency. Prefer the{" "}
          <Link
            className="underline decoration-line-strong underline-offset-2 hover:text-primary"
            href="/"
          >
            report form
          </Link>{" "}
          if you would rather not use a model key.
        </p>
      </main>

      <SiteFooter />
    </>
  );
}
