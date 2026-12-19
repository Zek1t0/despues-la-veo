import { mangaDexGuideKey } from "../core/editorialChapter";
import { initDb } from "./db";
import type { ProgressDatabase } from "./personalProgressRepo";
import { runSerializedStorageMutation } from "./storageMutationQueue";

export const mangaDexChapterReference = "r.provider='mangadex' AND r.parent_namespace='manga' AND r.namespace='chapter'";
export const mangaDexChapterKind = "json_extract(u.coordinate,'$.kind')='chapter'";
const evidence = `FROM granular_unit_references r
  JOIN media_provider_references p ON p.saved_title_id=r.owner_id AND p.provider=r.provider
    AND p.resource_namespace=r.parent_namespace AND p.external_id=r.parent_id
  JOIN granular_guide_snapshots s ON s.owner_id=r.owner_id AND s.series_id='mangadex:manga:'||r.parent_id
    AND s.language='' AND s.season=0
  WHERE r.owner_id=u.owner_id AND r.entity_id=u.id AND ${mangaDexChapterReference}
    AND json_extract(s.payload,'$.kind')='mangadex-chapters'`;
const contains = (list: string) => `EXISTS(SELECT 1 FROM json_each(${list}) j WHERE j.value=u.id)`;
export const mangaDexIdentityKnown = `(EXISTS(SELECT 1 ${evidence} AND s.status='partial'
  AND ${contains("s.payload,'$.known'")} AND NOT ${contains("s.issues")}))`;
export const mangaDexScopedIdentity = "u.id IN (SELECT id FROM md_known)";
export const mangaDexScopedOrder = "u.id IN (SELECT id FROM md_ordered WHERE copies=1 AND (sort_group>0 OR (volume IS NULL AND max_volume=0)))";
export const mangaDexScopedFields = `,CASE WHEN u.id IN (SELECT id FROM md_conflicts) THEN 'conflict'
  WHEN ${mangaDexScopedIdentity} THEN 'known' ELSE 'unverified' END AS chapterIdentity,
  (${mangaDexScopedOrder}) AS chapterOrder,
  (u.id IN (SELECT j.value FROM md_snapshot s,json_each(s.payload,'$.unavailable') j WHERE s.status='partial')) AS chapterUnavailable`;

// Expand the snapshot and calculate order once per scope. Filtering and pagination still use the shared window queries.
export function mangaDexScopeSql(scope: { ownerId:string; mangaId:string }) {
  return {
    prefix: `WITH md_snapshot AS MATERIALIZED (
      SELECT status,payload,issues FROM granular_guide_snapshots WHERE owner_id=? AND series_id=?
        AND language='' AND season=0 AND json_extract(payload,'$.kind')='mangadex-chapters'
    ), md_conflicts AS MATERIALIZED (
      SELECT j.value AS id FROM md_snapshot s,json_each(s.issues) j
    ), md_known AS MATERIALIZED (
      SELECT j.value AS id FROM md_snapshot s,json_each(s.payload,'$.known') j WHERE s.status='partial'
      EXCEPT SELECT id FROM md_conflicts
    ), md_chapters AS MATERIALIZED (
      SELECT r.entity_id AS id,count(*) AS publications
      FROM media_provider_references p JOIN granular_unit_references r ON r.owner_id=p.saved_title_id
        AND r.provider=p.provider AND r.parent_namespace=p.resource_namespace AND r.parent_id=p.external_id
      WHERE p.saved_title_id=? AND p.external_id=? AND ${mangaDexChapterReference}
      GROUP BY r.entity_id
    ), md_ordered AS MATERIALIZED (
      SELECT u.id,u.sort_group,json_extract(u.coordinate,'$.volume') AS volume,
        count(*) OVER (PARTITION BY u.sort_group,u.sort_whole,u.sort_fraction) AS copies,
        max(u.sort_group) OVER () AS max_volume
      FROM md_chapters c JOIN granular_units u ON u.id=c.id
      WHERE u.sort_kind=2 AND ${mangaDexChapterKind}
    ) `,
    values: [scope.ownerId,mangaDexGuideKey(scope.mangaId),scope.ownerId,scope.mangaId],
  };
}

export function readMangaDexSummary(scope: { ownerId: string; mangaId: string }, database?: ProgressDatabase) {
  return runSerializedStorageMutation(async () => {
    const db = database ?? await initDb();
    const sql = mangaDexScopeSql(scope);
    return (await db.getFirstAsync<{ known: number; marked: number; actionableMarked: number; publications: number;
      observed: number | null; feedOffset: number | null }>(`${sql.prefix}
      SELECT count(*) AS known, count(CASE WHEN d.marked=1 THEN 1 END) AS marked,
        count(CASE WHEN d.marked=1 AND ${mangaDexScopedIdentity} THEN 1 END) AS actionableMarked,
        COALESCE(sum(c.publications),0) AS publications,
        (SELECT json_extract(payload,'$.observedGroups') FROM md_snapshot WHERE status='partial') AS observed,
        (SELECT json_extract(payload,'$.feed.offset') FROM md_snapshot WHERE status='partial') AS feedOffset
      FROM md_chapters c JOIN granular_units u ON u.id=c.id
      LEFT JOIN granular_decisions d ON d.owner_id=u.owner_id AND d.unit_id=u.id
      WHERE u.retired=0 AND ${mangaDexChapterKind}`, ...sql.values))!;
  });
}
