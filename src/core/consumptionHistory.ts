export type ConsumptionPeriod =
  | { kind: "all" }
  | { kind: "year"; year: number }
  | { kind: "month"; year: number; month: number };

export type ConsumptionCategory = "movie" | "tv" | "anime" | "manga" | "manhwa" | "manhua" | "other";
export type ConsumptionSource = "completion" | "manual" | { provider: string };
export type ConsumptionFilters = Readonly<{
  category?: ConsumptionCategory;
  itemId?: string;
  source?: ConsumptionSource;
  hideSensitive?: boolean;
}>;

export function consumptionPeriodRange(period: ConsumptionPeriod): readonly [string, string] | null {
  if (period.kind === "all") return null;
  const { year } = period;
  if (!Number.isInteger(year) || year < 1 || year > 9999) throw new Error("Año inválido.");
  const prefix = String(year).padStart(4, "0");
  const nextYear = year === 9999 ? "9999-12-32" : `${String(year + 1).padStart(4, "0")}-01-01`;
  if (period.kind === "year") return [`${prefix}-01-01`, nextYear];
  const { month } = period;
  if (!Number.isInteger(month) || month < 1 || month > 12) throw new Error("Mes inválido.");
  return [`${prefix}-${String(month).padStart(2, "0")}-01`,
    month === 12 ? nextYear : `${prefix}-${String(month + 1).padStart(2, "0")}-01`];
}
