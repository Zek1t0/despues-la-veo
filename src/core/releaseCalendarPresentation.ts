import { providerReferencesEqual } from "./providerReference";
import { localCivilDay } from "./granularCoverage";
import { releaseCalendarInterval, type ReleaseCalendarRow, type ReleaseEvent, type ReleaseCoverage, type ReleaseEventKind } from "./releaseCalendar";

function civil(day: string) {
  const [year, month, date] = day.split("-").map(Number);
  const value = new Date(0);
  value.setFullYear(year, month - 1, date);
  value.setHours(12, 0, 0, 0);
  return value;
}
export function shiftCalendarMonth(day: string, amount: number) {
  const value = civil(day);
  value.setDate(1);
  value.setMonth(value.getMonth() + amount);
  return localCivilDay(value);
}
export function calendarMonth(day: string) {
  const first = civil(shiftCalendarMonth(day, 0));
  const start = new Date(first);
  start.setDate(first.getDate() - (first.getDay() + 6) % 7);
  const end = civil(shiftCalendarMonth(day, 1));
  end.setDate(end.getDate() + (7 - (end.getDay() + 6) % 7) % 7);
  const days: string[] = [];
  for (const cursor = new Date(start); cursor < end; cursor.setDate(cursor.getDate() + 1)) days.push(localCivilDay(cursor));
  return { days, interval: releaseCalendarInterval(localCivilDay(start), localCivilDay(end)),
    label: first.toLocaleDateString("es-AR", { month: "long", year: "numeric" }) };
}
export function calendarDayLabel(day: string) {
  return civil(day).toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" });
}
export function calendarDayMarkers(rows: readonly ReleaseCalendarRow[]) {
  const result = new Map<string, { count: number; kinds: Set<ReleaseEventKind> }>();
  for (const row of rows) {
    const day = row.event.localDay;
    const entry = result.get(day) ?? { count: 0, kinds: new Set<ReleaseEventKind>() };
    entry.count++;
    entry.kinds.add(row.event.kind);
    result.set(day, entry);
  }
  return result;
}
export function releaseClockKey(now: Date) {
  return JSON.stringify([localCivilDay(now), now.getTimezoneOffset(), Intl.DateTimeFormat().resolvedOptions().timeZone]);
}

export function releaseRowCoverage(event: ReleaseEvent, coverage: readonly ReleaseCoverage[]) {
  return coverage.find(entry => entry.savedTitleId === event.savedTitleId && entry.kind === event.kind &&
    providerReferencesEqual(entry.workReference, event.workReference));
}
export function calendarArtworkKey(rows: readonly ReleaseCalendarRow[], enabled: boolean, platform: string) {
  if (!enabled || platform === "web" || !rows.length) return null;
  return JSON.stringify([...new Set(rows.map(row => row.event.savedTitleId))].sort());
}
