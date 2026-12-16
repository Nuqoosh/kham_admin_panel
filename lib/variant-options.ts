const KNOWN_OPTION_KEYS = ["capacity", "scent", "color", "collection"] as const;

export type VariantOptionFields = {
  capacity: string;
  scent: string;
  color: string;
  collection: string;
  weightGrams: string;
  preservedOptions: Record<string, unknown>;
};

export function emptyVariantOptions(): VariantOptionFields {
  return {
    capacity: "",
    scent: "",
    color: "",
    collection: "",
    weightGrams: "",
    preservedOptions: {},
  };
}

function text(value: unknown): string {
  if (value == null) return "";
  return String(value);
}

export function readVariantOptions(
  variant: Record<string, unknown>,
): VariantOptionFields {
  const raw = variant.option_values;
  const source =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  const preservedOptions: Record<string, unknown> = {};
  const storedCapacity = text(source.capacity);
  const storedSize = text(source.size);
  const capacity = storedCapacity || storedSize;

  for (const [key, value] of Object.entries(source)) {
    if ((KNOWN_OPTION_KEYS as readonly string[]).includes(key)) continue;
    if (key === "size" && !storedCapacity && storedSize) continue;
    preservedOptions[key] = value;
  }

  let weightGrams =
    variant.weight_grams != null && variant.weight_grams !== ""
      ? String(variant.weight_grams)
      : "";
  if (!weightGrams) {
    const grams = gramsFromCapacity(capacity);
    if (grams != null) weightGrams = String(grams);
  }

  return {
    capacity,
    scent: text(source.scent),
    color: text(source.color),
    collection: text(source.collection),
    weightGrams,
    preservedOptions,
  };
}

/** Shop label used by the catalog import: capacity and scent. */
export function composedVariantTitle(capacity: string, scent: string): string {
  return [capacity.trim(), scent.trim()].filter(Boolean).join(" / ");
}

/** Matches the catalog import: only a value like "50g" becomes grams. */
export function gramsFromCapacity(capacity: string): number | null {
  const match = capacity.trim().match(/^(\d+)\s*g$/i);
  return match ? Number(match[1]) : null;
}

export function withOptionChange<T extends VariantOptionFields & { title: string }>(
  row: T,
  patch: Partial<
    Pick<T, "capacity" | "scent" | "color" | "collection" | "weightGrams">
  >,
): T {
  const next = { ...row, ...patch };

  if (patch.capacity !== undefined || patch.scent !== undefined) {
    const previousTitle = composedVariantTitle(row.capacity, row.scent);
    const nextTitle = composedVariantTitle(next.capacity, next.scent);
    if (!row.title.trim() || row.title.trim() === previousTitle) {
      next.title = nextTitle;
    }
  }

  if (patch.capacity !== undefined && patch.weightGrams === undefined) {
    const previousGrams = gramsFromCapacity(row.capacity);
    const nextGrams = gramsFromCapacity(next.capacity);
    const current = row.weightGrams.trim();
    const followsCapacity =
      current === "" ||
      (previousGrams != null && current === String(previousGrams));
    if (followsCapacity) {
      next.weightGrams = nextGrams == null ? "" : String(nextGrams);
    }
  }

  return next;
}

export function optionValuesPayload(
  row: VariantOptionFields,
): Record<string, unknown> | null {
  const values: Record<string, unknown> = { ...row.preservedOptions };
  if (row.capacity.trim()) values.capacity = row.capacity.trim();
  if (row.scent.trim()) values.scent = row.scent.trim();
  if (row.color.trim()) values.color = row.color.trim();
  if (row.collection.trim()) values.collection = row.collection.trim();
  return Object.keys(values).length ? values : null;
}

export function parseWeightGrams(value: string): number | null | "invalid" {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!/^\d+$/.test(trimmed)) return "invalid";
  return Number(trimmed);
}

export function variantOptionSummary(
  variant: Record<string, unknown>,
): string | null {
  const options = readVariantOptions(variant);
  const storedWeight =
    variant.weight_grams != null && variant.weight_grams !== ""
      ? String(variant.weight_grams)
      : "";
  const parts = [
    options.capacity && `Capacity ${options.capacity}`,
    options.scent && `Scent ${options.scent}`,
    options.color && `Color ${options.color}`,
    options.collection && `Collection ${options.collection}`,
    storedWeight && `Weight ${storedWeight} g`,
  ].filter((part): part is string => Boolean(part));

  return parts.length ? parts.join(" · ") : null;
}
