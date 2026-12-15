// The actions CivicPulse shares with other agent sites through its action bridge.
//
// The build names this file in bridge/agent-manifest.json. When another site's assistant
// calls this desk, the bridge loads this module in a hidden frame on the desk's origin,
// which has no page, so every read here runs the desk's own API code. Only the names in
// the manifest's actions.agentTools reach a partner's agents.
//
// Every action here is a thin wrapper around the same function the page's own action
// uses (../site-actions.js), so a partner's read or write gets exactly the checks, wording
// and refusal reasons a visitor gets on the site.
import {
  findOpenCases,
  readAgencies,
  readCase,
  readDeskSnapshot,
} from "../site-actions.js";
import { FileReportWindow } from "./file-report-window.js";

// The reads return only what the public desk already shows: counts, open cases, the
// agency directory and one case's page. Any site may read them, which also covers a
// visitor who started on a directory or on a partner's own partner.
const EVERY_SITE = ["*"];

/**
 * Shares the desk's public reads, and the one write, with the partner sites that call
 * this network.
 */
class BridgeActions {
  /**
   * Register the shared actions with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(BridgeActions.snapshotAction());
    actions.register(BridgeActions.findCasesAction());
    actions.register(BridgeActions.caseAction());
    actions.register(BridgeActions.agenciesAction());
    actions.register(FileReportWindow.definition());
  }

  static snapshotAction() {
    return {
      name: "get_desk_snapshot",
      description:
        "Read the desk's public numbers: open cases, resolved, duplicates linked, needs one detail, median route minutes, routed today, a breakdown by category, recent events, and the list of Freetown areas a report can name. The counts come from seeded demo cases; the result says so in demo_note. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: EVERY_SITE,
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: readDeskSnapshot,
    };
  }

  static findCasesAction() {
    return {
      name: "find_open_cases",
      description:
        "List open civic cases, newest first: public case ID, summary, category, area, urgency, status, agency and the readable time it was opened. Optionally filter by category, area (neighborhood) or status. Returns a total and the matching cases up to limit. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: EVERY_SITE,
      inputSchema: {
        type: "object",
        properties: {
          category: {
            type: "string",
            enum: ["water", "waste", "electricity", "roads", "health", "other"],
            description: "Only cases in this category.",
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
      execute: findOpenCases,
    };
  }

  static caseAction() {
    return {
      name: "get_case",
      description:
        "Read one case by its public ID, such as CP-2K5X: summary, category, area, urgency, status, owning agency, response target and opening time (already written as readable text), the resident update, any duplicate link, and the five agent steps. Returns ok false with a reason when there is no such case. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: EVERY_SITE,
      inputSchema: {
        type: "object",
        properties: {
          case_id: {
            type: "string",
            minLength: 3,
            maxLength: 40,
            description: "The public case ID exactly as given, such as CP-2K5X.",
          },
        },
        required: ["case_id"],
        additionalProperties: false,
      },
      execute: readCase,
    };
  }

  static agenciesAction() {
    return {
      name: "list_agencies",
      description:
        "List the agency desks this civic desk routes to: each agency's name, the categories it owns, its channel, its response target in hours and what it handles. Contact entries in the directory are illustrative placeholders in this prototype. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: EVERY_SITE,
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: readAgencies,
    };
  }
}

// The bridge calls the module's registerActions export.
export const registerActions = BridgeActions.registerActions;
