import { parsePortableMetadata } from "../core/mediaMetadataState";
import { providerReferencesEqual } from "../core/providerReference";
import type { EnrichedMediaMetadata } from "../core/enrichedMediaMetadata";
import type { SavedTitleStorageReadDatabase } from "./savedTitleStorage";

export type CalendarArtwork = {
  imageProvider: string;
  posterUrl: string | null;
  metadata?: EnrichedMediaMetadata;
};

type ArtworkRow = {
  id: string;
  poster_url: string | null;
  provider: string;
  resource_namespace: string;
  external_id: string;
  metadata: string | null;
};

export async function readCalendarArtwork(ids: readonly string[], database?: SavedTitleStorageReadDatabase) {
  const result = new Map<string, CalendarArtwork>();
  if (!ids.length) return result;
  const db = database ?? await (await import("./db")).initDb();
  const rows = await db.getAllAsync<ArtworkRow>(`
    WITH visible AS (
      SELECT t.id,t.poster_url,r.provider,r.resource_namespace,r.external_id
      FROM json_each(?) ids JOIN saved_titles t ON t.id=ids.value
      LEFT JOIN media_metadata_selection s ON s.saved_title_id=t.id
      JOIN media_provider_references r ON r.saved_title_id=t.id AND (
        (r.provider=s.provider AND r.resource_namespace=s.resource_namespace AND r.external_id=s.external_id)
        OR (s.saved_title_id IS NULL AND
          (SELECT count(*) FROM media_provider_references refs WHERE refs.saved_title_id=t.id)=1)
      )
    ), documents AS (
      SELECT v.*, CASE WHEN json_valid(m.document_json)
        THEN COALESCE(json_extract(m.document_json,'$.metadata'),m.document_json)
        END document
      FROM visible v LEFT JOIN media_metadata m ON m.saved_title_id=v.id AND m.provider=v.provider
        AND m.resource_namespace=v.resource_namespace AND m.external_id=v.external_id
    )
    SELECT id,poster_url,provider,resource_namespace,external_id,
      CASE WHEN json_valid(document) THEN json_object(
        'version',json_extract(document,'$.version'),
        'provenance',json_extract(document,'$.provenance'),
        'fields',CASE WHEN json_type(document,'$.fields.posterImages') IS NULL THEN json('{}')
          ELSE json_object('posterImages',json_extract(document,'$.fields.posterImages')) END
      ) END metadata
    FROM documents;`, JSON.stringify([...new Set(ids)]));
  for (const row of rows) {
    const reference = { provider: row.provider, resourceNamespace: row.resource_namespace, externalId: row.external_id };
    try {
      const metadata = row.metadata ? parsePortableMetadata(JSON.parse(row.metadata)) : undefined;
      if (metadata && !providerReferencesEqual(metadata.provenance.reference, reference)) continue;
      result.set(row.id, { imageProvider: row.provider, posterUrl: row.poster_url, metadata });
    } catch { /* Invalid artwork evidence falls back to the placeholder. */ }
  }
  return result;
}
