// Registers CivicPulse's desk operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
//
// Unlike a page-local assistant, these actions call the live CivicPulse API routes on
// this same origin: the five-agent pipeline, the Turso case store and the agency
// directory all stay server-side. The browser runtime only talks to them.

const CATEGORIES = ["water", "waste", "electricity", "roads", "health", "other"];

const NEIGHBORHOODS = [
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
];

const CATEGORY_LABELS = {
  water: "Water",
  waste: "Waste & sanitation",
  electricity: "Electricity",
  roads: "Roads & lighting",
  health: "Public health",
  other: "Other",
};

const STATUS_LABELS = {
  received: "Received",
  processing: "Processing",
  awaiting_info: "Needs one detail",
  routed: "Routed",
  in_progress: "In progress",
  resolved: "Resolved",
  rejected: "Not accepted",
  failed: "Needs a retry",
};

const DEMO_NOTE =
  "The desk runs in demo mode: the base cases in the snapshot were seeded by the real pipeline so visitors can see behaviour. They are not live citizen traffic.";

/**
 * Checks a report before the page shows its confirmation dialog. The same check runs
 * inside website_file_report, so the dialog never offers a button that cannot work.
 *
 * :param args: The report arguments the model proposed.
 * :return: {ok: true} or {ok: false, reason}.
 */
export function validateReportArgs(args) {
  const text = typeof args?.text === "string" ? args.text.trim() : "";
  if (text.length < 20) {
    return {
      ok: false,
      reason:
        "A report needs at least 20 characters so the agents have enough to work with.",
    };
  }
  if (text.length > 2000) {
    return { ok: false, reason: "Keep the report under 2,000 characters." };
  }
  if (!NEIGHBORHOODS.includes(args?.neighborhood)) {
    return {
      ok: false,
      reason: `Choose one of the Freetown areas: ${NEIGHBORHOODS.join(", ")}.`,
    };
  }
  if (args?.category !== undefined && !CATEGORIES.includes(args.category)) {
    return { ok: false, reason: "That category is not one the desk handles." };
  }
  return { ok: true };
}

/**
 * The readable lines the confirmation dialog shows for a report.
 *
 * :param args: The report arguments the model proposed.
 * :return: Details by label, or {refusal: reason}.
 */
export function previewReport(args) {
  const check = validateReportArgs(args);
  if (!check.ok) return { refusal: check.reason };
  const text = args.text.trim();
  return {
    Area: args.neighborhood,
    Category: args.category
      ? CATEGORY_LABELS[args.category]
      : "Let the intake agent classify it",
    Report: text.length > 140 ? `${text.slice(0, 140)}...` : text,
    "What happens next":
      "The five agents classify it, check for duplicates, verify it, route it to an agency desk and set a response target. It gets a public case ID and appears on the public desk.",
  };
}

async function readJson(response) {
  let body = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  return body;
}

function failure(response, body) {
  const reason =
    (body && typeof body.error === "string" && body.error) ||
    `The desk answered with HTTP ${response.status}.`;
  return { ok: false, reason };
}

function agencySummary(agency) {
  if (!agency || typeof agency !== "object") return null;
  return {
    id: agency.id ?? null,
    name: agency.name ?? null,
    channel: agency.channel ?? null,
    sla_hours: agency.slaHours ?? null,
  };
}

function stepSummary(step) {
  return {
    agent: step.agent,
    status: step.status,
    model: step.model,
    duration_ms: step.durationMs,
  };
}

function caseLink(publicId) {
  if (typeof window === "undefined") return `/reports/${publicId}`;
  return `${window.location.origin}/reports/${publicId}`;
}

const FREETOWN_TIME = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Africa/Freetown",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/**
 * Writes a stored timestamp the way a resident would read it, in Freetown time.
 *
 * The model gets this label instead of the raw ISO string, so a reply cannot show a
 * timestamp like 2026-12-17T07:32:16.327Z that a resident has to decode.
 *
 * :param iso: An ISO timestamp from the API, or null.
 * :return: A readable date and time, or null.
 */
function dateLabel(iso) {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return FREETOWN_TIME.format(date);
}

