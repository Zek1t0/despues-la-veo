import { useCallback, useRef, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { AppState, Platform } from "react-native";
import { editorialClock } from "../../core/granularCoverage";
import { releaseClockKey } from "../../core/releaseCalendarPresentation";
import { type ReleaseCalendarProjection } from "../../core/releaseCalendar";
import { observeLibraryProjection } from "../../storage/libraryInvalidation";

type State<T> = { key: string; projection?: T; error?: boolean };
export function useReleaseCalendar<T extends ReleaseCalendarProjection>(key: string, read: (now: number) => Promise<T>) {
  const [state, setState] = useState<State<T>>();
  const [today, setToday] = useState(() => editorialClock(new Date()).day);
  const refresh = useRef<() => void>(() => {});
  useFocusEffect(useCallback(() => {
    let timer: ReturnType<typeof setTimeout>;
    let boundary: number | null = null;
    let clockKey = releaseClockKey(new Date());
    let active = true;
    let epoch = 0;
    const observer = observeLibraryProjection(
      async () => {
        const reading = epoch;
        try { return { reading, projection: await read(Date.now()) }; }
        catch { return { reading, projection: undefined }; }
      }, ({ reading, projection }) => {
        if (!active || reading !== epoch) return;
        if (!projection) { boundary = null; setState({ key, error: true }); return; }
        boundary = projection.nextEvidenceChange;
        setState({ key, projection });
        schedule();
      }
    );
    function schedule() {
      clearTimeout(timer);
      const now = Date.now();
      const delay = editorialClock(new Date(now)).delay;
      timer = setTimeout(tick, Math.max(1, boundary !== null ? Math.min(delay, boundary - now) : delay));
    }
    function tick() {
      const now = new Date();
      const nextKey = releaseClockKey(now);
      setToday(editorialClock(now).day);
      if (nextKey !== clockKey || boundary !== null && now.valueOf() >= boundary) {
        clockKey = nextKey;
        epoch++;
        boundary = null;
        void observer.refresh();
      }
      schedule();
    }
    function reload() {
      epoch++;
      tick();
      void observer.refresh();
    }
    refresh.current = () => { setState({ key }); reload(); };
    setState({ key });
    reload();
    const app = AppState.addEventListener("change", value => { if (value === "active") reload(); });
    if (Platform.OS === "web") {
      window.addEventListener("focus", reload);
      document.addEventListener("visibilitychange", reload);
    }
    return () => {
      active = false;
      observer();
      clearTimeout(timer);
      app.remove();
      if (Platform.OS === "web") {
        window.removeEventListener("focus", reload);
        document.removeEventListener("visibilitychange", reload);
      }
      refresh.current = () => {};
    };
  }, [key, read]));
  return { ...(state?.key === key ? state : undefined), today, retry: () => refresh.current() };
}
