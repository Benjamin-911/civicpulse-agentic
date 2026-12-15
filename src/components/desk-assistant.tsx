"use client";

import { useEffect } from "react";

/**
 * Mounts the CivicPulse agent runtime on this page.
 *
 * The runtime is a static bundle under /agent/ (copied unchanged from the Open Agentic
 * Web starter). It is loaded with a plain <script type="module"> tag after mount rather
 * than bundled, so the rest of the site never pays for its 1.9 MB and the home page
 * stays light. Everything else on the page works if the runtime fails to load.
 */
export function DeskAssistant() {
  useEffect(() => {
    const flag = window as unknown as { __cpAssistantBooted?: boolean };
    if (flag.__cpAssistantBooted) return;

    const script = document.createElement("script");
    script.type = "module";
    script.src = "/site.js";
    script.async = true;
    script.dataset.civicpulseAssistant = "true";
    script.addEventListener("load", () => {
      flag.__cpAssistantBooted = true;
    });
    document.body.appendChild(script);

    return () => {
      script.remove();
    };
  }, []);

  return (
    <section
      id="assistant"
      className="assistant"
      aria-labelledby="assistant-heading"
    >
      <h2 id="assistant-heading" className="text-2xl tracking-tight text-ink">
        Ask the desk
      </h2>
      <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-ink-soft">
        File one civic report in plain language and get its case ID back, look
        up a case, or see what the desk is carrying. The assistant runs in your
        browser and calls the same five-agent pipeline, case store and agency
        directory as the rest of CivicPulse.
      </p>
      <p className="assistant-note mt-2 max-w-2xl text-[13px] leading-relaxed text-muted">
        Your messages and the case data the assistant reads go to the LLM
        provider you choose in the settings below. The key stays in your
        browser and CivicPulse does not pay for those calls. The agent network
        definition is public by design, like page source. Nothing is filed until
        you confirm it.
      </p>
      <p id="assistant-status" role="status" className="mt-3 text-[13px] text-muted">
        Connecting the assistant… If this message stays, the assistant could
        not load. You can still use the report form on the home page directly.
      </p>
      <div id="agent-app">
        <div data-ns-slot="header" />
        <div className="assistant-panels">
          <div data-ns-slot="chat" />
          <div data-ns-slot="agents" />
        </div>
        <div data-ns-slot="settings" />
      </div>
    </section>
  );
}