function traceToResult(trace) {
  const steps = Array.isArray(trace.steps) ? trace.steps : [];
  const verifyStep = steps.find((step) => step.agent === "verify");
  const verifyOutput =
    verifyStep && verifyStep.output && typeof verifyStep.output === "object"
      ? verifyStep.output
      : null;
  const intakeStep = steps.find((step) => step.agent === "intake");

  return {
    ok: true,
    case_id: trace.publicId,
    status: trace.status,
    status_label: STATUS_LABELS[trace.status] ?? trace.status,
    summary: trace.summary,
    category: trace.category,
    category_label: CATEGORY_LABELS[trace.category] ?? trace.category,
    neighborhood: trace.neighborhood,
    urgency: trace.urgency,
    agency: agencySummary(trace.agency),
    response_target_label: dateLabel(trace.dueAt),
    citizen_message: trace.citizenMessage ?? null,
    duplicate_of: trace.duplicateOf ?? null,
    created_at_label: dateLabel(trace.createdAt),
    verdict: verifyOutput?.verdict ?? null,
    reasons: Array.isArray(verifyOutput?.reasons) ? verifyOutput.reasons : [],
    steps: steps.map(stepSummary),
    model: intakeStep?.model ?? null,
    url: caseLink(trace.publicId),
  };
}

