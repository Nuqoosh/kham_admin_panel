"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  catalogApi,
  ingredientsApi,
  productsApi,
  type ProductMultipartInput,
  type ProductStatus,
  type ProductVariantInput,
} from "@/lib/api";
import {
  emptyToNull,
  flattenCategories,
  getFieldErrors,
  getFormErrorMessage,
  parseOptionalNumber,
  slugify,
} from "@/lib/form";
import { unwrapList, useApi } from "@/lib/hooks/use-api";
import { BackLink, PageHeader } from "@/components/page-header";
import { FormAlert, FieldHint } from "@/components/form-alert";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { SelectNative } from "@/components/ui/select-native";
import { SearchableMultiSelect } from "@/components/ui/searchable-multi-select";
import { Code128Barcode } from "@/components/barcode/code128-barcode";
import { printBarcodeLabels } from "@/lib/barcode/print-labels";
import {
  composedVariantTitle,
  emptyVariantOptions,
  optionValuesPayload,
  parseWeightGrams,
  readVariantOptions,
  withOptionChange,
} from "@/lib/variant-options";

type PriceRow = {
  market_id: string;
  currency_id: string;
  price: string;
  compare_at_price: string;
  is_active: boolean;
};

type StockRow = {
  warehouse_id: string;
  quantity: string;
  reorder_level: string;
};

type VariantRow = {
  id?: number;
  sku: string;
  title: string;
  barcode: string;
  manager_barcode: string;
  cost_price: string;
  capacity: string;
  scent: string;
  color: string;
  collection: string;
  weightGrams: string;
  preservedOptions: Record<string, unknown>;
  prices: PriceRow[];
  stocks: StockRow[];
};

type ImageDraft = {
  file: File;
  alt: string;
  preview: string;
};

const emptyPrice = (): PriceRow => ({
  market_id: "",
  currency_id: "",
  price: "",
  compare_at_price: "",
  is_active: true,
});

const emptyStock = (): StockRow => ({
  warehouse_id: "",
  quantity: "0",
  reorder_level: "10",
});

const emptyVariant = (): VariantRow => ({
  sku: "",
  title: "",
  barcode: "",
  manager_barcode: "",
  cost_price: "",
  ...emptyVariantOptions(),
  prices: [],
  stocks: [],
});

function mapVariant(v: Record<string, unknown>): VariantRow {
  const prices = Array.isArray(v.prices)
    ? (v.prices as Record<string, unknown>[])
    : [];
  const stocks = Array.isArray(v.stocks)
    ? (v.stocks as Record<string, unknown>[])
    : [];

  return {
    id: v.id != null ? Number(v.id) : undefined,
    sku: String(v.sku ?? ""),
    title: String(v.title ?? ""),
    barcode: String(v.barcode ?? ""),
    manager_barcode: String(v.manager_barcode ?? ""),
    cost_price: v.cost_price != null ? String(v.cost_price) : "",
    ...readVariantOptions(v),
    prices: prices.map((p) => ({
      market_id: p.market_id != null ? String(p.market_id) : "",
      currency_id: p.currency_id != null ? String(p.currency_id) : "",
      price: p.price != null ? String(p.price) : "",
      compare_at_price:
        p.compare_at_price != null ? String(p.compare_at_price) : "",
      is_active: p.is_active !== false,
    })),
    stocks: stocks.map((s) => ({
      warehouse_id: s.warehouse_id != null ? String(s.warehouse_id) : "",
      quantity: s.on_hand != null ? String(s.on_hand) : String(s.quantity ?? "0"),
      reorder_level:
        s.reorder_level != null ? String(s.reorder_level) : "10",
    })),
  };
}

