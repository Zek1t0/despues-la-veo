import { historicalEditorialEpisode, isKitsuEpisodeReference, parseEditorialEpisode, type EditorialEpisode } from "./editorialEpisode";
import { createLibraryBackupV10, parseLibraryBackupV10 } from "./libraryBackupV10";
import { parseGranularIdentity, parseHistoricalGranularBlock, type BackupUnit, type GranularBackup } from "./libraryBackupV11";
import { metadataObject } from "./metadataValidation";

export type EditorialBackupUnit = Omit<BackupUnit, "coordinate" | "groupId"> & { editorial: EditorialEpisode; groupId: null };
export type BackupUnitV12 = BackupUnit | EditorialBackupUnit;
export type GranularBackupV12 = Omit<GranularBackup, "units"> & { units: BackupUnitV12[] };

export function convertHistoricalEpisode(unit: BackupUnit): BackupUnitV12 {
  const editorial = historicalEditorialEpisode(unit);
  if (!editorial) return unit;
  const { coordinate: _, ...fields } = unit;
  return { ...fields, groupId: null, editorial };
}

export function parseGranularBlockV12(value: unknown) {
  if (!metadataObject(value) || !Array.isArray(value.units)) throw Error("Falta el bloque granular v12.");
  const historical = parseHistoricalGranularBlock({ ...value, units: [] });
  const units: BackupUnitV12[] = [];
  for (const [index, row] of value.units.entries()) {
    try {
      if (!metadataObject(row)) throw Error("Unidad granular inválida.");
      if (!("editorial" in row)) {
        const parsed = parseHistoricalGranularBlock({ enabled: [], groups: [], decisions: [], units: [row] });
        if (parsed.granularIssues.length) throw Error(parsed.granularIssues[0].reason);
        units.push(parsed.granular.units[0]);
        continue;
      }
      if ("coordinate" in row || row.groupId !== null || typeof row.retired !== "boolean" ||
          !Array.isArray(row.references) || row.references.length !== 1) throw Error("Unidad editorial inválida.");
      const identity = parseGranularIdentity(row);
      if (!isKitsuEpisodeReference(identity.references[0])) throw Error("Referencia editorial Kitsu inválida.");
      const label = row.label;
      if (label !== null && (typeof label !== "string" || !label || label !== label.trim() || [...label].length > 120 ||
          /[\u0000-\u001f\u007f-\u009f\u2028\u2029\uD800-\uDFFF]/u.test(label))) throw Error("Descriptor inválido.");
      units.push({ ...identity, groupId: null, label, retired: row.retired, editorial: parseEditorialEpisode(row.editorial) });
    } catch (error) {
      historical.granularIssues.push({ reference: `units ${index + 1}`, reason: error instanceof Error ? error.message : "Unidad inválida." });
    }
  }
  return { granular: { ...historical.granular, units }, granularIssues: historical.granularIssues };
}

export function parseLibraryBackupV12(text: string) {
  try {
    const root: unknown = JSON.parse(text);
    if (!metadataObject(root) || root.version !== 12) throw Error("Se esperaba backup v12.");
    const granular = parseGranularBlockV12(root.granular);
    const historical = parseLibraryBackupV10(JSON.stringify({ ...root, version: 10 }));
    if (!historical.ok) return historical;
    return { ok: true as const, payload: { ...historical.payload, version: 12 as const, ...granular } };
  } catch (error) {
    return { ok: false as const, error: { field: "root" as const, message: error instanceof Error ? error.message : "Backup v12 inválido." } };
  }
}
export type ParsedLibraryBackupV12 = Extract<ReturnType<typeof parseLibraryBackupV12>, { ok: true }>["payload"];

export function createLibraryBackupV12(
  items: Parameters<typeof createLibraryBackupV10>[0], pins: Parameters<typeof createLibraryBackupV10>[1],
  appearance: Parameters<typeof createLibraryBackupV10>[2], exportedAt: string | undefined,
  extras: Parameters<typeof createLibraryBackupV10>[4] & { granular: GranularBackupV12 },
) {
  const { granular, granularIssues } = parseGranularBlockV12(extras.granular);
  const owners = new Set(items.map(item => item.id));
  const ownerReferences = new Map(items.map(item => [item.id, item.providerReferences]));
  const groups = new Map(granular.groups.map(group => [group.id, group.itemId]));
  const units = new Map(granular.units.map(unit => [unit.id, unit.itemId]));
  if (granularIssues.length || groups.size !== granular.groups.length || units.size !== granular.units.length ||
      granular.enabled.some(id => !owners.has(id)) || granular.groups.some(group => !owners.has(group.itemId)) ||
      granular.units.some(unit => !owners.has(unit.itemId) || (unit.groupId !== null && groups.get(unit.groupId) !== unit.itemId)) ||
      granular.units.some(unit => "editorial" in unit && !ownerReferences.get(unit.itemId)?.some(reference =>
        reference.provider === "kitsu" && reference.resourceNamespace === "anime" && reference.externalId === unit.references[0].parentId)) ||
      granular.decisions.some(decision => units.get(decision.unitId) !== decision.itemId) ||
      new Set(granular.decisions.map(decision => decision.unitId)).size !== granular.decisions.length) {
    throw Error("El snapshot granular contiene datos inválidos o dependencias ausentes.");
  }
  return { ...createLibraryBackupV10(items, pins, appearance, exportedAt, extras), version: 12 as const, granular };
}