class DeskActions {
  /**
   * Register every desk action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(DeskActions.snapshotAction());
    actions.register(DeskActions.findCasesAction());
    actions.register(DeskActions.getCaseAction());
    actions.register(DeskActions.listAgenciesAction());
    actions.register(DeskActions.fileReportAction());
  }

  static snapshotAction() {
    return {
      name: "get_desk_snapshot",
      description:
        "Read the desk's current numbers: open cases, resolved, duplicates linked, needs one detail, median route minutes from report to dispatch, routed today, a breakdown by category, the latest events, and the storage, model and demo flags. Call it for any question about how many cases are open, the desk's response numbers, or the list of Freetown areas a report can name. The counts come from seeded demo cases; the result says so in demo_note.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: DeskActions.snapshot,
    };
  }

  static async snapshot() {
    const response = await fetch("/api/analytics", {
      headers: { accept: "application/json" },
      cache: "no-store",
    });
    const body = await readJson(response);
    if (!response.ok || !body || !body.analytics) return failure(response, body);
    const analytics = body.analytics;
    return {
      ok: true,
      areas: NEIGHBORHOODS,
      categories: CATEGORIES.map((id) => ({ id, label: CATEGORY_LABELS[id] })),
      open_cases: analytics.open ?? null,
      resolved: analytics.resolved ?? null,
      duplicates_linked: analytics.duplicates ?? null,
      awaiting_info: analytics.awaitingInfo ?? null,
      median_route_minutes: analytics.medianRouteMinutes ?? null,
      routed_today: analytics.routedToday ?? null,
      by_category: Array.isArray(analytics.byCategory)
        ? analytics.byCategory.map((row) => ({
            category: row.category,
            label: row.label,
            count: row.count,
          }))
        : [],
      recent_events: Array.isArray(body.events)
        ? body.events.slice(0, 5).map((event) => ({
            type: event.type,
            message: event.message,
            at_label: dateLabel(event.createdAt),
          }))
        : [],
      storage: body.storage ?? null,
      model: body.model ?? null,
      demo: body.demo === true,
      demo_note: DEMO_NOTE,
      reporter_url:
        typeof window === "undefined" ? "/" : `${window.location.origin}/`,
    };
  }

  static findCasesAction() {
    return {
      name: "find_open_cases",
      description:
        "List open civic cases, newest first: public case ID, summary, category, area, urgency, status, agency and when it was opened. Optionally filter by category, area (neighborhood) or status. Returns a total and the matching cases up to limit. Open cases are the ones not yet resolved or rejected. Call it to answer what cases exist in an area or category. It does not search resolved or rejected cases.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {
          category: {
            type: "string",
            enum: CATEGORIES,
            description: "Only cases in this category.",
          },
          neighborhood: {
            type: "string",
            enum: NEIGHBORHOODS,
            description: "Only cases in this Freetown area.",
          },
          status: {
            type: "string",
            enum: ["awaiting_info", "routed", "in_progress"],
            description: "Only cases with this status.",
          },
          limit: {
            type: "integer",
            minimum: 1,
            maximum: 25,
            description: "How many cases to return. Default 10.",
          },
        },
        additionalProperties: false,
      },
      execute: DeskActions.findCases,
    };
  }

  static async findCases(args) {
    const limit = Number.isInteger(args.limit) ? args.limit : 10;
    const response = await fetch("/api/reports?open=1&limit=100", {
      headers: { accept: "application/json" },
      cache: "no-store",
    });
    const body = await readJson(response);
    if (!response.ok || !body || !Array.isArray(body.reports)) {
      return failure(response, body);
    }
    let reports = body.reports;
    if (args.category) {
      reports = reports.filter((report) => report.category === args.category);
    }
    if (args.neighborhood) {
      reports = reports.filter(
        (report) => report.neighborhood === args.neighborhood,
      );
    }
    if (args.status) {
      reports = reports.filter((report) => report.status === args.status);
    }
    return {
      ok: true,
      filters: {
        category: args.category ?? null,
        neighborhood: args.neighborhood ?? null,
        status: args.status ?? null,
      },
      total: reports.length,
      returned: Math.min(limit, reports.length),
      cases: reports.slice(0, limit).map((report) => ({
        case_id: report.publicId,
        summary: report.summary,
        category: report.category,
        category_label: CATEGORY_LABELS[report.category] ?? report.category,
        neighborhood: report.neighborhood,
        urgency: report.urgency,
        status: report.status,
        status_label: STATUS_LABELS[report.status] ?? report.status,
        agency_id: report.agencyId ?? null,
        duplicate_of: report.duplicateOf ?? null,
        opened_at_label: dateLabel(report.createdAt),
        url: caseLink(report.publicId),
      })),
      truncated: reports.length > limit,
    };
  }

  static getCaseAction() {
    return {
      name: "get_case",
      description:
        "Read one case by its public ID, such as CP-2K5X: its summary, category, area, urgency, status, owning agency, response target and when it was opened (already written as readable text, in fields ending _label), the resident update written for it, whether it was linked to an earlier case as a duplicate, and the five agent steps that produced it with each step's status, model and duration. Use it to answer what happened to a case or why it was routed as it was. Returns ok false with a reason when there is no such case.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {
          case_id: {
            type: "string",
            minLength: 3,
            maxLength: 40,
            description:
              "The public case ID exactly as the resident gave it, such as CP-2K5X.",
          },
        },
        required: ["case_id"],
        additionalProperties: false,
      },
      execute: DeskActions.getCase,
    };
  }

  static async getCase(args) {
    const caseId = String(args.case_id ?? "").trim();
    if (!caseId) return { ok: false, reason: "Give a case ID to look up." };
    const response = await fetch(
      `/api/reports/${encodeURIComponent(caseId)}`,
      { headers: { accept: "application/json" }, cache: "no-store" },
    );
    const body = await readJson(response);
    if (response.status === 404) {
      return {
        ok: false,
        reason: `No case with ID ${caseId} exists on the public desk. Check the ID with the resident; IDs look like CP-2K5X.`,
      };
    }
    if (!response.ok || !body || !body.publicId) return failure(response, body);

    const result = traceToResult(body);
    return {
      ...result,
      reasoning: Array.isArray(body.steps)
        ? body.steps.map((step) => ({
            agent: step.agent,
            status: step.status,
            model: step.model,
            summary: String(step.reasoning ?? "").slice(0, 280),
            duration_ms: step.durationMs,
          }))
        : [],
      timeline: Array.isArray(body.events)
        ? body.events.slice(-8).map((event) => ({
            type: event.type,
            message: event.message,
            at_label: dateLabel(event.createdAt),
          }))
        : [],
    };
  }

  static listAgenciesAction() {
    return {
      name: "list_agencies",
      description:
        "List the agency desks this civic desk routes to: each agency's name, the categories it owns, its channel, its response target in hours and what it handles. Use it for any question about which agency owns a problem or how long its response target is. The contact entries in the directory are illustrative placeholders in this prototype.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: DeskActions.listAgencies,
    };
  }

  static async listAgencies() {
    const response = await fetch("/api/agencies", {
      headers: { accept: "application/json" },
      cache: "no-store",
    });
    const body = await readJson(response);
    if (!response.ok || !body || !Array.isArray(body.agencies)) {
      return failure(response, body);
    }
    return {
      ok: true,
      note: "Contact addresses and phone numbers in this prototype are illustrative placeholders, not the agencies' published channels.",
      agencies: body.agencies.map((agency) => ({
        name: agency.name,
        categories: agency.categories,
        category_labels: agency.categories.map(
          (category) => CATEGORY_LABELS[category] ?? category,
        ),
        channel: agency.channel,
        sla_hours: agency.slaHours,
        handles: agency.description,
      })),
    };
  }

  static fileReportAction() {
    return {
      name: "file_report",
      description:
        "File one civic report into the five-agent desk: intake, dedupe, verify, route and follow-up. Pass the resident's own words as text, at least 20 characters and at most 2,000, and the Freetown area as neighborhood; category is optional and should only be passed if the resident chose it. The browser asks the resident to confirm before this runs, and the desk saves a case. Returns the case ID, what the desk decided (summary, category, urgency, owning agency, response target, duplicate link), the verification verdict and reasons, and each agent step. Dates come already written for a resident as response_target_label and created_at_label: quote those, never a raw timestamp. If the verification gate declines the report, the case ID is still returned with status rejected and the reasons; no agency was dispatched. Never invent a result: report only what this returns.",
      effect: "irreversible",
      timeoutMs: 120000,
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
            enum: NEIGHBORHOODS,
            description: "The Freetown area where the problem is.",
          },
          category: {
            type: "string",
            enum: CATEGORIES,
            description: "Optional. Only if the resident chose a category.",
          },
        },
        required: ["text", "neighborhood"],
        additionalProperties: false,
      },
      execute: DeskActions.fileReport,
    };
  }

  static async fileReport(args) {
    const check = validateReportArgs(args);
    if (!check.ok) return { ok: false, reason: check.reason };

    const payload = {
      text: args.text.trim(),
      neighborhood: args.neighborhood,
    };
    if (args.category) payload.category = args.category;

    const response = await fetch("/api/reports", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/x-ndjson" },
      body: JSON.stringify(payload),
    });

    const contentType = response.headers.get("content-type") ?? "";
    if (!response.ok || !contentType.includes("ndjson") || !response.body) {
      const body = await readJson(response);
      return failure(response, body);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let finalTrace = null;
    let streamError = null;

    const consume = (line) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      let event;
      try {
        event = JSON.parse(trimmed);
      } catch {
        return;
      }
      if (event.type === "done" && event.report) finalTrace = event.report;
      if (event.type === "error" && typeof event.message === "string") {
        streamError = event.message;
      }
    };

    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let newline = buffer.indexOf("\n");
      while (newline >= 0) {
        consume(buffer.slice(0, newline));
        buffer = buffer.slice(newline + 1);
        newline = buffer.indexOf("\n");
      }
    }
    buffer += decoder.decode();
    consume(buffer);

    if (streamError) return { ok: false, reason: streamError };
    if (!finalTrace) {
      return {
        ok: false,
        reason:
          "The desk stopped before it finished this report. Check the public desk for a new case before telling the resident it failed.",
      };
    }
    return traceToResult(finalTrace);
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = DeskActions.registerActions;

// The action bridge reuses the same code when another agent site calls this desk, so a
// partner's read or write runs exactly the checks the page runs. The static methods use
// no instance state, so their references are safe to pass around.
export const readDeskSnapshot = DeskActions.snapshot;
export const findOpenCases = DeskActions.findCases;
export const readCase = DeskActions.getCase;
export const readAgencies = DeskActions.listAgencies;
export const submitReport = DeskActions.fileReport;
