import type { UnitReference } from "./libraryBackupV11";
import type { ProgressPosition } from "./personalProgress";

export type EditorialEpisode = Readonly<{
  kind: "episode";
  number: number | null;
  relativeNumber: number | null;
  seasonNumber: number | null;
}>;

export function parseEditorialEpisode(value: unknown): EditorialEpisode {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw Error("Descriptor editorial inválido.");
  const row = value as Record<string, unknown>;
  if (row.kind !== "episode" || Object.keys(row).length !== 4) throw Error("Descriptor editorial inválido.");
  function number(raw: unknown, integer = false) {
    if (raw === null) return null;
    if (typeof raw !== "number" || !Number.isFinite(raw) || raw < 0 || raw > Number.MAX_SAFE_INTEGER ||
        (integer && !Number.isSafeInteger(raw))) throw Error("Numeración editorial inválida.");
    return raw === 0 ? 0 : raw;
  }
  return { kind: "episode", number: number(row.number), relativeNumber: number(row.relativeNumber),
    seasonNumber: number(row.seasonNumber, true) };
}

export function isKitsuEpisodeReference(reference: UnitReference): boolean {
  return reference.provider === "kitsu" && reference.parentNamespace === "anime" && reference.namespace === "episode" &&
    /^[1-9][0-9]*$/.test(reference.parentId) && /^[1-9][0-9]*$/.test(reference.externalId);
}

export function historicalEditorialEpisode(unit: {
  coordinate: ProgressPosition; groupId: string | null; references: readonly UnitReference[];
}): EditorialEpisode | null {
  const { coordinate, groupId, references } = unit;
  if (groupId !== null || references.length !== 1 || !isKitsuEpisodeReference(references[0]) ||
      (coordinate.mode !== "episode" && coordinate.mode !== "season-episode")) return null;
  return { kind: "episode", number: coordinate.episode, relativeNumber: null,
    seasonNumber: coordinate.mode === "season-episode" ? coordinate.season : null };
}

export const editorialOrder: [number, number, number, string] = [3, 0, 0, "000000"];
export const historicalUnitKey = (owner: string, unit: string) => "granular.historical:" + JSON.stringify([owner, unit]);
