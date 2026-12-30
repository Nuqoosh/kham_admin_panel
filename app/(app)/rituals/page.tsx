"use client";

import { useEffect, useRef, useState } from "react";
import { ritualsApi, type RitualInput } from "@/lib/api";
import { cmsImageFileError, cmsResourceId } from "@/lib/cms-image";
import { getFieldErrors, getFormErrorMessage, slugify } from "@/lib/form";
import { parsePagination, unwrapList, useApi } from "@/lib/hooks/use-api";
import { CmsImageField } from "@/components/cms-image-field";
import { FormAlert } from "@/components/form-alert";
import { PageHeader } from "@/components/page-header";
import { TableActions } from "@/components/table-actions";
import { TablePagination } from "@/components/table-pagination";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  ProductCheckboxSelect,
  fetchProductPickOptions,
  type ProductPickOption,
} from "@/components/ui/product-checkbox-select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const PER_PAGE = 20;

type AttachedProduct = {
  product_id: number;
  name: string;
  slug: string;
};

function parseAttachedProducts(value: unknown): AttachedProduct[] {
  if (!Array.isArray(value)) return [];
  const rows: AttachedProduct[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const productId = Number(row.id ?? row.product_id);
    if (!Number.isFinite(productId)) continue;
    rows.push({
      product_id: productId,
      name: String(row.name ?? `Product #${productId}`),
      slug: String(row.slug ?? ""),
    });
  }
  return rows;
}

