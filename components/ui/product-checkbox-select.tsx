"use client";

import * as React from "react";
import { ChevronDown, Search } from "lucide-react";
import { productsApi } from "@/lib/api";
import { parsePagination, unwrapList } from "@/lib/hooks/use-api";
import { cn } from "@/lib/utils";
import type { SearchableOption } from "./searchable-select";

export type ProductPickOption = SearchableOption & {
  product_id: number;
  name: string;
  slug: string;
};

type ProductCheckboxSelectProps = {
  options: ProductPickOption[];
  selectedValues: string[];
  onToggle: (value: string, checked: boolean) => void;
  onToggleVisible: (values: string[], checked: boolean) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  disabled?: boolean;
  searching?: boolean;
  onSearch?: (query: string) => void;
};

export function toProductPickOptions(
  rows: Record<string, unknown>[],
): ProductPickOption[] {
  const options: ProductPickOption[] = [];
  for (const row of rows) {
    const productId = Number(row.id);
    if (!Number.isFinite(productId)) continue;
    const name = String(row.name ?? `Product #${productId}`);
    const slug = String(row.slug ?? "");
    options.push({
      value: String(productId),
      label: slug ? `${name} · ${slug}` : name,
      keywords: `${name} ${slug}`,
      product_id: productId,
      name,
      slug,
    });
  }
  return options;
}

/** Loads every active product that matches the search, across pages. */
export async function fetchProductPickOptions(
  search: string,
): Promise<ProductPickOption[]> {
  const query = search.trim();
  const rows: Record<string, unknown>[] = [];
  let page = 1;
  let lastPage = 1;
  do {
    const res = await productsApi.list({
      search: query || undefined,
      status: "active",
      per_page: 100,
      page,
    });
    rows.push(...unwrapList(res.data));
    lastPage = parsePagination(res.meta, res.data, 100)?.last_page ?? 1;
    page += 1;
  } while (page <= lastPage && page <= 20);
  return toProductPickOptions(rows);
}

export function ProductCheckboxSelect({
  options,
  selectedValues,
  onToggle,
  onToggleVisible,
  placeholder = "Select products",
  searchPlaceholder = "Search name or slug",
  emptyMessage = "No products found.",
  disabled,
  searching,
  onSearch,
}: ProductCheckboxSelectProps) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const rootRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const selectAllRef = React.useRef<HTMLInputElement>(null);
  const [menuWidth, setMenuWidth] = React.useState<number | null>(null);

  const selected = React.useMemo(
    () => new Set(selectedValues),
    [selectedValues],
  );

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || onSearch) return options;
    return options.filter((option) => {
      const hay = `${option.label} ${option.keywords ?? ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [options, query, onSearch]);

  const visibleValues = filtered.map((option) => option.value);
  const selectedVisibleCount = visibleValues.filter((value) =>
    selected.has(value),
  ).length;
  const allChecked =
    visibleValues.length > 0 && selectedVisibleCount === visibleValues.length;
  const someChecked = selectedVisibleCount > 0 && !allChecked;

  React.useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someChecked;
    }
  }, [someChecked, allChecked, open]);

  React.useEffect(() => {
    if (!open) return;

    function syncWidth() {
      if (triggerRef.current) {
        setMenuWidth(triggerRef.current.getBoundingClientRect().width);
      }
    }
    syncWidth();
    window.addEventListener("resize", syncWidth);

    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setQuery("");
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        setQuery("");
      }
    }

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("resize", syncWidth);
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  React.useEffect(() => {
    if (open) {
      const timer = window.setTimeout(() => inputRef.current?.focus(), 10);
      return () => window.clearTimeout(timer);
    }
  }, [open]);

  const onSearchRef = React.useRef(onSearch);
  onSearchRef.current = onSearch;
  const skipNextSearchRef = React.useRef(true);

  React.useEffect(() => {
    if (skipNextSearchRef.current) {
      skipNextSearchRef.current = false;
      return;
    }
    if (!onSearchRef.current) return;
    const timer = window.setTimeout(() => {
      onSearchRef.current?.(query);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  React.useEffect(() => {
    if (!open) skipNextSearchRef.current = true;
  }, [open]);

  const triggerLabel =
    selectedValues.length === 0
      ? placeholder
      : selectedValues.length === 1
        ? "1 product selected"
        : `${selectedValues.length} products selected`;

  return (
    <div ref={rootRef} className={cn("relative w-full min-w-0")}>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          if (disabled) return;
          const next = !open;
          setOpen(next);
          if (next) {
            setQuery("");
            onSearch?.("");
          }
        }}
        className={cn(
          "flex h-11 w-full items-center justify-between gap-3 rounded-full border border-border bg-paper px-4 text-left text-sm text-ink outline-none transition-colors",
          "focus-visible:border-olive/40 focus-visible:ring-2 focus-visible:ring-olive/15",
          "disabled:cursor-not-allowed disabled:opacity-50",
          open && "border-olive/40 ring-2 ring-olive/15",
        )}
      >
        <span
          className={cn(
            "truncate",
            selectedValues.length === 0 && "text-muted-foreground",
          )}
        >
          {triggerLabel}
        </span>
        <ChevronDown
          className={cn(
            "size-4 shrink-0 text-muted-foreground transition-transform",
            open && "rotate-180",
          )}
          strokeWidth={1.5}
        />
      </button>

      {open ? (
        <div
          style={menuWidth ? { width: menuWidth } : undefined}
          className="absolute left-0 top-[calc(100%+0.35rem)] z-50 box-border overflow-hidden rounded-[8px] border border-border bg-paper shadow-[0_12px_30px_rgba(28,25,22,0.12)]"
        >
          <div className="border-b border-border p-2">
            <label className="relative block">
              <Search className="pointer-events-none absolute start-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                ref={inputRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.preventDefault();
                }}
                placeholder={searchPlaceholder}
                className="h-9 w-full rounded-[8px] border border-border bg-cream pe-3 ps-9 text-sm text-ink outline-none placeholder:text-muted-foreground focus:border-olive/40"
              />
            </label>
          </div>

          <ul role="listbox" aria-multiselectable="true" className="max-h-64 overflow-auto p-1">
            {searching ? (
              <li className="px-3 py-3 text-sm text-muted-foreground">Searching…</li>
            ) : filtered.length === 0 ? (
              <li className="px-3 py-3 text-sm text-muted-foreground">{emptyMessage}</li>
            ) : (
              <>
                <li>
                  <label className="flex cursor-pointer items-center gap-3 rounded-[8px] px-3 py-2.5 text-sm font-medium hover:bg-sand/70">
                    <input
                      ref={selectAllRef}
                      type="checkbox"
                      className="size-4 accent-ink"
                      checked={allChecked}
                      onChange={(e) => onToggleVisible(visibleValues, e.target.checked)}
                    />
                    <span>Select all</span>
                  </label>
                </li>
                {filtered.map((option) => {
                  const checked = selected.has(option.value);
                  return (
                    <li key={option.value} role="option" aria-selected={checked}>
                      <label className="flex cursor-pointer items-center gap-3 rounded-[8px] px-3 py-2.5 text-sm hover:bg-sand/70">
                        <input
                          type="checkbox"
                          className="size-4 shrink-0 accent-ink"
                          checked={checked}
                          onChange={(e) => onToggle(option.value, e.target.checked)}
                        />
                        <span className="min-w-0 flex-1 truncate">{option.label}</span>
                      </label>
                    </li>
                  );
                })}
              </>
            )}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
