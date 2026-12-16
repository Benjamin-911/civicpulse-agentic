import { createClient, type Client, type InValue, type Row } from "@libsql/client";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { derivePublicId } from "./logic";
import { getAgency } from "./agencies";
import type {
  Agency,
  AgentName,
  AgentStep,
  Category,
  Report,
  ReportEvent,
  ReportStatus,
  ReportWithTrace,
  StepStatus,
  Urgency,
} from "./types";

export type StorageMode = "turso" | "file" | "memory";

interface StorageTarget {
  mode: StorageMode;
  url: string;
  authToken?: string;
}

function resolveTarget(): StorageTarget {
  const url = process.env.TURSO_DATABASE_URL?.trim();
  if (url) {
    // A `file:` URL is a local SQLite database opened through libSQL, not a
    // hosted Turso database. Calling it "file" keeps /api/health honest and
    // lets the first-use mkdir below create the directory.
    return {
      mode: url.startsWith("file:") ? "file" : "turso",
      url,
      authToken: process.env.TURSO_AUTH_TOKEN?.trim() || undefined,
    };
  }

  // Vercel's filesystem is read-only, so a deployed instance without Turso
  // falls back to an in-process database that is seeded on first use. It is
  // honest about being ephemeral rather than failing with a 500.
  if (process.env.VERCEL || process.env.CIVICPULSE_MEMORY_DB === "1") {
    return { mode: "memory", url: ":memory:" };
  }

  const file = path
    .join(process.cwd(), ".data", "civicpulse.db")
    .replace(/\\/g, "/");
  return { mode: "file", url: `file:${file}` };
}

const target = resolveTarget();

export function storageMode(): StorageMode {
  return target.mode;
}

