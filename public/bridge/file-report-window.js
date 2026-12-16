// The one write CivicPulse shares with partner agent sites: filing a report.
//
// A partner's write runs in a window on this desk's origin, not in the partner's page.
// The window shows the exact report text, the area and what happens next, and the visitor
// confirms or cancels here. The calling assistant gets back the case ID and what the desk
// decided, never anything the visitor typed in the window.
//
// There are no personal details to type: the desk deliberately does not take a phone
// number, an email address or a home address in an agent conversation.
import {
  previewReport,
  submitReport,
  validateReportArgs,
} from "../site-actions.js";

/**
 * Shares one report, filed in one call, through the desk's own validation and pipeline.
 */
export class FileReportWindow {
  /**
   * The sites allowed to make this write, as exact origins with the port. Never "*".
   * The neighbourhood association demo runs on localhost:8081 while it is being built,
   * and on its Vercel origin once it is deployed.
   */
  static CALLERS = [
    "http://localhost:8081",
    "http://127.0.0.1:8081",
    "https://civicpulse-lumley.vercel.app",
  ];

  static SITE_NAME = "CivicPulse · Freetown civic desk";

  static CONFIRM_LABEL = "File this report";

  /**
   * Describe the shared write.
   *
   * :return: The action definition.
   */
  static definition() {
    return {
      name: "file_report",
      description:
        "File one civic report into the five-agent desk for the visitor who is reading the calling site. Pass the resident's own words as text (20 to 2,000 characters) and the Freetown area as neighborhood; category is optional and only if they chose one. A window opens on this desk where the visitor confirms the exact text, so ask for their agreement first in the chat. Never put a phone number, email address or exact home address in the text. It returns once the visitor has confirmed or cancelled: with ok true, the case ID, what the desk decided and the case page link; with ok false, the desk's reason or the visitor's cancellation. Nothing is filed when they cancel.",
      effect: "irreversible",
      availability: "bridge",
      callerOrigins: FileReportWindow.CALLERS,
      confirmsInWindow: true,
      inputSchema: {
        type: "object",
        properties: {
          text: {
            type: "string",
            minLength: 20,
            maxLength: 2000,
            description:
              "The report in the resident's own words: what the problem is, where, and for how long. No phone numbers, emails or exact home addresses.",
          },
          neighborhood: {
            type: "string",
            enum: [
              "Central",
              "Lumley",
              "Aberdeen",
              "Kroo Bay",
              "Kissy",
              "Wellington",
              "Calaba Town",
              "Goderich",
              "Congo Town",
              "Hill Station",
              "New England",
              "Allen Town",
              "Other",
            ],
            description: "The Freetown area where the problem is.",
          },
          category: {
            type: "string",
            enum: ["water", "waste", "electricity", "roads", "health", "other"],
            description: "Optional. Only if the resident chose a category.",
          },
        },
        required: ["text", "neighborhood"],
        additionalProperties: false,
      },
      execute: FileReportWindow.start,
    };
  }

  /**
   * Check the report with the desk's rules, then ask the visitor in this window.
   *
   * :param args: The validated request.
   * :param context: The bridge's call details, with the calling site's origin.
   * :return: A refusal now, or a promise of the result or the visitor's cancel.
   */
  static start(args, context) {
    const check = validateReportArgs(args);
    if (!check.ok) {
      return { ok: false, reason: check.reason };
    }
    const state = {
      args: args,
      caller: FileReportWindow.hostOf(context?.callerOrigin),
      details: previewReport(args),
      done: false,
    };
    return new Promise(FileReportWindow.show.bind(null, state));
  }

  /**
   * Show what will be filed, the confirm button and Cancel.
   *
   * :param state: The request, the caller and the parsed details.
   * :param resolve: Resolves the action with its result.
   */
  static show(state, resolve) {
    state.resolve = resolve;
    document.title = "File a report · CivicPulse";
    FileReportWindow.addStyles();
    const box = FileReportWindow.element("main");
    box.append(
      FileReportWindow.intro(state),
      FileReportWindow.summary(state),
      FileReportWindow.actions(state, box),
    );
    document.body.append(FileReportWindow.header(), box);
    box.querySelector("button")?.focus();
  }

  static addStyles() {
    if (document.querySelector("link[data-cp-window]")) return;
    const sheet = document.createElement("link");
    sheet.rel = "stylesheet";
    sheet.dataset.cpWindow = "true";
    sheet.href = new URL("./window.css", import.meta.url).href;
    document.head.append(sheet);
  }

