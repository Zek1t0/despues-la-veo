import { useCallback, useRef, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { DEFAULT_CALENDAR_VISUAL_PREFERENCES, readCalendarVisualPreferences, writeCalendarVisualPreferences, type CalendarVisualPreferences } from "../../storage/calendarVisualPreferences";

export function useCalendarVisualPreferences() {
  const [value, setValue] = useState(DEFAULT_CALENDAR_VISUAL_PREFERENCES);
  const [error, setError] = useState(false);
  const latest = useRef(value);

  useFocusEffect(useCallback(() => {
    let active = true;
    void readCalendarVisualPreferences().then(next => {
      if (active) { latest.current = next; setValue(next); setError(false); }
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, []));
  function update(patch: Partial<CalendarVisualPreferences>) {
    const next = { ...latest.current, ...patch };
    latest.current = next;
    setValue(next);
    void writeCalendarVisualPreferences(next).then(() => setError(false), () => setError(true));
  }
  return { value, update, error };
}
