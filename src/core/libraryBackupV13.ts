import { isEditorialChapter, isMangaDexChapterReference, parseEditorialChapter, supportsEditorialChapters,
  type EditorialChapter } from "./editorialChapter";
import { parseLibraryBackupV10 } from "./libraryBackupV10";
import { parseGranularIdentity, type BackupUnit } from "./libraryBackupV11";
import { createLibraryBackupV12, parseGranularBlockV12, type BackupUnitV12, type GranularBackupV12 } from "./libraryBackupV12";
import { metadataObject } from "./metadataValidation";
import type { MediaClassification } from "./mediaClassification";
import type { ProviderReference } from "./providerReference";

export type ChapterBackupUnit = Omit<BackupUnit, "coordinate" | "groupId"> & { editorial: EditorialChapter; groupId: null };
export type BackupUnitV13 = BackupUnitV12 | ChapterBackupUnit;
export type GranularBackupV13 = Omit<GranularBackupV12, "units"> & { units: BackupUnitV13[] };

export function isChapterBackupUnit(unit: BackupUnitV13): unit is ChapterBackupUnit {
  return "editorial" in unit && unit.editorial.kind === "chapter";
}

function ownsChapter(item: (MediaClassification & { providerReferences: readonly ProviderReference[] }) | undefined,
  unit: ChapterBackupUnit): boolean {
  return !!item && supportsEditorialChapters(item) && item.providerReferences.some(ref =>
    ref.provider === "mangadex" && ref.resourceNamespace === "manga" && ref.externalId === unit.references[0].parentId);
}

function parseChapter(row: Record<string, unknown>): ChapterBackupUnit {
  if ("coordinate" in row || row.groupId !== null || typeof row.retired !== "boolean") throw Error("Capítulo editorial inválido.");
  const identity = parseGranularIdentity(row);
  const { references } = identity;
  if (!references.length || !Array.isArray(row.references) || row.references.length !== references.length ||
      references.some(ref => !isMangaDexChapterReference(ref) || ref.parentId !== references[0].parentId)) {
    throw Error("Referencias de capítulo inválidas.");
  }
  const label = row.label;
  if (label !== null && (typeof label !== "string" || !label || label !== label.trim() || [...label].length > 120 ||
      /[\u0000-\u001f\u007f-\u009f\u2028\u2029\uD800-\uDFFF]/u.test(label))) throw Error("Descriptor inválido.");
  return { ...identity, groupId: null, label, retired: row.retired, editorial: parseEditorialChapter(row.editorial) };
}

function block(value: unknown) {
  if (!metadataObject(value) || !Array.isArray(value.units)) throw Error("Falta el bloque granular v13.");
  const old: unknown[] = [], chapters: ChapterBackupUnit[] = [], issues: { reference: string; reason: string }[] = [];
  const claims = new Map<string, number>();
  const chapterKeys = (row: Record<string, unknown>) => [
    ...(typeof row.id === "string" ? [row.id] : []),
    ...(Array.isArray(row.references) ? row.references.filter(metadataObject)
      .map(ref => JSON.stringify([ref.provider, ref.parentNamespace, ref.parentId, ref.namespace, ref.externalId])) : []),
  ];
  for (const row of value.units) if (metadataObject(row)) {
    for (const key of new Set(chapterKeys(row))) claims.set(key, (claims.get(key) ?? 0) + 1);
  }
  const blocked = new Set<string>();
  for (const [index, row] of value.units.entries()) {
    if (!metadataObject(row) || !isEditorialChapter(row.editorial)) { old.push(row); continue; }
    try {
      const chapter = parseChapter(row);
      if (chapterKeys(row).some(key => (claims.get(key) ?? 0) > 1)) throw Error("Identidades de capítulo contradictorias.");
      chapters.push(chapter);
    } catch (error) {
      if (typeof row.id === "string") blocked.add(row.id);
      issues.push({ reference: `units ${index + 1}`, reason: error instanceof Error ? error.message : "Capítulo inválido." });
    }
  }
  const previous = parseGranularBlockV12({ ...value, units: old });
  const units: BackupUnitV13[] = [...previous.granular.units.filter(unit => !blocked.has(unit.id)), ...chapters]
    .sort((left, right) => left.id.localeCompare(right.id));
  return { granular: { ...previous.granular, units }, granularIssues: [...previous.granularIssues, ...issues] };
}

export function parseLibraryBackupV13(text: string) {
  try {
    const root: unknown = JSON.parse(text);
    if (!metadataObject(root) || root.version !== 13) throw Error("Se esperaba backup v13.");
    const granular = block(root.granular);
    const previous = parseLibraryBackupV10(JSON.stringify({ ...root, version: 10 }));
    if (!previous.ok) return previous;
    const owners = new Map(previous.payload.items.map(item => [item.id.value, item]));
    granular.granular.units = granular.granular.units.filter(unit => {
      if (!isChapterBackupUnit(unit) || ownsChapter(owners.get(unit.itemId), unit)) return true;
      granular.granularIssues.push({ reference: unit.id, reason: "Capítulo sin vínculo de obra válido en el respaldo." });
      return false;
    });
    return { ok: true as const, payload: { ...previous.payload, version: 13 as const, ...granular } };
  } catch (error) {
    return { ok: false as const, error: { field: "root" as const, message: error instanceof Error ? error.message : "Backup v13 inválido." } };
  }
}

export type ParsedLibraryBackupV13 = Extract<ReturnType<typeof parseLibraryBackupV13>, { ok: true }>["payload"];

export function createLibraryBackupV13(
  items: Parameters<typeof createLibraryBackupV12>[0], pins: Parameters<typeof createLibraryBackupV12>[1],
  appearance: Parameters<typeof createLibraryBackupV12>[2], exportedAt: string | undefined,
  extras: Omit<Parameters<typeof createLibraryBackupV12>[4], "granular"> & { granular: GranularBackupV13 },
) {
  const { granular, granularIssues } = block(extras.granular);
  const chapters = granular.units.filter(isChapterBackupUnit);
  const owners = new Map(items.map(item => [item.id, item]));
  const ids = new Map(chapters.map(unit => [unit.id, unit.itemId]));
  if (granularIssues.length || chapters.some(unit => !ownsChapter(owners.get(unit.itemId), unit))) {
    throw Error("El snapshot de capítulos contiene datos inválidos o dependencias ausentes.");
  }
  const decisions = granular.decisions.filter(decision => ids.has(decision.unitId));
  if (decisions.some(decision => ids.get(decision.unitId) !== decision.itemId) ||
      new Set(decisions.map(decision => decision.unitId)).size !== decisions.length) {
    throw Error("Decisiones de capítulo inválidas.");
  }
  const previous = createLibraryBackupV12(items, pins, appearance, exportedAt, { ...extras, granular: {
    ...granular, units: granular.units.filter((unit): unit is BackupUnitV12 => !isChapterBackupUnit(unit)),
    decisions: granular.decisions.filter(decision => !ids.has(decision.unitId)),
  } });
  return { ...previous, version: 13 as const, granular };
}
