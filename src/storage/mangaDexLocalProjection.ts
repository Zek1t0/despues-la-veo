import { mangaDexGuideKey } from "../core/editorialChapter";
import { initDb } from "./db";
import type { ProgressDatabase } from "./personalProgressRepo";
import { runSerializedStorageMutation } from "./storageMutationQueue";

export const mangaDexChapterReference = "r.provider='mangadex' AND r.parent_namespace='manga' AND r.namespace='chapter'";
export const mangaDexChapterKind = "json_extract(u.coordinate,'$.kind')='chapter'";
const unitReferences = `FROM granular_unit_references r WHERE r.owner_id=u.owner_id AND r.entity_id=u.id AND ${mangaDexChapterReference}`;
const evidence = `FROM granular_unit_references r
  JOIN media_provider_references p ON p.saved_title_id=r.owner_id AND p.provider=r.provider
    AND p.resource_namespace=r.parent_namespace AND p.external_id=r.parent_id
  JOIN granular_guide_snapshots s ON s.owner_id=r.owner_id AND s.series_id='mangadex:manga:'||r.parent_id
    AND s.language='' AND s.season=0
  WHERE r.owner_id=u.owner_id AND r.entity_id=u.id AND ${mangaDexChapterReference}
    AND json_extract(s.payload,'$.kind')='mangadex-chapters'`;
const contains = (list: string) => `EXISTS(SELECT 1 FROM json_each(${list}) j WHERE j.value=u.id)`;
export const mangaDexIdentityConflict = `EXISTS(SELECT 1 ${evidence} AND ${contains("s.issues")})`;
export const mangaDexIdentityKnown = `(EXISTS(SELECT 1 ${evidence} AND s.status='partial'
  AND ${contains("s.payload,'$.known'")} AND NOT ${contains("s.issues")}))`;
export const mangaDexUnavailable = `EXISTS(SELECT 1 ${evidence} AND s.status='partial' AND ${contains("s.payload,'$.unavailable'")})`;
export const mangaDexOrderKnown = `(u.sort_kind=2
  AND (json_extract(u.coordinate,'$.volume') IS NULL OR u.sort_group>0)
  AND NOT EXISTS (
    SELECT 1 FROM granular_units other JOIN granular_unit_references sibling
      ON sibling.owner_id=other.owner_id AND sibling.entity_id=other.id
    WHERE other.owner_id=u.owner_id AND other.id<>u.id
      AND sibling.provider='mangadex' AND sibling.parent_namespace='manga' AND sibling.namespace='chapter'
      AND sibling.parent_id IN (SELECT r.parent_id ${unitReferences})
      AND json_extract(other.coordinate,'$.kind')='chapter'
      AND other.sort_kind=2
      AND ((u.sort_group=0 AND other.sort_group>0) OR
        (other.sort_kind,other.sort_group,other.sort_whole,other.sort_fraction)=
          (u.sort_kind,u.sort_group,u.sort_whole,u.sort_fraction))
  ))`;

export function readMangaDexSummary(scope: { ownerId: string; mangaId: string }, database?: ProgressDatabase) {
  return runSerializedStorageMutation(async () => {
    const db = database ?? await initDb();
    return (await db.getFirstAsync<{ known: number; marked: number; actionableMarked: number; publications: number; observed: number | null }>(`
      SELECT count(*) AS known, count(CASE WHEN d.marked=1 THEN 1 END) AS marked,
        count(CASE WHEN d.marked=1 AND ${mangaDexIdentityKnown} THEN 1 END) AS actionableMarked,
        COALESCE(sum((SELECT count(*) ${unitReferences} AND r.parent_id=?)),0) AS publications,
        (SELECT json_extract(payload,'$.observedGroups') FROM granular_guide_snapshots
          WHERE owner_id=? AND series_id=? AND language='' AND season=0 AND status='partial') AS observed
      FROM granular_units u LEFT JOIN granular_decisions d ON d.owner_id=u.owner_id AND d.unit_id=u.id
      WHERE u.owner_id=? AND u.retired=0 AND ${mangaDexChapterKind}
        AND EXISTS(SELECT 1 ${unitReferences} AND r.parent_id=?)`,
    scope.mangaId, scope.ownerId, mangaDexGuideKey(scope.mangaId), scope.ownerId, scope.mangaId))!;
  });
}
