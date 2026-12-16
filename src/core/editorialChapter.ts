import { granularOrder } from "./granularTracking";
import type { UnitReference } from "./libraryBackupV11";
import { metadataObject } from "./metadataValidation";
import type { MediaClassification } from "./mediaClassification";
import { canonicalChapter } from "./personalProgress";

export type EditorialChapter = Readonly<{ kind: "chapter"; number: string | null; volume: string | null }>;
export const isEditorialChapter = (value: unknown): boolean => metadataObject(value) && value.kind === "chapter";
export function supportsEditorialChapters({ medium, contentFamily }: MediaClassification): boolean {
  return medium === "comic" && (contentFamily === "manga" || contentFamily === "manhwa" || contentFamily === "manhua");
}

export function parseEditorialChapter(value: unknown): EditorialChapter {
  if (!metadataObject(value) || value.kind !== "chapter" || Object.keys(value).length !== 3) {
    throw Error("Descriptor editorial de capítulo inválido.");
  }
  function text(field: unknown) {
    if (field === null) return null;
    if (typeof field !== "string" || !field || field.trim() !== field || field.length > 120 ||
        /[\u0000-\u001f\u007f-\u009f\u2028\u2029\uD800-\uDFFF]/u.test(field)) throw Error("Numeración editorial inválida.");
    return field;
  }
  return { kind: "chapter", number: text(value.number), volume: text(value.volume) };
}

export function chapterEditorialOrder(value: EditorialChapter): [number, number, number, string] {
  if (!value.number || !/^\d{1,6}(?:\.\d{1,6})?$/.test(value.number)) return [3, 0, 0, "000000"];
  const [, , number, decimal] = granularOrder({ mode: "chapter", chapter: canonicalChapter(value.number) });
  const volume = value.volume && /^\d{1,4}$/.test(value.volume) ? Number(value.volume) : 0;
  return [2, volume, number, decimal];
}

export function isMangaDexChapterReference(reference: UnitReference): boolean {
  const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
  return reference.provider === "mangadex" && reference.parentNamespace === "manga" && reference.namespace === "chapter" &&
    uuid.test(reference.parentId) && uuid.test(reference.externalId);
}

export const mangaDexGuideKey = (mangaId: string) => `mangadex:manga:${mangaId}`;