  static header() {
    const header = FileReportWindow.element("header");
    header.append(FileReportWindow.element("span", FileReportWindow.SITE_NAME));
    return header;
  }

  static intro(state) {
    const intro = FileReportWindow.element("section", "", "intro");
    intro.append(
      FileReportWindow.element("h1", "File this report?"),
      FileReportWindow.element(
        "p",
        `The assistant on ${state.caller} asked the CivicPulse desk to record this. Check the words below: they are what the five agents will read. Nothing is sent until you file it.`,
      ),
    );
    return intro;
  }

  static summary(state) {
    const card = FileReportWindow.element("section", "", "panel");
    card.setAttribute("aria-label", "What you are filing");
    const list = document.createElement("dl");
    for (const [label, value] of Object.entries(state.details)) {
      const term = document.createElement("dt");
      term.textContent = label;
      const description = document.createElement("dd");
      description.textContent = String(value);
      list.append(term, description);
    }
    card.append(list);
    return card;
  }

  static actions(state, box) {
    const form = FileReportWindow.element("form", "", "actions");
    const confirm = FileReportWindow.element(
      "button",
      FileReportWindow.CONFIRM_LABEL,
    );
    confirm.type = "submit";
    const cancel = FileReportWindow.element("button", "Cancel", "secondary");
    cancel.type = "button";
    const status = FileReportWindow.element("p", "", "status");
    status.setAttribute("role", "status");
    form.append(confirm, cancel, status);
    form.addEventListener("submit", FileReportWindow.submit.bind(null, state, box, confirm, cancel, status));
    cancel.addEventListener("click", FileReportWindow.cancel.bind(null, state, box));
    return form;
  }

  static async submit(state, box, confirm, cancel, status, event) {
    event.preventDefault();
    if (state.done) return;
    confirm.disabled = true;
    cancel.disabled = true;
    status.textContent = "Filing this report with the five agents…";
    let result;
    try {
      result = await submitReport(state.args);
    } catch (error) {
      result = {
        ok: false,
        reason:
          error instanceof Error
            ? error.message
            : "The desk could not be reached. Nothing is known about this report.",
      };
    }
    if (result.ok) {
      state.done = true;
      box.replaceChildren(FileReportWindow.confirmation(state, result));
      state.resolve(result);
      return;
    }
    confirm.disabled = false;
    cancel.disabled = false;
    status.textContent = "";
    const problem = FileReportWindow.element(
      "p",
      result.reason || "The desk refused this report.",
      "status error",
    );
    problem.setAttribute("role", "alert");
    box.append(problem);
    state.resolve(result);
    state.done = true;
  }

  static confirmation(state, result) {
    const box = FileReportWindow.element("section", "", "confirmation");
    box.append(
      FileReportWindow.element("h2", "Filed"),
      FileReportWindow.element("p", `The case ID is ${result.case_id}.`),
      FileReportWindow.element(
        "p",
        `${result.summary} ${result.category_label} · ${result.neighborhood} · ${result.status_label}.`,
      ),
      FileReportWindow.element(
        "p",
        `The chat on ${state.caller} has the case ID and the case page link. ` +
          "The desk records and routes the case; this prototype sends no email or call to the agency.",
      ),
    );
    if (result.url) {
      const link = document.createElement("a");
      link.href = result.url;
      link.textContent = "Open the case page";
      box.append(link);
    }
    return box;
  }

  static cancel(state, box) {
    if (state.done) return;
    state.done = true;
    const notice = FileReportWindow.element("section", "", "panel");
    notice.append(
      FileReportWindow.element("h2", "Cancelled"),
      FileReportWindow.element(
        "p",
        `Nothing was filed. The chat on ${state.caller} can carry on without this report.`,
      ),
    );
    box.replaceChildren(notice);
    state.resolve({
      ok: false,
      reason:
        "The visitor cancelled in the CivicPulse window. Nothing was filed, and no case exists.",
    });
  }

  /**
   * Give the host of the calling site, for the window's text.
   */
  static hostOf(origin) {
    try {
      return new URL(origin).host;
    } catch {
      return "another site";
    }
  }

  static element(tag, text, className = "") {
    const element = document.createElement(tag);
    if (text) element.textContent = text;
    if (className) element.className = className;
    return element;
  }
}