export function ProductForm({
  mode,
  productId,
  initial,
}: {
  mode: "create" | "edit";
  productId?: string;
  initial?: Record<string, unknown> | null;
}) {
  const router = useRouter();
  const brands = useApi(() => catalogApi.brands({ per_page: 100 }), []);
  const categories = useApi(() => catalogApi.categories({ tree: true }), []);
  const markets = useApi(() => catalogApi.markets(), []);
  const currencies = useApi(() => catalogApi.currencies(), []);
  const warehouses = useApi(() => catalogApi.warehouses(), []);
  const ingredientsCatalog = useApi(
    () => ingredientsApi.list({ per_page: 100 }),
    [],
  );

  const brandItems = unwrapList(brands.data);
  const categoryItems = useMemo(
    () => flattenCategories(unwrapList(categories.data)),
    [categories.data],
  );
  const marketItems = unwrapList(markets.data);
  const currencyItems = unwrapList(currencies.data);
  const warehouseItems = unwrapList(warehouses.data);
  const ingredientItems = unwrapList(ingredientsCatalog.data);

  const [name, setName] = useState("");
  const [nameAr, setNameAr] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [status, setStatus] = useState<ProductStatus>("draft");
  const [brandId, setBrandId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [shortDescription, setShortDescription] = useState("");
  const [shortDescriptionAr, setShortDescriptionAr] = useState("");
  const [description, setDescription] = useState("");
  const [descriptionAr, setDescriptionAr] = useState("");
  const [linkedIngredientIds, setLinkedIngredientIds] = useState<number[]>([]);
  const [extraIngredientOptions, setExtraIngredientOptions] = useState<
    Array<{ value: string; label: string; keywords: string }>
  >([]);
  const [creatingIngredient, setCreatingIngredient] = useState(false);

  const ingredientOptions = useMemo(() => {
    const fromApi = ingredientItems
      .map((item) => {
        const id = Number(item.id);
        if (!Number.isFinite(id)) return null;
        const name = String(item.name ?? item.slug ?? `#${id}`);
        const inactive = item.is_active === false;
        return {
          value: String(id),
          label: inactive ? `${name} (inactive)` : name,
          keywords: String(item.slug ?? ""),
        };
      })
      .filter((o): o is { value: string; label: string; keywords: string } =>
        Boolean(o),
      );
    const seen = new Set(fromApi.map((o) => o.value));
    const extras = extraIngredientOptions.filter((o) => !seen.has(o.value));
    return [...fromApi, ...extras];
  }, [ingredientItems, extraIngredientOptions]);
  const [usage, setUsage] = useState("");
  const [usageAr, setUsageAr] = useState("");
  const [seoTitle, setSeoTitle] = useState("");
  const [seoTitleAr, setSeoTitleAr] = useState("");
  const [seoDescription, setSeoDescription] = useState("");
  const [seoDescriptionAr, setSeoDescriptionAr] = useState("");
  const [trackInventory, setTrackInventory] = useState(true);
  const [variants, setVariants] = useState<VariantRow[]>([emptyVariant()]);
  const [imageDrafts, setImageDrafts] = useState<ImageDraft[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!initial) return;
    setName(String(initial.name ?? ""));
    setNameAr(String(initial.name_ar ?? ""));
    setSlug(String(initial.slug ?? ""));
    setSlugTouched(true);
    setStatus((initial.status as ProductStatus) || "draft");
    setBrandId(initial.brand_id != null ? String(initial.brand_id) : "");
    setCategoryId(
      initial.category_id != null ? String(initial.category_id) : "",
    );
    setShortDescription(String(initial.short_description ?? ""));
    setShortDescriptionAr(String(initial.short_description_ar ?? ""));
    setDescription(String(initial.description ?? ""));
    setDescriptionAr(String(initial.description_ar ?? ""));
    const linked = Array.isArray(initial.linked_ingredients)
      ? (initial.linked_ingredients as Record<string, unknown>[])
      : [];
    setLinkedIngredientIds(
      linked
        .map((row) => Number(row.id))
        .filter((id) => Number.isFinite(id) && id > 0),
    );
    setUsage(String(initial.usage_instructions ?? ""));
    setUsageAr(String(initial.usage_instructions_ar ?? ""));
    setSeoTitle(String(initial.seo_title ?? ""));
    setSeoTitleAr(String(initial.seo_title_ar ?? ""));
    setSeoDescription(String(initial.seo_description ?? ""));
    setSeoDescriptionAr(String(initial.seo_description_ar ?? ""));
    setTrackInventory(Boolean(initial.track_inventory ?? true));

    const existing = Array.isArray(initial.variants)
      ? (initial.variants as Record<string, unknown>[])
      : [];
    if (existing.length) {
      setVariants(existing.map(mapVariant));
    } else if (mode === "create") {
      setVariants([emptyVariant()]);
    }
  }, [initial, mode]);

  useEffect(() => {
    return () => {
      for (const draft of imageDrafts) URL.revokeObjectURL(draft.preview);
    };
  }, [imageDrafts]);

  function onMarketPick(
    variantIndex: number,
    priceIndex: number,
    marketId: string,
  ) {
    const market = marketItems.find((m) => String(m.id) === marketId);
    const currency =
      market?.currency && typeof market.currency === "object"
        ? (market.currency as Record<string, unknown>)
        : null;
    const currencyId =
      currency?.id != null
        ? String(currency.id)
        : market?.currency_id != null
          ? String(market.currency_id)
          : "";

    setVariants((rows) =>
      rows.map((row, i) => {
        if (i !== variantIndex) return row;
        return {
          ...row,
          prices: row.prices.map((p, pi) =>
            pi === priceIndex
              ? {
                  ...p,
                  market_id: marketId,
                  currency_id: currencyId || p.currency_id,
                }
              : p,
          ),
        };
      }),
    );
  }

  function updateVariant(index: number, patch: Partial<VariantRow>) {
    setVariants((rows) =>
      rows.map((row, i) => {
        if (i !== index) return row;
        if (
          patch.capacity !== undefined ||
          patch.scent !== undefined ||
          patch.color !== undefined ||
          patch.collection !== undefined ||
          patch.weightGrams !== undefined
        ) {
          return withOptionChange(row, patch);
        }
        return { ...row, ...patch };
      }),
    );
  }

  function onPickImages(files: FileList | null) {
    if (!files?.length) return;
    const next = Array.from(files).slice(0, 10).map((file) => ({
      file,
      alt: "",
      preview: URL.createObjectURL(file),
    }));
    setImageDrafts((prev) => [...prev, ...next].slice(0, 10));
  }

  function removeDraft(index: number) {
    setImageDrafts((prev) => {
      const copy = [...prev];
      const [removed] = copy.splice(index, 1);
      if (removed) URL.revokeObjectURL(removed.preview);
      return copy;
    });
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setFieldErrors({});

    const weightErrors: Record<string, string> = {};
    const cleanedVariants: ProductVariantInput[] = variants
      .map((v, index) => {
        const weight = parseWeightGrams(v.weightGrams);
        if (weight === "invalid") {
          weightErrors[`variants.${index}.weight_grams`] =
            "Enter a whole number of grams, or leave it empty.";
        }
        const managerBarcode = v.manager_barcode.trim();
        if (managerBarcode && !/^[0-9]{12}$/.test(managerBarcode)) {
          weightErrors[`variants.${index}.manager_barcode`] =
            "Enter the 12-digit manager barcode, or leave it empty.";
        }

        const prices = v.prices
          .filter((p) => p.market_id && p.currency_id && p.price !== "")
          .map((p) => ({
            market_id: Number(p.market_id),
            currency_id: Number(p.currency_id),
            price: Number(p.price),
            compare_at_price: emptyToNull(p.compare_at_price)
              ? Number(p.compare_at_price)
              : null,
            is_active: p.is_active,
          }));

        const stocks = v.stocks
          .filter((s) => s.warehouse_id && s.quantity !== "")
          .map((s) => ({
            warehouse_id: Number(s.warehouse_id),
            quantity: Number(s.quantity),
            reorder_level: parseOptionalNumber(s.reorder_level),
          }));

        return {
          ...(v.id ? { id: v.id } : {}),
          sku: v.sku.trim(),
          title: emptyToNull(v.title),
          barcode: emptyToNull(v.barcode),
          ...(v.id && !v.manager_barcode.trim()
            ? {}
            : { manager_barcode: emptyToNull(v.manager_barcode) }),
          option_values: optionValuesPayload(v),
          weight_grams: weight === "invalid" ? null : weight,
          cost_price: parseOptionalNumber(v.cost_price),
          ...(prices.length ? { prices } : {}),
          ...(stocks.length ? { stocks } : {}),
        };
      })
      .filter((v) => v.sku || v.id);

    if (Object.keys(weightErrors).length > 0) {
      setFieldErrors(weightErrors);
      setError("Check the variant fields.");
      setSaving(false);
      return;
    }

    const payload: ProductMultipartInput = {
      name: name.trim(),
      name_ar: emptyToNull(nameAr),
      slug: slug.trim() || slugify(name),
      status,
      brand_id: brandId ? Number(brandId) : null,
      category_id: categoryId ? Number(categoryId) : null,
      short_description: emptyToNull(shortDescription),
      short_description_ar: emptyToNull(shortDescriptionAr),
      description: emptyToNull(description),
      description_ar: emptyToNull(descriptionAr),
      ingredient_ids: linkedIngredientIds,
      usage_instructions: emptyToNull(usage),
      usage_instructions_ar: emptyToNull(usageAr),
      seo_title: emptyToNull(seoTitle),
      seo_title_ar: emptyToNull(seoTitleAr),
      seo_description: emptyToNull(seoDescription),
      seo_description_ar: emptyToNull(seoDescriptionAr),
      track_inventory: trackInventory,
      variants: cleanedVariants,
      images: imageDrafts.map((d) => d.file),
      image_alt_texts: imageDrafts.map((d) => emptyToNull(d.alt)),
    };

    try {
      if (mode === "create") {
        const res = await productsApi.create(payload);
        const id = (res.data as { id?: number })?.id;
        router.push(id ? `/products/${id}` : "/products");
      } else if (productId) {
        await productsApi.update(productId, payload);
        router.push(`/products/${productId}`);
      }
    } catch (err) {
      setError(getFormErrorMessage(err));
      setFieldErrors(getFieldErrors(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="mx-auto max-w-4xl space-y-5">
      <div className="flex items-center gap-3">
        <BackLink href={productId ? `/products/${productId}` : "/products"} />
      </div>
      <PageHeader
        eyebrow="Catalog"
        title={mode === "create" ? "New product" : "Edit product"}
        description="Multipart create/update with images, market prices, and opening stock."
      />

      <FormAlert error={error} fieldErrors={fieldErrors} />

      <div className="space-y-4 rounded-xl bg-paper p-6 ring-1 ring-border">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Name" htmlFor="name">
            <Input
              id="name"
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!slugTouched) setSlug(slugify(e.target.value));
              }}
            />
            <FieldHint error={fieldErrors.name} />
          </FormField>
          <FormField label="Name (AR)" htmlFor="name-ar">
            <Input
              id="name-ar"
              dir="rtl"
              value={nameAr}
              onChange={(e) => setNameAr(e.target.value)}
            />
            <FieldHint error={fieldErrors.name_ar} />
          </FormField>
        </div>

        <FormField label="Slug" htmlFor="slug">
          <Input
            id="slug"
            required
            value={slug}
            onChange={(e) => {
              setSlugTouched(true);
              setSlug(e.target.value);
            }}
          />
          <FieldHint error={fieldErrors.slug} />
        </FormField>

        <div className="grid gap-4 sm:grid-cols-3">
          <FormField label="Status" htmlFor="status">
            <SelectNative
              id="status"
              value={status}
              onChange={(e) => setStatus(e.target.value as ProductStatus)}
            >
              <option value="draft">draft</option>
              <option value="active">active</option>
              <option value="archived">archived</option>
            </SelectNative>
          </FormField>

          <FormField label="Brand" htmlFor="brand">
            <SelectNative
              id="brand"
              value={brandId}
              onChange={(e) => setBrandId(e.target.value)}
            >
              <option value="">None</option>
              {brandItems.map((b) => (
                <option key={String(b.id)} value={String(b.id)}>
                  {String(b.name)}
                </option>
              ))}
            </SelectNative>
          </FormField>

          <FormField label="Category" htmlFor="category">
            <SelectNative
              id="category"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <option value="">None</option>
              {categoryItems.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </SelectNative>
          </FormField>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Short description" htmlFor="short">
            <Textarea
              id="short"
              rows={2}
              value={shortDescription}
              onChange={(e) => setShortDescription(e.target.value)}
            />
          </FormField>
          <FormField label="Short description (AR)" htmlFor="short-ar">
            <Textarea
              id="short-ar"
              dir="rtl"
              rows={2}
              value={shortDescriptionAr}
              onChange={(e) => setShortDescriptionAr(e.target.value)}
            />
          </FormField>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Description" htmlFor="description">
            <Textarea
              id="description"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </FormField>
          <FormField label="Description (AR)" htmlFor="description-ar">
            <Textarea
              id="description-ar"
              dir="rtl"
              rows={4}
              value={descriptionAr}
              onChange={(e) => setDescriptionAr(e.target.value)}
            />
          </FormField>
        </div>

        <FormField label="Ingredients" htmlFor="linked-ingredients">
          <SearchableMultiSelect
            id="linked-ingredients"
            values={linkedIngredientIds.map(String)}
            onChange={(next) =>
              setLinkedIngredientIds(
                next
                  .map((v) => Number(v))
                  .filter((id) => Number.isFinite(id) && id > 0),
              )
            }
            options={ingredientOptions}
            placeholder={
              ingredientsCatalog.loading
                ? "Loading ingredients…"
                : "Search and select ingredients…"
            }
            searchPlaceholder="Search ingredients…"
            emptyMessage="No matching ingredients."
            disabled={ingredientsCatalog.loading}
            allowCreate
            creating={creatingIngredient}
            onCreate={async (name) => {
              setCreatingIngredient(true);
              setError(null);
              try {
                const res = await ingredientsApi.create({
                  name,
                  slug: slugify(name),
                  is_active: true,
                });
                const created = res.data as {
                  id?: number;
                  name?: string;
                  slug?: string;
                };
                const newId = Number(created?.id);
                if (Number.isFinite(newId) && newId > 0) {
                  const label = String(created.name ?? name);
                  setExtraIngredientOptions((prev) => [
                    ...prev.filter((o) => o.value !== String(newId)),
                    {
                      value: String(newId),
                      label,
                      keywords: String(created.slug ?? slugify(name)),
                    },
                  ]);
                  setLinkedIngredientIds((prev) =>
                    prev.includes(newId) ? prev : [...prev, newId],
                  );
                }
                ingredientsCatalog.reload();
              } catch (err) {
                setError(getFormErrorMessage(err));
                setFieldErrors(getFieldErrors(err));
              } finally {
                setCreatingIngredient(false);
              }
            }}
          />
          <FieldHint>
            Multi-select from the ingredients catalog. Type to search, or add a
            new ingredient when it doesn’t exist.
          </FieldHint>
        </FormField>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Usage instructions" htmlFor="usage">
            <Textarea
              id="usage"
              rows={3}
              value={usage}
              onChange={(e) => setUsage(e.target.value)}
            />
          </FormField>
          <FormField label="Usage instructions (AR)" htmlFor="usage-ar">
            <Textarea
              id="usage-ar"
              dir="rtl"
              rows={3}
              value={usageAr}
              onChange={(e) => setUsageAr(e.target.value)}
            />
          </FormField>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="SEO title" htmlFor="seo-title">
            <Input
              id="seo-title"
              value={seoTitle}
              onChange={(e) => setSeoTitle(e.target.value)}
            />
          </FormField>
          <FormField label="SEO title (AR)" htmlFor="seo-title-ar">
            <Input
              id="seo-title-ar"
              dir="rtl"
              value={seoTitleAr}
              onChange={(e) => setSeoTitleAr(e.target.value)}
            />
          </FormField>
          <FormField label="SEO description" htmlFor="seo-description">
            <Textarea
              id="seo-description"
              rows={2}
              value={seoDescription}
              onChange={(e) => setSeoDescription(e.target.value)}
            />
          </FormField>
          <FormField label="SEO description (AR)" htmlFor="seo-description-ar">
            <Textarea
              id="seo-description-ar"
              dir="rtl"
              rows={2}
              value={seoDescriptionAr}
              onChange={(e) => setSeoDescriptionAr(e.target.value)}
            />
          </FormField>
        </div>

        <label className="flex items-center gap-3 text-sm text-ink">
          <input
            type="checkbox"
            checked={trackInventory}
            onChange={(e) => setTrackInventory(e.target.checked)}
            className="size-4 accent-olive"
          />
          Track inventory
        </label>
      </div>

      <div className="space-y-4 rounded-xl bg-paper p-6 ring-1 ring-border">
        <div>
          <h2 className="font-display text-2xl">Images</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Optional jpg/png/webp uploads (max 10, 8&nbsp;MB each). Existing
            media can be managed on the product page.
          </p>
        </div>
        <Input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          onChange={(e) => {
            onPickImages(e.target.files);
            e.target.value = "";
          }}
        />
        {imageDrafts.length ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {imageDrafts.map((draft, index) => (
              <div
                key={draft.preview}
                className="flex gap-3 rounded-xl border border-border p-3"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={draft.preview}
                  alt=""
                  className="size-16 rounded-lg object-cover"
                />
                <div className="min-w-0 flex-1 space-y-2">
                  <p className="truncate text-xs text-muted-foreground">
                    {draft.file.name}
                  </p>
                  <Input
                    placeholder="Alt text"
                    value={draft.alt}
                    onChange={(e) =>
                      setImageDrafts((rows) =>
                        rows.map((r, i) =>
                          i === index ? { ...r, alt: e.target.value } : r,
                        ),
                      )
                    }
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => removeDraft(index)}
                  >
                    Remove
                  </Button>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </div>

      <div className="space-y-4 rounded-xl bg-paper p-6 ring-1 ring-border">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl">Variants</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Size, scent, color, and collection are saved with the variant.
              The shop shows the title. Weight is the shipping weight in grams.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setVariants((rows) => [...rows, emptyVariant()])}
          >
            Add variant
          </Button>
        </div>

        {variants.map((row, index) => (
          <div
            key={row.id ?? `new-${index}`}
            className="space-y-4 rounded-xl border border-border p-4"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="SKU" htmlFor={`sku-${index}`}>
                <Input
                  id={`sku-${index}`}
                  value={row.sku}
                  onChange={(e) =>
                    setVariants((rows) =>
                      rows.map((r, i) =>
                        i === index ? { ...r, sku: e.target.value } : r,
                      ),
                    )
                  }
                  placeholder="KHAM-001"
                  required={!row.id}
                />
              </FormField>
              <FormField label="Title" htmlFor={`title-${index}`}>
                <Input
                  id={`title-${index}`}
                  value={row.title}
                  onChange={(e) => {
                    const title = e.target.value;
                    updateVariant(index, {
                      title: title.trim()
                        ? title
                        : composedVariantTitle(row.capacity, row.scent),
                    });
                  }}
                />
                <FieldHint>
                  Shown on the shop. Fills from capacity and scent until you
                  type your own.
                </FieldHint>
              </FormField>
              <FormField label="Barcode" htmlFor={`barcode-${index}`}>
                <Input
                  id={`barcode-${index}`}
                  value={row.barcode}
                  maxLength={100}
                  autoComplete="off"
                  placeholder="Scan or leave blank"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") e.preventDefault();
                  }}
                  onChange={(e) =>
                    setVariants((rows) =>
                      rows.map((r, i) =>
                        i === index ? { ...r, barcode: e.target.value } : r,
                      ),
                    )
                  }
                />
              </FormField>
              <FormField label="Manager barcode" htmlFor={`manager-barcode-${index}`}>
                <Input
                  id={`manager-barcode-${index}`}
                  value={row.manager_barcode}
                  inputMode="numeric"
                  maxLength={12}
                  autoComplete="off"
                  placeholder="12 digits, or leave blank"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") e.preventDefault();
                  }}
                  onChange={(e) =>
                    setVariants((rows) =>
                      rows.map((r, i) =>
                        i === index
                          ? { ...r, manager_barcode: e.target.value.replace(/\D/g, "").slice(0, 12) }
                          : r,
                      ),
                    )
                  }
                />
                <FieldHint error={fieldErrors[`variants.${index}.manager_barcode`]}>
                  {row.id
                    ? "Exact 12-digit manager label. Leave blank to keep the current value."
                    : "Optional. Leave blank and a reserved manager barcode is assigned on save."}
                </FieldHint>
              </FormField>
              <FormField label="Cost price" htmlFor={`cost-${index}`}>
                <Input
                  id={`cost-${index}`}
                  type="number"
                  min="0"
                  step="0.01"
                  value={row.cost_price}
                  onChange={(e) =>
                    setVariants((rows) =>
                      rows.map((r, i) =>
                        i === index ? { ...r, cost_price: e.target.value } : r,
                      ),
                    )
                  }
                />
              </FormField>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Capacity" htmlFor={`capacity-${index}`}>
                <Input
                  id={`capacity-${index}`}
                  value={row.capacity}
                  placeholder="50g or 50ml"
                  onChange={(e) =>
                    updateVariant(index, { capacity: e.target.value })
                  }
                />
                <FieldHint>
                  A gram size such as 50g also fills the shipping weight.
                  Millilitres stay in this field.
                </FieldHint>
              </FormField>
              <FormField label="Scent" htmlFor={`scent-${index}`}>
                <Input
                  id={`scent-${index}`}
                  value={row.scent}
                  placeholder="Oud Noir"
                  onChange={(e) => updateVariant(index, { scent: e.target.value })}
                />
              </FormField>
              <FormField label="Color" htmlFor={`color-${index}`}>
                <Input
                  id={`color-${index}`}
                  value={row.color}
                  onChange={(e) => updateVariant(index, { color: e.target.value })}
                />
              </FormField>
              <FormField label="Collection" htmlFor={`collection-${index}`}>
                <Input
                  id={`collection-${index}`}
                  value={row.collection}
                  placeholder="Main or Seasonal"
                  onChange={(e) =>
                    updateVariant(index, { collection: e.target.value })
                  }
                />
              </FormField>
              <FormField label="Weight (grams)" htmlFor={`weight-${index}`}>
                <Input
                  id={`weight-${index}`}
                  inputMode="numeric"
                  value={row.weightGrams}
                  placeholder="50"
                  onChange={(e) =>
                    updateVariant(index, { weightGrams: e.target.value })
                  }
                />
                <FieldHint error={fieldErrors[`variants.${index}.weight_grams`]}>
                  Shipping weight in grams. Leave empty for millilitre sizes
                  unless the package weight is known.
                </FieldHint>
              </FormField>
            </div>

            <div className="rounded-lg border border-border bg-paper p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium uppercase tracking-[0.16em] text-muted-brown">
                  Code 128
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!row.barcode.trim()}
                  onClick={() =>
                    printBarcodeLabels([
                      {
                        title: name.trim() || "Product",
                        subtitle: row.title.trim() || undefined,
                        sku: row.sku.trim() || undefined,
                        value: row.barcode.trim(),
                      },
                    ])
                  }
                >
                  Print label
                </Button>
              </div>
              {row.barcode.trim() ? (
                <Code128Barcode value={row.barcode.trim()} className="mt-3" />
              ) : (
                <p className="mt-2 text-xs text-muted-foreground">
                  Leave this blank and the catalog assigns a stable Code 128
                  value when the variant is saved. You can also type or scan
                  one.
                </p>
              )}
            </div>

            <div className="space-y-3 rounded-lg bg-cream/60 p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium uppercase tracking-[0.16em] text-muted-brown">
                  Market prices
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setVariants((rows) =>
                      rows.map((r, i) =>
                        i === index
                          ? { ...r, prices: [...r.prices, emptyPrice()] }
                          : r,
                      ),
                    )
                  }
                >
                  Add price
                </Button>
              </div>
              {row.prices.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No prices yet. Add one or use Pricing later.
                </p>
              ) : (
                row.prices.map((price, priceIndex) => (
                  <div
                    key={priceIndex}
                    className="grid gap-2 rounded-lg border border-border bg-paper p-3 sm:grid-cols-2 lg:grid-cols-5"
                  >
                    <FormField label="Market" htmlFor={`m-${index}-${priceIndex}`}>
                      <SelectNative
                        id={`m-${index}-${priceIndex}`}
                        value={price.market_id}
                        onChange={(e) =>
                          onMarketPick(index, priceIndex, e.target.value)
                        }
                      >
                        <option value="">Select</option>
                        {marketItems.map((m) => (
                          <option key={String(m.id)} value={String(m.id)}>
                            {String(m.name ?? m.code ?? m.id)}
                          </option>
                        ))}
                      </SelectNative>
                    </FormField>
                    <FormField
                      label="Currency"
                      htmlFor={`c-${index}-${priceIndex}`}
                    >
                      <SelectNative
                        id={`c-${index}-${priceIndex}`}
                        value={price.currency_id}
                        onChange={(e) =>
                          setVariants((rows) =>
                            rows.map((r, i) =>
                              i === index
                                ? {
                                    ...r,
                                    prices: r.prices.map((p, pi) =>
                                      pi === priceIndex
                                        ? {
                                            ...p,
                                            currency_id: e.target.value,
                                          }
                                        : p,
                                    ),
                                  }
                                : r,
                            ),
                          )
                        }
                      >
                        <option value="">Select</option>
                        {currencyItems.map((c) => (
                          <option key={String(c.id)} value={String(c.id)}>
                            {String(c.code ?? c.id)}
                          </option>
                        ))}
                      </SelectNative>
                    </FormField>
                    <FormField label="Price" htmlFor={`p-${index}-${priceIndex}`}>
                      <Input
                        id={`p-${index}-${priceIndex}`}
                        type="number"
                        min="0"
                        step="0.01"
                        value={price.price}
                        onChange={(e) =>
                          setVariants((rows) =>
                            rows.map((r, i) =>
                              i === index
                                ? {
                                    ...r,
                                    prices: r.prices.map((p, pi) =>
                                      pi === priceIndex
                                        ? { ...p, price: e.target.value }
                                        : p,
                                    ),
                                  }
                                : r,
                            ),
                          )
                        }
                      />
                    </FormField>
                    <FormField
                      label="Compare at"
                      htmlFor={`ca-${index}-${priceIndex}`}
                    >
                      <Input
                        id={`ca-${index}-${priceIndex}`}
                        type="number"
                        min="0"
                        step="0.01"
                        value={price.compare_at_price}
                        onChange={(e) =>
                          setVariants((rows) =>
                            rows.map((r, i) =>
                              i === index
                                ? {
                                    ...r,
                                    prices: r.prices.map((p, pi) =>
                                      pi === priceIndex
                                        ? {
                                            ...p,
                                            compare_at_price: e.target.value,
                                          }
                                        : p,
                                    ),
                                  }
                                : r,
                            ),
                          )
                        }
                      />
                    </FormField>
                    <div className="flex items-end gap-2">
                      <label className="flex h-11 items-center gap-2 text-xs">
                        <input
                          type="checkbox"
                          checked={price.is_active}
                          onChange={(e) =>
                            setVariants((rows) =>
                              rows.map((r, i) =>
                                i === index
                                  ? {
                                      ...r,
                                      prices: r.prices.map((p, pi) =>
                                        pi === priceIndex
                                          ? {
                                              ...p,
                                              is_active: e.target.checked,
                                            }
                                          : p,
                                      ),
                                    }
                                  : r,
                              ),
                            )
                          }
                          className="size-4 accent-olive"
                        />
                        Active
                      </label>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          setVariants((rows) =>
                            rows.map((r, i) =>
                              i === index
                                ? {
                                    ...r,
                                    prices: r.prices.filter(
                                      (_, pi) => pi !== priceIndex,
                                    ),
                                  }
                                : r,
                            ),
                          )
                        }
                      >
                        Remove
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="space-y-3 rounded-lg bg-cream/60 p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium uppercase tracking-[0.16em] text-muted-brown">
                  Opening stock
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setVariants((rows) =>
                      rows.map((r, i) =>
                        i === index
                          ? { ...r, stocks: [...r.stocks, emptyStock()] }
                          : r,
                      ),
                    )
                  }
                >
                  Add stock
                </Button>
              </div>
              {row.stocks.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No opening stock. Use Inventory adjust later if needed.
                </p>
              ) : (
                row.stocks.map((stock, stockIndex) => (
                  <div
                    key={stockIndex}
                    className="grid gap-2 rounded-lg border border-border bg-paper p-3 sm:grid-cols-4"
                  >
                    <FormField
                      label="Warehouse"
                      htmlFor={`w-${index}-${stockIndex}`}
                    >
                      <SelectNative
                        id={`w-${index}-${stockIndex}`}
                        value={stock.warehouse_id}
                        onChange={(e) =>
                          setVariants((rows) =>
                            rows.map((r, i) =>
                              i === index
                                ? {
                                    ...r,
                                    stocks: r.stocks.map((s, si) =>
                                      si === stockIndex
                                        ? {
                                            ...s,
                                            warehouse_id: e.target.value,
                                          }
                                        : s,
                                    ),
                                  }
                                : r,
                            ),
                          )
                        }
                      >
                        <option value="">Select</option>
                        {warehouseItems.map((w) => (
                          <option key={String(w.id)} value={String(w.id)}>
                            {String(w.name ?? w.id)}
                          </option>
                        ))}
                      </SelectNative>
                    </FormField>
                    <FormField
                      label="Quantity"
                      htmlFor={`q-${index}-${stockIndex}`}
                    >
                      <Input
                        id={`q-${index}-${stockIndex}`}
                        type="number"
                        min="0"
                        value={stock.quantity}
                        onChange={(e) =>
                          setVariants((rows) =>
                            rows.map((r, i) =>
                              i === index
                                ? {
                                    ...r,
                                    stocks: r.stocks.map((s, si) =>
                                      si === stockIndex
                                        ? { ...s, quantity: e.target.value }
                                        : s,
                                    ),
                                  }
                                : r,
                            ),
                          )
                        }
                      />
                    </FormField>
                    <FormField
                      label="Reorder level"
                      htmlFor={`rl-${index}-${stockIndex}`}
                    >
                      <Input
                        id={`rl-${index}-${stockIndex}`}
                        type="number"
                        min="0"
                        value={stock.reorder_level}
                        onChange={(e) =>
                          setVariants((rows) =>
                            rows.map((r, i) =>
                              i === index
                                ? {
                                    ...r,
                                    stocks: r.stocks.map((s, si) =>
                                      si === stockIndex
                                        ? {
                                            ...s,
                                            reorder_level: e.target.value,
                                          }
                                        : s,
                                    ),
                                  }
                                : r,
                            ),
                          )
                        }
                      />
                    </FormField>
                    <div className="flex items-end">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          setVariants((rows) =>
                            rows.map((r, i) =>
                              i === index
                                ? {
                                    ...r,
                                    stocks: r.stocks.filter(
                                      (_, si) => si !== stockIndex,
                                    ),
                                  }
                                : r,
                            ),
                          )
                        }
                      >
                        Remove
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {variants.length > 1 ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  setVariants((rows) => rows.filter((_, i) => i !== index))
                }
              >
                Remove variant
              </Button>
            ) : null}
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={saving}>
          {saving
            ? "Saving…"
            : mode === "create"
              ? "Create product"
              : "Save changes"}
        </Button>
        <Link
          href="/products"
          className="inline-flex h-11 items-center justify-center rounded-full border border-olive/25 px-6 text-xs uppercase tracking-[0.16em] text-ink transition-colors hover:bg-sand"
        >
          Cancel
        </Link>
      </div>
    </form>
  );
}
