import { NEIGHBORHOODS } from "./neighborhoods";
import { CATEGORY_LABELS, STATUS_LABELS } from "./labels";
import { formatDue } from "./format";
import {
  CATEGORIES,
  REPORT_STATUSES,
  type Category,
  type DedupeCandidate,
  type Report,
  type ReportStatus,
  type Urgency,
} from "./types";

export {
  AGENT_BLURBS,
  AGENT_LABELS,
  CATEGORY_LABELS,
  STATUS_LABELS,
  URGENCY_LABELS,
} from "./labels";
export { formatClock, formatDue, formatRelative } from "./format";

const STOPWORDS = new Set([
  "a",
  "an",
  "and",
  "are",
  "as",
  "at",
  "be",
  "because",
  "been",
  "but",
  "by",
  "can",
  "for",
  "from",
  "has",
  "have",
  "he",
  "her",
  "here",
  "him",
  "his",
  "how",
  "i",
  "if",
  "in",
  "is",
  "it",
  "its",
  "me",
  "my",
  "no",
  "not",
  "of",
  "on",
  "or",
  "our",
  "please",
  "she",
  "so",
  "that",
  "the",
  "their",
  "them",
  "there",
  "they",
  "this",
  "to",
  "too",
  "us",
  "was",
  "we",
  "were",
  "what",
  "when",
  "where",
  "which",
  "who",
  "why",
  "will",
  "with",
  "you",
  "your",
]);

export function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function stem(word: string): string {
  if (word.length > 5 && word.endsWith("ing")) return word.slice(0, -3);
  if (word.length > 4 && word.endsWith("ed")) return word.slice(0, -2);
  if (word.length > 4 && word.endsWith("es")) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s")) return word.slice(0, -1);
  return word;
}

export function tokenize(value: string): string[] {
  return normalizeText(value)
    .split(" ")
    .filter((word) => word.length >= 3 && !STOPWORDS.has(word))
    .map(stem);
}

export function similarity(left: string, right: string): number {
  const a = new Set(tokenize(left));
  const b = new Set(tokenize(right));
  if (a.size === 0 || b.size === 0) return 0;

  let shared = 0;
  for (const word of a) if (b.has(word)) shared += 1;
  const union = a.size + b.size - shared;
  return union === 0 ? 0 : shared / union;
}

const CATEGORY_KEYWORDS: Record<Category, Array<[string, number]>> = {
  water: [
    ["water", 3],
    ["tap", 3],
    ["pipe", 3],
    ["leak", 3],
    ["burst", 3],
    ["dry", 2],
    ["guma", 3],
    ["well", 2],
    ["borehole", 2],
    ["sewage", 2],
    ["pump", 2],
  ],
  waste: [
    ["garbage", 3],
    ["trash", 3],
    ["rubbish", 3],
    ["dump", 3],
    ["waste", 2],
    ["bin", 2],
    ["litter", 2],
    ["drain", 3],
    ["drainage", 3],
    ["open drain", 3],
    ["blocked drain", 3],
    ["sewer", 3],
    ["dirty water", 2],
    ["overflow", 2],
  ],
  electricity: [
    ["electricity", 3],
    ["power", 3],
    ["outage", 3],
    ["transformer", 3],
    ["cable", 2],
    ["wire", 2],
    ["edsa", 3],
    ["spark", 2],
    ["shock", 2],
    ["blackout", 3],
    ["meter", 2],
  ],
  roads: [
    ["road", 3],
    ["pothole", 3],
    ["street", 2],
    ["bridge", 2],
    ["walkway", 2],
    ["streetlight", 3],
    ["light pole", 2],
    ["traffic", 2],
    ["culvert", 2],
    ["footpath", 2],
    ["junction", 2],
  ],
  health: [
    ["health", 2],
    ["clinic", 2],
    ["hospital", 2],
    ["disease", 3],
    ["cholera", 4],
    ["malaria", 3],
    ["mosquito", 2],
    ["toilet", 2],
    ["sanitation", 2],
    ["smell", 1],
    ["rash", 2],
    ["diarrhoea", 3],
  ],
  other: [],
};

function scoreCategory(text: string, category: Category): number {
  const tokens = new Set(tokenize(text));
  const stemmed = ` ${tokenize(text).join(" ")} `;
  let score = 0;

  for (const [keyword, weight] of CATEGORY_KEYWORDS[category]) {
    if (keyword.includes(" ")) {
      const phrase = tokenize(keyword).join(" ");
      if (phrase && stemmed.includes(` ${phrase} `)) score += weight;
    } else if (tokens.has(stem(keyword))) {
      score += weight;
    }
  }

  return score;
}

