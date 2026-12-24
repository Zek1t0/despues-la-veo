import { initDb } from "./db";
import { runSerializedStorageMutation } from "./storageMutationQueue";
import { UPSERT_VIEW_PREFERENCE_SQL } from "./viewPreferencesRepo";

export type CalendarCoverMode = "both" | "agenda" | "none";
export type CalendarVisualPreferences = { counts: boolean; covers: CalendarCoverMode };
export const DEFAULT_CALENDAR_VISUAL_PREFERENCES: CalendarVisualPreferences = { counts: false, covers: "both" };
export function readCalendarVisualPreferences(): Promise<CalendarVisualPreferences> { return runSerializedStorageMutation(async()=>{
  const db = await initDb();
  const row = await db.getFirstAsync<{ value: string }>("SELECT value FROM app_preferences WHERE key=? LIMIT 1", "calendar.visual");
  if (!row) return DEFAULT_CALENDAR_VISUAL_PREFERENCES;
  try {
    const value = JSON.parse(row.value);
    return { counts: value.counts === true, covers: ["both","agenda","none"].includes(value.covers) ? value.covers : "both" };
  } catch { return DEFAULT_CALENDAR_VISUAL_PREFERENCES; }
}); }
export async function writeCalendarVisualPreferences(value: CalendarVisualPreferences) {
  await runSerializedStorageMutation(async()=>{
    const db = await initDb();
    await db.runAsync(UPSERT_VIEW_PREFERENCE_SQL, "calendar.visual", JSON.stringify(value), Date.now());
  });
}
