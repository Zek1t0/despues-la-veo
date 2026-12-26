import { civilConsumptionDate } from "./granularTracking";
import type { TitleStatus } from "./savedTitle";

/** Undefined is unknown, null is an explicit removal. */
export type CompletionDate = string | null | undefined;
export type CompletionSnapshot = Readonly<{
  status: TitleStatus;
  updatedAt: number;
  completedOn: CompletionDate;
  revision: number | null;
}>;
export type CompletionEdit = Readonly<{
  expected: CompletionSnapshot;
  status: TitleStatus;
  completedOn?: string | null;
}>;

export function parseCompletionDate(value: unknown, now?: Date): string | null {
  if (value !== null && typeof value !== "string") throw new Error("Fecha de finalización inválida.");
  return civilConsumptionDate(value, now);
}
