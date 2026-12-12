import { useEffect, useState } from "react";
import type { MediaClassification } from "../../core/mediaClassification";
import type { PersonalProgress } from "../../core/personalProgress";
import { observeLibraryProjection } from "../../storage/libraryInvalidation";
import { getPersonalProgress, setPersonalProgress, type ProgressDatabase } from "../../storage/personalProgressRepo";
import { PersonalProgressSection } from "./PersonalProgressSection";

export function ObservedPersonalProgress({ itemId, classification, database, active, quickAdvance }: {
  itemId: string; classification: MediaClassification; database?: ProgressDatabase; active: boolean; quickAdvance?: boolean;
}) {
  const [progress, setProgress] = useState<PersonalProgress | null>(null);
  const [readError, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    setLoading(true);
    return observeLibraryProjection(() => getPersonalProgress(itemId, database), value => {
      setProgress(value); setError(null); setLoading(false);
    }, ids => ids.includes(itemId), error => { setError(error); setLoading(false); }, true);
  }, [itemId, database, retry]);
  return <PersonalProgressSection compact quickAdvance={quickAdvance} itemId={itemId} classification={classification} active={active}
    progress={progress} readError={readError} loading={loading} onRetry={() => setRetry(value => value + 1)}
    save={intent => setPersonalProgress(intent, database)} onConfirmed={setProgress} />;
}