export function inferCategory(
  text: string,
  fallback: Category = "other",
): Category {
  let best: Category = fallback;
  let bestScore = 0;

  for (const category of CATEGORIES) {
    const score = scoreCategory(text, category);
    if (score > bestScore) {
      best = category;
      bestScore = score;
    }
  }

  return bestScore === 0 ? fallback : best;
}

export function categoryScore(text: string, category: Category): number {
  return scoreCategory(text, category);
}

const CRITICAL_WORDS = [
  "fire",
  "collapse",
  "electrocution",
  "electrocuted",
  "live wire",
  "explosion",
  "flood",
  "trapped",
  "injury",
  "injured",
  "child",
  "children",
  "hospital",
  "burst main",
];

const HIGH_WORDS = [
  "burst",
  "leak",
  "overflow",
  "blocked",
  "no water",
  "outage",
  "fallen",
  "danger",
  "dangerous",
  "unsafe",
  "days",
  "week",
  "sick",
  "smell",
];

const LOW_WORDS = ["minor", "small", "cosmetic", "slightly", "sometime"];

export function inferUrgency(text: string): Urgency {
  const normalized = ` ${normalizeText(text)} `;
  const tokens = new Set(tokenize(text));
  const has = (word: string) => {
    const phrase = normalizeText(word);
    if (phrase.includes(" ")) return normalized.includes(` ${phrase} `);
    return tokens.has(stem(phrase));
  };

  if (CRITICAL_WORDS.some(has)) return "critical";
  if (HIGH_WORDS.some(has)) return "high";
  if (LOW_WORDS.some(has)) return "low";
  return "normal";
}

export function redactContact(text: string): string {
  return text
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[contact removed]")
    .replace(/(?:\+?\d[\d\s().-]{6,}\d)/g, "[contact removed]")
    .replace(/\s+/g, " ")
    .trim();
}

export function inferNeighborhood(text: string, fallback = "Other"): string {
  const normalized = ` ${normalizeText(text)} `;
  const sorted = [...NEIGHBORHOODS]
    .filter((item) => item.name !== "Other")
    .sort((a, b) => b.name.length - a.name.length);

  for (const item of sorted) {
    if (normalized.includes(` ${normalizeText(item.name)} `)) return item.name;
  }

  return fallback;
}

export function rankCandidates(
  report: Pick<Report, "category" | "neighborhood" | "text" | "createdAt">,
  candidates: Array<
    Pick<
      Report,
      | "publicId"
      | "category"
      | "neighborhood"
      | "text"
      | "summary"
      | "createdAt"
      | "status"
    >
  >,
  now = new Date(),
): DedupeCandidate[] {
  return candidates
    .filter(
      (candidate) =>
        candidate.status !== "rejected" &&
        candidate.status !== "resolved" &&
        candidate.status !== "failed",
    )
    .map((candidate) => {
      const textScore = similarity(report.text, candidate.text);
      const sameCategory = candidate.category === report.category ? 0.22 : 0;
      const sameNeighborhood =
        candidate.neighborhood === report.neighborhood ? 0.18 : 0;
      const ageDays =
        Math.abs(now.getTime() - new Date(candidate.createdAt).getTime()) /
        86_400_000;
      const recency = Math.max(0, 0.12 - ageDays * 0.01);
      const score = Math.min(
        1,
        textScore * 0.6 + sameCategory + sameNeighborhood + recency,
      );

      return {
        publicId: candidate.publicId,
        score: Number(score.toFixed(2)),
        summary:
          candidate.summary?.trim() || candidate.text.trim().slice(0, 120),
        neighborhood: candidate.neighborhood,
        createdAt: candidate.createdAt,
      };
    })
    .filter((candidate) => candidate.score >= 0.35)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
}

const URGENCY_FACTOR: Record<Urgency, number> = {
  critical: 0.5,
  high: 0.75,
  normal: 1,
  low: 1.5,
};

export function computeSla(agencySlaHours: number, urgency: Urgency): number {
  const target = Math.round(agencySlaHours * URGENCY_FACTOR[urgency]);
  return Math.max(2, Math.min(96, target));
}

export function addHours(iso: string, hours: number): string {
  return new Date(new Date(iso).getTime() + hours * 3_600_000).toISOString();
}

export function isOpenStatus(status: ReportStatus): boolean {
  return (
    status === "received" ||
    status === "processing" ||
    status === "awaiting_info" ||
    status === "routed" ||
    status === "in_progress"
  );
}