export function storageIsPersistent(): boolean {
  return target.mode !== "memory";
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  public_id TEXT NOT NULL UNIQUE,
  text TEXT NOT NULL,
  category TEXT NOT NULL,
  neighborhood TEXT NOT NULL,
  location_text TEXT,
  urgency TEXT NOT NULL,
  status TEXT NOT NULL,
  summary TEXT,
  confidence REAL,
  agency_id TEXT,
  duplicate_of TEXT,
  contact TEXT,
  due_at TEXT,
  citizen_message TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  routed_at TEXT,
  resolved_at TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS reports_public_id_idx ON reports(public_id);
CREATE INDEX IF NOT EXISTS reports_created_idx ON reports(created_at DESC);
CREATE INDEX IF NOT EXISTS reports_status_idx ON reports(status);

CREATE TABLE IF NOT EXISTS report_steps (
  id TEXT PRIMARY KEY,
  report_id TEXT NOT NULL,
  agent TEXT NOT NULL,
  status TEXT NOT NULL,
  title TEXT NOT NULL,
  reasoning TEXT NOT NULL,
  input TEXT,
  output TEXT,
  confidence REAL,
  duration_ms INTEGER NOT NULL,
  model TEXT NOT NULL,
  attempt INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS steps_report_idx ON report_steps(report_id, created_at);

CREATE TABLE IF NOT EXISTS report_events (
  id TEXT PRIMARY KEY,
  report_id TEXT NOT NULL,
  type TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS events_report_idx ON report_events(report_id, created_at);
CREATE INDEX IF NOT EXISTS events_created_idx ON report_events(created_at DESC);
`;

let clientPromise: Promise<Client> | null = null;

async function initialise(): Promise<Client> {
  if (target.mode === "file") {
    const file = target.url.replace(/^file:/, "");
    await mkdir(path.dirname(file), { recursive: true });
  }

  const client = createClient({
    url: target.url,
    authToken: target.authToken,
  });

  await client.executeMultiple(SCHEMA);
  return client;
}

export function getDb(): Promise<Client> {
  clientPromise ??= initialise().catch((error) => {
    // Let the next request retry a failed cold start.
    clientPromise = null;
    throw error;
  });
  return clientPromise;
}

/* ------------------------------------------------------------------ mapping */

function text(value: InValue | undefined): string {
  return typeof value === "string" ? value : String(value ?? "");
}

function optionalText(value: InValue | undefined): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function number(value: InValue | undefined): number | null {
  return typeof value === "number" ? value : null;
}

export function mapReport(row: Row): Report {
  return {
    id: text(row.id),
    publicId: text(row.public_id),
    text: text(row.text),
    category: text(row.category) as Category,
    neighborhood: text(row.neighborhood),
    locationText: optionalText(row.location_text),
    urgency: text(row.urgency) as Urgency,
    status: text(row.status) as ReportStatus,
    summary: optionalText(row.summary),
    confidence: number(row.confidence),
    agencyId: optionalText(row.agency_id),
    duplicateOf: optionalText(row.duplicate_of),
    contact: optionalText(row.contact),
    dueAt: optionalText(row.due_at),
    citizenMessage: optionalText(row.citizen_message),
    createdAt: text(row.created_at),
    updatedAt: text(row.updated_at),
    routedAt: optionalText(row.routed_at),
    resolvedAt: optionalText(row.resolved_at),
  };
}

function mapStep(row: Row): AgentStep {
  const parse = (value: InValue | undefined): unknown => {
    if (typeof value !== "string" || !value) return null;
    try {
      return JSON.parse(value);
    } catch {
      return null;
    }
  };

  return {
    id: text(row.id),
    reportId: text(row.report_id),
    agent: text(row.agent) as AgentName,
    status: text(row.status) as StepStatus,
    title: text(row.title),
    reasoning: text(row.reasoning),
    input: parse(row.input),
    output: parse(row.output),
    confidence: number(row.confidence),
    durationMs: Number(row.duration_ms ?? 0),
    model: text(row.model),
    attempt: Number(row.attempt ?? 1),
    createdAt: text(row.created_at),
  };
}

function mapEvent(row: Row): ReportEvent {
  return {
    id: text(row.id),
    reportId: text(row.report_id),
    type: text(row.type) as ReportEvent["type"],
    message: text(row.message),
    createdAt: text(row.created_at),
  };
}

/* ------------------------------------------------------------------- writes */

export interface NewReport {
  text: string;
  category: Category;
  neighborhood: string;
  contact: string | null;
  now?: Date;
}

export async function createReport(input: NewReport): Promise<Report> {
  const client = await getDb();
  const now = (input.now ?? new Date()).toISOString();

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const id = crypto.randomUUID();
    const publicId = derivePublicId();

    try {
      await client.execute({
        sql: `INSERT INTO reports
          (id, public_id, text, category, neighborhood, urgency, status, contact,
           created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, 'normal', 'received', ?, ?, ?)`,
        args: [
          id,
          publicId,
          input.text,
          input.category,
          input.neighborhood,
          input.contact,
          now,
          now,
        ],
      });

      return {
        id,
        publicId,
        text: input.text,
        category: input.category,
        neighborhood: input.neighborhood,
        locationText: null,
        urgency: "normal",
        status: "received",
        summary: null,
        confidence: null,
        agencyId: null,
        duplicateOf: null,
        contact: input.contact,
        dueAt: null,
        citizenMessage: null,
        createdAt: now,
        updatedAt: now,
        routedAt: null,
        resolvedAt: null,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const collision = message.includes("UNIQUE") && message.includes("public_id");
      if (!collision || attempt === 2) throw error;
    }
  }

  throw new Error("Could not allocate a public ID");
}

export type ReportPatch = Partial<
  Pick<
    Report,
    | "text"
    | "category"
    | "neighborhood"
    | "locationText"
    | "urgency"
    | "status"
    | "summary"
    | "confidence"
    | "agencyId"
    | "duplicateOf"
    | "contact"
    | "dueAt"
    | "citizenMessage"
    | "updatedAt"
    | "routedAt"
    | "resolvedAt"
  >
>;

const PATCH_COLUMNS: Record<keyof ReportPatch, string> = {
  text: "text",
  category: "category",
  neighborhood: "neighborhood",
  locationText: "location_text",
  urgency: "urgency",
  status: "status",
  summary: "summary",
  confidence: "confidence",
  agencyId: "agency_id",
  duplicateOf: "duplicate_of",
  contact: "contact",
  dueAt: "due_at",
  citizenMessage: "citizen_message",
  updatedAt: "updated_at",
  routedAt: "routed_at",
  resolvedAt: "resolved_at",
};

export async function updateReport(
  id: string,
  patch: ReportPatch,
): Promise<Report | null> {
  const entries = Object.entries(patch).filter(
    ([, value]) => value !== undefined,
  ) as Array<[keyof ReportPatch, ReportPatch[keyof ReportPatch]]>;

  if (entries.length === 0) {
    return getReportById(id);
  }

  const client = await getDb();
  const assignments = entries.map(([key]) => `${PATCH_COLUMNS[key]} = ?`);
  const args: InValue[] = entries.map(([, value]) => value ?? null);

  await client.execute({
    sql: `UPDATE reports SET ${assignments.join(", ")} WHERE id = ?`,
    args: [...args, id],
  });

  return getReportById(id);
}

export async function addStep(
  step: Omit<AgentStep, "id" | "createdAt"> &
    Partial<Pick<AgentStep, "id" | "createdAt">>,
): Promise<AgentStep> {
  const client = await getDb();
  const row: AgentStep = {
    ...step,
    id: step.id ?? crypto.randomUUID(),
    createdAt: step.createdAt ?? new Date().toISOString(),
  };

  await client.execute({
    sql: `INSERT INTO report_steps
      (id, report_id, agent, status, title, reasoning, input, output,
       confidence, duration_ms, model, attempt, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      row.id,
      row.reportId,
      row.agent,
      row.status,
      row.title,
      row.reasoning,
      row.input === null ? null : JSON.stringify(row.input),
      row.output === null ? null : JSON.stringify(row.output),
      row.confidence,
      row.durationMs,
      row.model,
      row.attempt,
      row.createdAt,
    ],
  });

  return row;
}

