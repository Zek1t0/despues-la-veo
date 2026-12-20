import { localCivilDay, guideEvidenceCurrent } from "./granularCoverage";
import { metadataDate, metadataTimestamp } from "./metadataValidation";
import type { ProviderReference } from "./providerReference";
import type { UnitReference } from "./libraryBackupV11";
import type { TitleStatus } from "./savedTitle";

export type ReleaseEventKind = "work-release" | "episode-air" | "translation-publication";
export type ReleaseEvidenceValidity = "current" | "retained" | "expired" | "indeterminate";

export type ReleaseEvidence = Readonly<{
  source: "metadata" | "guide";
  validity: ReleaseEvidenceValidity;
  checkedAt: number | null;
}>;

export type ReleaseDate =
  | Readonly<{ precision: "day"; originalDate: string; localDay: string; instant: null }>
  | Readonly<{ precision: "instant"; originalDate: string; localDay: string; instant: number }>;

type ReleaseIdentity = Readonly<{ savedTitleId: string; workReference: ProviderReference }> & (
  | Readonly<{ kind: "work-release"; unitReference?: never }>
  | Readonly<{ kind: "episode-air" | "translation-publication"; unitReference: UnitReference }>
);

export type ReleaseEvent = ReleaseIdentity & ReleaseDate & Readonly<{
  status: TitleStatus;
  label: string;
  language?: string | null;
  localChapterId?: string;
  unavailable?: boolean;
  evidence: ReleaseEvidence;
}>;

export type ReleaseCalendarFilters = Readonly<{
  statuses: readonly TitleStatus[];
  sources?: readonly string[];
  kinds?: readonly ReleaseEventKind[];
  languages?: readonly (string | null)[];
}>;

export const DEFAULT_RELEASE_CALENDAR_FILTERS: ReleaseCalendarFilters = {
  statuses: ["planned", "watching"],
};

export type ReleaseCalendarInterval = Readonly<{
  from: string;
  until: string;
  fromInstant: number;
  untilInstant: number;
}>;

export type ReleaseCalendarQuery = Readonly<{
  interval: ReleaseCalendarInterval;
  filters: ReleaseCalendarFilters;
  now: number;
}>;

export function civilReleaseDate(value: unknown): ReleaseDate | null {
  return metadataDate(value)
    ? { precision: "day", originalDate: value, localDay: value, instant: null }
    : null;
}

export function instantReleaseDate(value: unknown): ReleaseDate | null {
  if (typeof value !== "string" ||
      !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(value) ||
      !metadataDate(value.slice(0, 10))) return null;
  const instant = Date.parse(value);
  if (!Number.isFinite(instant)) return null;
  const localDay = localCivilDay(new Date(instant));
  return metadataDate(localDay) ? { precision: "instant", originalDate: value, localDay, instant } : null;
}

function localMidnight(day: string): number {
  const date = new Date(0);
  const [year, month, dateOfMonth] = day.split("-").map(Number);
  date.setFullYear(year, month - 1, dateOfMonth);
  date.setHours(0, 0, 0, 0);
  return date.valueOf();
}

export function releaseCalendarInterval(from: string, until: string): ReleaseCalendarInterval {
  if (!metadataDate(from) || !metadataDate(until) || from >= until) {
    throw new Error("Intervalo de calendario inválido.");
  }
  return { from, until, fromInstant: localMidnight(from), untilInstant: localMidnight(until) };
}

export function releaseEventKey(event: ReleaseIdentity): string {
  const work = event.workReference;
  const unit = event.unitReference;
  return JSON.stringify([event.savedTitleId, work.provider, work.resourceNamespace, work.externalId, event.kind,
    ...(unit ? [unit.provider, unit.parentNamespace, unit.parentId, unit.namespace, unit.externalId] : [])]);
}

export function releaseEventMatches(event: ReleaseEvent, { interval, filters }: ReleaseCalendarQuery): boolean {
  return event.localDay >= interval.from && event.localDay < interval.until &&
    (event.precision === "day" || event.instant >= interval.fromInstant && event.instant < interval.untilInstant) &&
    filters.statuses.includes(event.status) &&
    (!filters.sources || filters.sources.includes(event.workReference.provider)) &&
    (!filters.kinds || filters.kinds.includes(event.kind)) &&
    (event.kind !== "translation-publication" || !filters.languages || filters.languages.includes(event.language ?? null));
}

export function guideReleaseValidity(checkedAt: number | null, now: number): ReleaseEvidenceValidity {
  if (!metadataTimestamp(checkedAt) || !metadataTimestamp(now) || checkedAt > now) return "indeterminate";
  return guideEvidenceCurrent(checkedAt, now) ? "current" : "expired";
}

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

export function compareReleaseEvents(left: ReleaseEvent, right: ReleaseEvent): number {
  // Civil dates have unknown times and precede timed publications on the same day.
  return compareText(left.localDay, right.localDay) ||
    (left.instant ?? -Infinity) - (right.instant ?? -Infinity) ||
    compareText(left.kind, right.kind) ||
    compareText(releaseEventKey(left), releaseEventKey(right));
}

export type ReleaseCalendarRow = Readonly<{
  key: string;
  event: ReleaseEvent;
  members: readonly ReleaseEvent[];
}>;

/** Group only verified local chapter identities, after applying the query filters. */
export function groupReleaseCalendarEvents(events: readonly ReleaseEvent[], query: ReleaseCalendarQuery): ReleaseCalendarRow[] {
  const groups = new Map<string, { key: string; event: ReleaseEvent; members: ReleaseEvent[] }>();
  for (const event of events.filter(event => releaseEventMatches(event, query)).sort(compareReleaseEvents)) {
    const work = event.workReference;
    const key = event.kind === "translation-publication" && event.localChapterId
      ? JSON.stringify([event.savedTitleId, work.provider, work.resourceNamespace, work.externalId, event.localChapterId, event.localDay])
      : releaseEventKey(event);
    const existing = groups.get(key);
    if (existing) existing.members.push(event);
    else groups.set(key, { key, event, members: [event] });
  }
  return [...groups.values()];
}

export type ReleaseCoverage = Readonly<{
  savedTitleId: string;
  workReference: ProviderReference;
  kind: ReleaseEventKind;
  coverage: "partial" | "unknown" | "accredited";
}>;

export type ReleaseCalendarProjection = Readonly<{
  events: readonly ReleaseEvent[];
  rows: readonly ReleaseCalendarRow[];
  coverage: readonly ReleaseCoverage[];
  nextEvidenceChange: number | null;
}>;

export function upcomingReleaseQuery(now: number): ReleaseCalendarQuery {
  const today = new Date(now);
  const until = new Date(now);
  until.setDate(until.getDate() + 30);
  return {
    now, interval: releaseCalendarInterval(localCivilDay(today), localCivilDay(until)),
    filters: DEFAULT_RELEASE_CALENDAR_FILTERS,
  };
}