export default function RitualsPage() {
  const [page, setPage] = useState(1);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [titleAr, setTitleAr] = useState("");
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageFieldKey, setImageFieldKey] = useState(0);
  const [sortOrder, setSortOrder] = useState("0");
  const [isPublished, setIsPublished] = useState(false);
  const [attachedProducts, setAttachedProducts] = useState<AttachedProduct[]>([]);
  const [productOptions, setProductOptions] = useState<ProductPickOption[]>([]);
  const [searchingProducts, setSearchingProducts] = useState(false);
  const [linksReady, setLinksReady] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const detailRequest = useRef(0);

  const { data, meta, loading, error: loadError, reload } = useApi(
    () => ritualsApi.list({ page, per_page: PER_PAGE }),
    [page],
  );
  const items = unwrapList(data);
  const pagination = parsePagination(meta, data, PER_PAGE);

  useEffect(() => {
    void loadProducts("");
  }, []);

  async function loadProducts(search: string) {
    setSearchingProducts(true);
    try {
      setProductOptions(await fetchProductPickOptions(search));
    } catch {
      // Keep the previous list if a search fails.
    } finally {
      setSearchingProducts(false);
    }
  }

  function resetForm() {
    detailRequest.current += 1;
    setEditingId(null);
    setTitle("");
    setSlug("");
    setTitleAr("");
    setDescription("");
    setImageUrl("");
    setImageFile(null);
    setImageFieldKey((key) => key + 1);
    setSortOrder("0");
    setIsPublished(false);
    setAttachedProducts([]);
    setLinksReady(true);
    setError(null);
    setFieldErrors({});
  }

  function fillForm(row: Record<string, unknown>) {
    setEditingId(String(row.id));
    setTitle(String(row.title ?? ""));
    setSlug(String(row.slug ?? ""));
    setTitleAr(String(row.title_ar ?? ""));
    setDescription(String(row.description ?? ""));
    setImageUrl(String(row.image_url ?? ""));
    setImageFile(null);
    setImageFieldKey((key) => key + 1);
    setSortOrder(String(row.sort_order ?? 0));
    setIsPublished(Boolean(row.is_published));
  }

  async function startEdit(row: Record<string, unknown>) {
    const id = String(row.id);
    const request = ++detailRequest.current;
    fillForm(row);
    setAttachedProducts([]);
    setLinksReady(false);
    setError(null);
    setFieldErrors({});
    try {
      const res = await ritualsApi.get(id);
      if (detailRequest.current !== request) return;
      const ritual =
        res.data && typeof res.data === "object"
          ? (res.data as Record<string, unknown>)
          : row;
      fillForm(ritual);
      setAttachedProducts(parseAttachedProducts(ritual.products));
      setLinksReady(true);
    } catch (err) {
      if (detailRequest.current !== request) return;
      setError(getFormErrorMessage(err));
    }
  }

  function setProductChecked(value: string, checked: boolean) {
    const option = productOptions.find((item) => item.value === value);
    if (!option) return;
    setAttachedProducts((current) => {
      if (!checked) {
        return current.filter((product) => product.product_id !== option.product_id);
      }
      if (current.some((product) => product.product_id === option.product_id)) {
        return current;
      }
      return [
        ...current,
        {
          product_id: option.product_id,
          name: option.name,
          slug: option.slug,
        },
      ];
    });
  }

  function setVisibleProductsChecked(values: string[], checked: boolean) {
    const visible = new Set(values);
    setAttachedProducts((current) => {
      if (!checked) {
        return current.filter((product) => !visible.has(String(product.product_id)));
      }
      const next = [...current];
      for (const value of values) {
        const option = productOptions.find((item) => item.value === value);
        if (!option || next.some((product) => product.product_id === option.product_id)) {
          continue;
        }
        next.push({
          product_id: option.product_id,
          name: option.name,
          slug: option.slug,
        });
      }
      return next;
    });
  }

  function moveProduct(index: number, direction: -1 | 1) {
    setAttachedProducts((current) => {
      const next = index + direction;
      if (next < 0 || next >= current.length) return current;
      const copy = [...current];
      const [item] = copy.splice(index, 1);
      copy.splice(next, 0, item);
      return copy;
    });
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!linksReady) return;
    if (imageFile) {
      const fileError = cmsImageFileError(imageFile);
      if (fileError) {
        setError(fileError);
        return;
      }
    }
    setBusy(true);
    setError(null);
    setFieldErrors({});
    const payload: RitualInput = {
      title: title.trim(),
      slug: (slug.trim() || slugify(title)).trim(),
      title_ar: titleAr.trim() || null,
      description: description.trim() || null,
      image_url: imageUrl.trim() || null,
      sort_order: Number(sortOrder) || 0,
      is_published: isPublished,
      products: attachedProducts.map((product, index) => ({
        product_id: product.product_id,
        sort_order: index,
      })),
    };
    try {
      let ritualId = editingId;
      if (editingId) await ritualsApi.update(editingId, payload);
      else {
        const created = await ritualsApi.create(payload);
        ritualId = cmsResourceId(created.data);
      }
      if (imageFile && ritualId) {
        await ritualsApi.uploadImage(ritualId, imageFile);
      }
      resetForm();
      reload();
    } catch (err) {
      setError(getFormErrorMessage(err));
      setFieldErrors(getFieldErrors(err));
    } finally {
      setBusy(false);
    }
  }

  async function removeImage() {
    if (!editingId) {
      setImageFile(null);
      setImageUrl("");
      return;
    }
    if (!confirm("Remove this ritual image?")) return;
    setBusy(true);
    setError(null);
    try {
      await ritualsApi.removeImage(editingId);
      setImageFile(null);
      setImageUrl("");
      reload();
    } catch (err) {
      setError(getFormErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="CMS"
        title="Rituals"
        description="Ritual content and the products shown with each ritual."
        actions={
          <Button type="button" variant="outline" className="bg-paper" onClick={reload}>
            Refresh
          </Button>
        }
      />

      <form onSubmit={onSubmit} className="space-y-4 rounded-xl bg-paper p-6 ring-1 ring-border">
        <h2 className="font-display text-2xl">{editingId ? `Edit #${editingId}` : "New ritual"}</h2>
        <FormAlert error={error} fieldErrors={fieldErrors} />
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs uppercase tracking-[0.14em] text-muted-foreground">
            Title
            <Input className="mt-2" required value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <label className="text-xs uppercase tracking-[0.14em] text-muted-foreground">
            Slug
            <Input className="mt-2" value={slug} onChange={(e) => setSlug(e.target.value)} />
          </label>
          <label className="text-xs uppercase tracking-[0.14em] text-muted-foreground">
            Title (AR)
            <Input className="mt-2" value={titleAr} onChange={(e) => setTitleAr(e.target.value)} />
          </label>
          <label className="text-xs uppercase tracking-[0.14em] text-muted-foreground">
            Sort order
            <Input className="mt-2" type="number" min={0} value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} />
          </label>
          <div className="sm:col-span-2">
            <CmsImageField
              id="ritual-image"
              label="Ritual image"
              imageUrl={imageUrl}
              file={imageFile}
              disabled={busy}
              hint="JPG, PNG, or WebP up to 8 MB."
              resetKey={imageFieldKey}
              onFile={setImageFile}
              onUrlChange={setImageUrl}
              onRemove={() => void removeImage()}
            />
          </div>
          <label className="text-xs uppercase tracking-[0.14em] text-muted-foreground sm:col-span-2">
            Description
            <Textarea className="mt-2 min-h-24 rounded-xl" value={description} onChange={(e) => setDescription(e.target.value)} />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={isPublished} onChange={(e) => setIsPublished(e.target.checked)} />
            Published
          </label>
        </div>

        <div className="space-y-3 border-t border-border pt-4">
          <div>
            <h3 className="text-xs uppercase tracking-[0.14em] text-muted-foreground">Products</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Check products to attach them. Uncheck a product to remove it. The order here is the order on the storefront.
            </p>
          </div>
          <ProductCheckboxSelect
            options={productOptions}
            selectedValues={attachedProducts.map((product) => String(product.product_id))}
            placeholder={linksReady ? "Select products" : "Loading attached products…"}
            disabled={!linksReady}
            searching={searchingProducts}
            onSearch={(query) => void loadProducts(query)}
            onToggle={setProductChecked}
            onToggleVisible={setVisibleProductsChecked}
          />
          {attachedProducts.length === 0 ? (
            <p className="text-sm text-muted-foreground">No products attached.</p>
          ) : (
            <ul className="divide-y divide-border rounded-xl ring-1 ring-border">
              {attachedProducts.map((product, index) => (
                <li key={product.product_id} className="flex items-center gap-3 px-4 py-3">
                  <span className="w-6 text-xs tabular-nums text-muted-foreground">{index + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{product.name}</span>
                    {product.slug ? (
                      <span className="block truncate text-xs text-muted-foreground">{product.slug}</span>
                    ) : null}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={index === 0}
                    onClick={() => moveProduct(index, -1)}
                  >
                    Up
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={index === attachedProducts.length - 1}
                    onClick={() => moveProduct(index, 1)}
                  >
                    Down
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setAttachedProducts((current) =>
                        current.filter((item) => item.product_id !== product.product_id),
                      )
                    }
                  >
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex gap-2">
          <Button type="submit" disabled={busy || !linksReady}>{busy ? "Saving…" : editingId ? "Update" : "Create"}</Button>
          {editingId ? <Button type="button" variant="outline" onClick={resetForm}>Cancel</Button> : null}
        </div>
      </form>

      {loading ? <p className="text-sm text-muted-foreground">Loading…</p> : null}
      {loadError ? <p className="text-sm text-destructive">{loadError}</p> : null}

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Title</TableHead>
            <TableHead>Slug</TableHead>
            <TableHead>Sort</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.length === 0 && !loading ? (
            <TableRow>
              <TableCell colSpan={5} className="py-10 text-center text-muted-foreground">No rituals yet.</TableCell>
            </TableRow>
          ) : (
            items.map((row) => (
              <TableRow key={String(row.id)}>
                <TableCell className="font-medium">{String(row.title ?? "—")}</TableCell>
                <TableCell>{String(row.slug ?? "—")}</TableCell>
                <TableCell className="tabular-nums">{String(row.sort_order ?? 0)}</TableCell>
                <TableCell>
                  <Badge variant="secondary">{row.is_published ? "Published" : "Draft"}</Badge>
                </TableCell>
                <TableCell>
                  <div className="flex gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={() => startEdit(row)}>Edit</Button>
                    <TableActions
                      confirmMessage={`Delete ritual "${String(row.title)}"?`}
                      onDelete={async () => {
                        await ritualsApi.remove(String(row.id));
                        reload();
                      }}
                    />
                  </div>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
      <TablePagination pagination={pagination} onPageChange={setPage} />
    </div>
  );
}