export async function addEvent(
  reportId: string,
  type: ReportEvent["type"],
  message: string,
  createdAt?: string,
): Promise<ReportEvent> {
  const client = await getDb();
  const event: ReportEvent = {
    id: crypto.randomUUID(),
    reportId,
    type,
    message,
    createdAt: createdAt ?? new Date().toISOString(),
  };

  await client.execute({
    sql: `INSERT INTO report_events (id, report_id, type, message, created_at)
      VALUES (?, ?, ?, ?, ?)`,
    args: [event.id, event.reportId, event.type, event.message, event.createdAt],
  });

  return event;
}

/* -------------------------------------------------------------------- reads */

export async function getReportById(id: string): Promise<Report | null> {
  const client = await getDb();
  const result = await client.execute({
    sql: "SELECT * FROM reports WHERE id = ? LIMIT 1",
    args: [id],
  });
  return result.rows[0] ? mapReport(result.rows[0]) : null;
}

export async function getReportByPublicId(
  publicId: string,
): Promise<Report | null> {
  const client = await getDb();
  const result = await client.execute({
    sql: "SELECT * FROM reports WHERE public_id = ? LIMIT 1",
    args: [publicId.toUpperCase()],
  });
  return result.rows[0] ? mapReport(result.rows[0]) : null;
}

export interface ListOptions {
  limit?: number;
  status?: ReportStatus;
  agencyId?: string;
  category?: Category;
  openOnly?: boolean;
  since?: string;
}

export async function listReports(
  options: ListOptions = {},
): Promise<Report[]> {
  const client = await getDb();
  const clauses: string[] = [];
  const args: InValue[] = [];

  if (options.status) {
    clauses.push("status = ?");
    args.push(options.status);
  }
  if (options.agencyId) {
    clauses.push("agency_id = ?");
    args.push(options.agencyId);
  }
  if (options.category) {
    clauses.push("category = ?");
    args.push(options.category);
  }
  if (options.openOnly) {
    clauses.push(
      "status IN ('received','processing','awaiting_info','routed','in_progress')",
    );
  }
  if (options.since) {
    clauses.push("created_at >= ?");
    args.push(options.since);
  }

  const limit = Math.min(Math.max(options.limit ?? 50, 1), 500);
  const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
  const result = await client.execute({
    sql: `SELECT * FROM reports ${where} ORDER BY created_at DESC LIMIT ?`,
    args: [...args, limit],
  });

  return result.rows.map(mapReport);
}

export async function countReports(): Promise<number> {
  const client = await getDb();
  const result = await client.execute("SELECT COUNT(*) AS count FROM reports");
  return Number(result.rows[0]?.count ?? 0);
}

export async function listSteps(reportId: string): Promise<AgentStep[]> {
  const client = await getDb();
  const result = await client.execute({
    sql: "SELECT * FROM report_steps WHERE report_id = ? ORDER BY created_at ASC, rowid ASC",
    args: [reportId],
  });
  return result.rows.map(mapStep);
}

export async function listEvents(reportId: string): Promise<ReportEvent[]> {
  const client = await getDb();
  const result = await client.execute({
    sql: "SELECT * FROM report_events WHERE report_id = ? ORDER BY created_at ASC, rowid ASC",
    args: [reportId],
  });
  return result.rows.map(mapEvent);
}

export interface RecentEvent extends ReportEvent {
  publicId: string;
}

export async function listRecentEvents(limit = 8): Promise<RecentEvent[]> {
  const client = await getDb();
  const result = await client.execute({
    sql: `SELECT e.*, r.public_id AS public_id
      FROM report_events e
      JOIN reports r ON r.id = e.report_id
      ORDER BY e.created_at DESC, e.rowid DESC
      LIMIT ?`,
    args: [Math.min(Math.max(limit, 1), 50)],
  });

  return result.rows.map((row) => ({
    ...mapEvent(row),
    publicId: text(row.public_id),
  }));
}

export async function getReportWithTrace(
  publicId: string,
): Promise<ReportWithTrace | null> {
  const report = await getReportByPublicId(publicId);
  if (!report) return null;

  const [steps, events, duplicate] = await Promise.all([
    listSteps(report.id),
    listEvents(report.id),
    report.duplicateOf
      ? getReportByPublicId(report.duplicateOf)
      : Promise.resolve(null),
  ]);

  const agency: Agency | null = getAgency(report.agencyId);

  return {
    ...report,
    steps,
    events,
    agency,
    duplicate: duplicate
      ? {
          publicId: duplicate.publicId,
          summary: duplicate.summary,
          neighborhood: duplicate.neighborhood,
          createdAt: duplicate.createdAt,
        }
      : null,
  };
}

export async function deleteAllReports(): Promise<void> {
  const client = await getDb();
  await client.executeMultiple(`
    DELETE FROM report_steps;
    DELETE FROM report_events;
    DELETE FROM reports;
  `);
}