export function isSameDay(left: Date, right: Date): boolean {
  return (
    left.getFullYear() === right.getFullYear() &&
    left.getMonth() === right.getMonth() &&
    left.getDate() === right.getDate()
  );
}

export function derivePublicId(): string {
  const hex = globalThis.crypto
    .randomUUID()
    .replace(/-/g, "")
    .slice(0, 6)
    .toUpperCase();
  return `CP-${hex}`;
}

export interface CitizenMessageInput {
  publicId: string;
  agencyName: string;
  dueAt: string;
  duplicateOf: string | null;
  clarification?: string | null;
}

export function buildCitizenMessage(input: CitizenMessageInput): string {
  if (input.clarification) {
    return `Thanks — ${input.publicId} is saved. One detail would help the desk route it: ${input.clarification}`;
  }

  const linked = input.duplicateOf
    ? ` It is linked to the earlier report ${input.duplicateOf}, so you do not need to send it again.`
    : "";

  return `Thanks - ${input.publicId} is recorded and routed to ${input.agencyName}. The response target is ${formatDue(input.dueAt)}.${linked}`;
}

export interface AnalyticsBucket {
  label: string;
  count: number;
}

export interface Analytics {
  total: number;
  open: number;
  resolved: number;
  awaitingInfo: number;
  duplicates: number;
  lowConfidence: number;
  routedToday: number;
  medianRouteMinutes: number | null;
  byCategory: Array<{ category: Category; label: string; count: number }>;
  byStatus: Array<{ status: ReportStatus; label: string; count: number }>;
}

export function calculateAnalytics(reports: Report[]): Analytics {
  const total = reports.length;
  const open = reports.filter((report) => isOpenStatus(report.status)).length;
  const resolved = reports.filter(
    (report) => report.status === "resolved",
  ).length;
  const awaitingInfo = reports.filter(
    (report) => report.status === "awaiting_info",
  ).length;
  const duplicates = reports.filter((report) => report.duplicateOf).length;
  const lowConfidence = reports.filter(
    (report) => (report.confidence ?? 1) < 0.6,
  ).length;

  const routeMinutes = reports
    .filter((report): report is Report & { routedAt: string } =>
      Boolean(report.routedAt),
    )
    .map(
      (report) =>
        (new Date(report.routedAt).getTime() -
          new Date(report.createdAt).getTime()) /
        60_000,
    )
    .filter((value) => Number.isFinite(value) && value >= 0)
    .sort((a, b) => a - b);

  const medianRouteMinutes =
    routeMinutes.length === 0
      ? null
      : Math.round(routeMinutes[Math.floor(routeMinutes.length / 2)]);

  const today = new Date();
  const routedToday = reports.filter(
    (report) =>
      report.routedAt && isSameDay(new Date(report.routedAt), today),
  ).length;

  const byCategory = CATEGORIES.map((category) => ({
    category,
    label: CATEGORY_LABELS[category],
    count: reports.filter((report) => report.category === category).length,
  })).filter((bucket) => bucket.count > 0);

  const byStatus = REPORT_STATUSES.map((status) => ({
    status,
    label: STATUS_LABELS[status],
    count: reports.filter((report) => report.status === status).length,
  })).filter((bucket) => bucket.count > 0);

  return {
    total,
    open,
    resolved,
    awaitingInfo,
    duplicates,
    lowConfidence,
    routedToday,
    medianRouteMinutes,
    byCategory,
    byStatus,
  };
}

export function truncate(value: string, max: number): string {
  const trimmed = value.trim();
  return trimmed.length <= max ? trimmed : `${trimmed.slice(0, max - 1)}…`;
}

export function pluralize(count: number, one: string, many: string): string {
  return count === 1 ? one : many;
}

export interface DailyCount {
  date: string;
  label: string;
  count: number;
}

function localDayKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function calculateDailyCounts(
  reports: Report[],
  days = 7,
  now = new Date(),
): DailyCount[] {
  const window = Math.min(Math.max(days, 1), 30);
  const counts = new Map<string, number>();

  for (const report of reports) {
    const key = localDayKey(new Date(report.createdAt));
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  return Array.from({ length: window }, (_, index) => {
    const date = new Date(now);
    date.setDate(now.getDate() - (window - 1 - index));
    return {
      date: localDayKey(date),
      label: new Intl.DateTimeFormat("en-GB", {
        weekday: "short",
        day: "numeric",
      }).format(date),
      count: counts.get(localDayKey(date)) ?? 0,
    };
  });
}
