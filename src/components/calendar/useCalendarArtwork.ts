import { useEffect, useState } from "react";
import { Platform } from "react-native";
import type { ReleaseCalendarRow } from "../../core/releaseCalendar";
import { readCalendarArtwork, type CalendarArtwork } from "../../storage/calendarArtworkRepo";

import { calendarArtworkKey } from "../../core/releaseCalendarPresentation";

export function useCalendarArtwork(rows: readonly ReleaseCalendarRow[], enabled: boolean, revision: unknown) {
  const key = calendarArtworkKey(rows, enabled, Platform.OS);
  const [loaded, setLoaded] = useState<{ key: string; revision: unknown; artwork: ReadonlyMap<string, CalendarArtwork> }>();
  useEffect(() => {
    if (key === null) return;
    let active = true;
    void readCalendarArtwork(JSON.parse(key)).then(artwork => {
      if (active) setLoaded({ key, revision, artwork });
    }).catch(() => {});
    return () => { active = false; };
  }, [key, revision]);
  return loaded?.key === key && loaded.revision === revision ? loaded.artwork : undefined;
}
