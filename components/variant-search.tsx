"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { productsApi } from "@/lib/api";
import { unwrapList } from "@/lib/hooks/use-api";
import {
  SearchableSelect,
  type SearchableOption,
} from "@/components/ui/searchable-select";
import { FormField } from "@/components/ui/field";

export type VariantChoice = SearchableOption & {
  productId: string;
  productName: string;
  sku: string;
  title: string;
  barcode: string;
  managerBarcode: string;
};

export function variantsFromProducts(
  products: Record<string, unknown>[],
): VariantChoice[] {
  const rows: VariantChoice[] = [];
  for (const p of products) {
    const variants = Array.isArray(p.variants)
      ? (p.variants as Record<string, unknown>[])
      : [];
    for (const v of variants) {
      const id = Number(v.id);
      if (!Number.isFinite(id)) continue;
      const sku = String(v.sku ?? id);
      const title = String(v.title ?? "");
      const name = String(p.name ?? "");
      const barcode = String(v.barcode ?? "").trim();
      const managerBarcode = String(v.manager_barcode ?? "").trim();
      const codes = [barcode, managerBarcode].filter(Boolean).join(" · ");
      rows.push({
        value: String(id),
        productId: String(p.id ?? ""),
        productName: name,
        sku,
        title,
        barcode,
        managerBarcode,
        label: `${name} · ${sku}${codes ? ` · ${codes}` : ""}${title ? ` (${title})` : ""}`,
        keywords: `${name} ${sku} ${title} ${barcode} ${managerBarcode} ${String(p.slug ?? "")}`,
      });
    }
  }
  return rows;
}

export function matchVariantBarcode(
  choices: VariantChoice[],
  code: string,
): VariantChoice | null {
  const needle = code.trim();
  if (!needle) return null;
  const exact = choices.find(
    (choice) => choice.barcode === needle || choice.managerBarcode === needle,
  );
  if (exact) return exact;
  const folded = needle.toLowerCase();
  return (
    choices.find(
      (choice) =>
        choice.barcode.toLowerCase() === folded ||
        choice.managerBarcode.toLowerCase() === folded,
    ) ?? null
  );
}

export function useVariantSearch() {
  const [variantOptions, setVariantOptions] = useState<VariantChoice[]>([]);
  const [searchingVariants, setSearchingVariants] = useState(false);
  const [identifying, setIdentifying] = useState(false);
  const [selectedOption, setSelectedOption] = useState<VariantChoice | null>(
    null,
  );
  const [variantId, setVariantIdState] = useState("");
  const [matchMessage, setMatchMessage] = useState<string | null>(null);
  const [matchError, setMatchError] = useState<string | null>(null);

  const loadVariants = useCallback(async (search = "") => {
    setSearchingVariants(true);
    try {
      const res = await productsApi.list({
        search: search.trim() || undefined,
        per_page: 50,
      });
      setVariantOptions(variantsFromProducts(unwrapList(res.data)));
    } catch {
      // keep previous options on transient search errors
    } finally {
      setSearchingVariants(false);
    }
  }, []);

  useEffect(() => {
    void loadVariants("");
  }, [loadVariants]);

  const optionsWithSelected = useMemo(() => {
    if (!selectedOption) return variantOptions;
    if (variantOptions.some((o) => o.value === selectedOption.value)) {
      return variantOptions;
    }
    return [selectedOption, ...variantOptions];
  }, [variantOptions, selectedOption]);

  function selectChoice(choice: VariantChoice | null) {
    setSelectedOption(choice);
    setVariantIdState(choice?.value ?? "");
  }

  function onVariantChange(next: string) {
    const opt = optionsWithSelected.find((o) => o.value === next) ?? null;
    selectChoice(opt);
    setMatchError(null);
    setMatchMessage(null);
  }

  const identifyBarcode = useCallback(async (raw: string) => {
    const code = raw.trim();
    if (!code) return null;
    setIdentifying(true);
    setMatchError(null);
    setMatchMessage(null);
    try {
      const res = await productsApi.list({
        search: code,
        per_page: 50,
      });
      const choices = variantsFromProducts(unwrapList(res.data));
      setVariantOptions(choices);
      const match = matchVariantBarcode(choices, code);
      if (!match) {
        setMatchError(`No variant uses barcode or manager barcode ${code}.`);
        return null;
      }
      setSelectedOption(match);
      setVariantIdState(match.value);
      setMatchMessage(
        `Matched ${match.productName || "product"} · ${match.sku}${match.managerBarcode && match.managerBarcode === code ? ` · ${match.managerBarcode}` : match.barcode ? ` · ${match.barcode}` : ""}`,
      );
      return match;
    } catch {
      setMatchError("Could not look up that barcode.");
      return null;
    } finally {
      setIdentifying(false);
    }
  }, []);

  return {
    variantId,
    setVariantId: onVariantChange,
    selected: selectedOption,
    options: optionsWithSelected,
    searching: searchingVariants,
    identifying,
    loadVariants,
    identifyBarcode,
    matchMessage,
    matchError,
    clearMatch: () => {
      selectChoice(null);
      setMatchMessage(null);
      setMatchError(null);
    },
  };
}

export function VariantSearchField({
  id = "variant",
  label = "Variant",
  required,
  variantId,
  options,
  searching,
  onSearch,
  onChange,
  onBarcode,
}: {
  id?: string;
  label?: string;
  required?: boolean;
  variantId: string;
  options: SearchableOption[];
  searching?: boolean;
  onSearch: (query: string) => void;
  onChange: (value: string) => void;
  onBarcode?: (code: string) => void;
}) {
  return (
    <FormField label={label} htmlFor={id}>
      <SearchableSelect
        id={id}
        required={required}
        value={variantId}
        options={options}
        placeholder="Select variant"
        searchPlaceholder="Search product, SKU, barcode, or manager barcode…"
        emptyMessage="No variants found."
        searching={searching}
        onSearch={onSearch}
        onSearchEnter={onBarcode}
        onChange={onChange}
      />
    </FormField>
  );
}
