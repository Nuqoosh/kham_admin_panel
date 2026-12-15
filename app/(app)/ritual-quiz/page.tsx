"use client";

import { useEffect, useMemo, useState } from "react";
import { productsApi, ritualQuizApi } from "@/lib/api";
import { getFieldErrors, getFormErrorMessage } from "@/lib/form";
import { unwrapList, useApi } from "@/lib/hooks/use-api";
import { FormAlert } from "@/components/form-alert";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  SearchableSelect,
  type SearchableOption,
} from "@/components/ui/searchable-select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type WeightedProduct = {
  product_id: number;
  name: string;
  slug: string;
  weight: number;
};

type ProductOption = SearchableOption & {
  product_id: number;
  name: string;
  slug: string;
};

function parseWeightedProducts(value: unknown): WeightedProduct[] {
  if (!Array.isArray(value)) return [];
  const rows: WeightedProduct[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const productId = Number(row.id ?? row.product_id);
    if (!Number.isFinite(productId)) continue;
    const pivot =
      row.pivot && typeof row.pivot === "object"
        ? (row.pivot as Record<string, unknown>)
        : null;
    const weight = Number(pivot?.weight ?? row.weight ?? 1);
    rows.push({
      product_id: productId,
      name: String(row.name ?? `Product #${productId}`),
      slug: String(row.slug ?? ""),
      weight: Number.isFinite(weight) ? Math.min(100, Math.max(1, weight)) : 1,
    });
  }
  return rows;
}

function toProductOptions(rows: Record<string, unknown>[]): ProductOption[] {
  const options: ProductOption[] = [];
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

export default function RitualQuizPage() {
  const { data, loading, error: loadError, reload } = useApi(
    () => ritualQuizApi.listQuestions(),
    [],
  );
  const questions = useMemo(() => unwrapList(data), [data]);

  const [question, setQuestion] = useState("");
  const [questionAr, setQuestionAr] = useState("");
  const [sortOrder, setSortOrder] = useState("0");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [optionQuestionId, setOptionQuestionId] = useState("");
  const [optionLabel, setOptionLabel] = useState("");
  const [optionLabelAr, setOptionLabelAr] = useState("");
  const [optionBusy, setOptionBusy] = useState(false);

  const [syncOptionId, setSyncOptionId] = useState("");
  const [attachedProducts, setAttachedProducts] = useState<WeightedProduct[]>([]);
  const [productOptions, setProductOptions] = useState<ProductOption[]>([]);
  const [pickerValue, setPickerValue] = useState("");
  const [searchingProducts, setSearchingProducts] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
  const [archiveBusyKey, setArchiveBusyKey] = useState<string | null>(null);

  const quizOptions = useMemo(() => {
    const rows: Array<{
      id: string;
      label: string;
      inactive: boolean;
      products: WeightedProduct[];
    }> = [];
    for (const question of questions) {
      const options = Array.isArray(question.options)
        ? (question.options as Record<string, unknown>[])
        : [];
      for (const option of options) {
        const id = String(option.id ?? "");
        if (!id) continue;
        rows.push({
          id,
          label: `${String(question.question ?? "Question")} — ${String(option.label ?? "")}`,
          inactive: option.is_active === false,
          products: parseWeightedProducts(option.products),
        });
      }
    }
    return rows;
  }, [questions]);

  const pickerOptions = useMemo(
    () =>
      productOptions.filter(
        (option) =>
          !attachedProducts.some((product) => product.product_id === option.product_id),
      ),
    [productOptions, attachedProducts],
  );

  useEffect(() => {
    void loadProducts("");
  }, []);

  useEffect(() => {
    const match = quizOptions.find((option) => option.id === syncOptionId);
    setAttachedProducts(match?.products ?? []);
    setPickerValue("");
  }, [syncOptionId, quizOptions]);

  async function loadProducts(search: string) {
    setSearchingProducts(true);
    try {
      const res = await productsApi.list({
        search: search.trim() || undefined,
        status: "active",
        per_page: 50,
      });
      setProductOptions(toProductOptions(unwrapList(res.data)));
    } catch {
      // Keep the previous list if a search fails.
    } finally {
      setSearchingProducts(false);
    }
  }

  function addProduct(value: string) {
    const option = productOptions.find((item) => item.value === value);
    if (!option) return;
    setAttachedProducts((current) => {
      if (current.some((product) => product.product_id === option.product_id)) {
        return current;
      }
      return [
        ...current,
        {
          product_id: option.product_id,
          name: option.name,
          slug: option.slug,
          weight: 1,
        },
      ];
    });
    setPickerValue("");
  }

  async function createQuestion(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFieldErrors({});
    try {
      await ritualQuizApi.createQuestion({
        question: question.trim(),
        question_ar: questionAr.trim() || null,
        sort_order: Number(sortOrder) || 0,
        is_active: true,
      });
      setQuestion("");
      setQuestionAr("");
      setSortOrder("0");
      reload();
    } catch (err) {
      setError(getFormErrorMessage(err));
      setFieldErrors(getFieldErrors(err));
    } finally {
      setBusy(false);
    }
  }

  async function createOption(e: React.FormEvent) {
    e.preventDefault();
    setOptionBusy(true);
    setError(null);
    try {
      await ritualQuizApi.createOption(optionQuestionId, {
        label: optionLabel.trim(),
        label_ar: optionLabelAr.trim() || null,
        is_active: true,
      });
      setOptionLabel("");
      setOptionLabelAr("");
      reload();
    } catch (err) {
      setError(getFormErrorMessage(err));
    } finally {
      setOptionBusy(false);
    }
  }

  async function syncOptionProducts(e: React.FormEvent) {
    e.preventDefault();
    if (!syncOptionId) return;
    setSyncBusy(true);
    setError(null);
    try {
      await ritualQuizApi.syncOptionProducts(syncOptionId, {
        products: attachedProducts.map((product) => ({
          product_id: product.product_id,
          weight: Math.min(100, Math.max(1, Number(product.weight) || 1)),
        })),
      });
      reload();
    } catch (err) {
      setError(getFormErrorMessage(err));
    } finally {
      setSyncBusy(false);
    }
  }

  async function archiveQuestion(row: Record<string, unknown>) {
    const id = String(row.id);
    if (row.is_active === false) return;
    if (
      !confirm(
        `Archive question #${id}? It will be hidden from the storefront quiz.`,
      )
    ) {
      return;
    }
    setArchiveBusyKey(`q-${id}`);
    setError(null);
    try {
      await ritualQuizApi.archiveQuestion(id);
      if (optionQuestionId === id) setOptionQuestionId("");
      reload();
    } catch (err) {
      setError(getFormErrorMessage(err));
    } finally {
      setArchiveBusyKey(null);
    }
  }

  async function archiveOption(row: Record<string, unknown>) {
    const id = String(row.id);
    if (row.is_active === false) return;
    if (
      !confirm(
        `Archive option #${id} (“${String(row.label ?? "")}”)? It will stop recommending products.`,
      )
    ) {
      return;
    }
    setArchiveBusyKey(`o-${id}`);
    setError(null);
    try {
      await ritualQuizApi.archiveOption(id);
      if (syncOptionId === id) setSyncOptionId("");
      reload();
    } catch (err) {
      setError(getFormErrorMessage(err));
    } finally {
      setArchiveBusyKey(null);
    }
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="CMS"
        title="Ritual quiz"
        description="Questions, options, and weighted product recommendations."
        actions={
          <Button type="button" variant="outline" className="bg-paper" onClick={reload}>
            Refresh
          </Button>
        }
      />

      <FormAlert error={error} fieldErrors={fieldErrors} />

      <form onSubmit={createQuestion} className="space-y-4 rounded-xl bg-paper p-6 ring-1 ring-border">
        <h2 className="font-display text-2xl">New question</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="text-xs uppercase tracking-[0.14em] text-muted-foreground sm:col-span-2">
            Question
            <Input className="mt-2" required value={question} onChange={(e) => setQuestion(e.target.value)} />
          </label>
          <label className="text-xs uppercase tracking-[0.14em] text-muted-foreground">
            Sort
            <Input className="mt-2" type="number" min={0} value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} />
          </label>
          <label className="text-xs uppercase tracking-[0.14em] text-muted-foreground sm:col-span-3">
            Question (AR)
            <Input className="mt-2" value={questionAr} onChange={(e) => setQuestionAr(e.target.value)} />
          </label>
        </div>
        <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Create question"}</Button>
      </form>

      <form onSubmit={createOption} className="space-y-4 rounded-xl bg-paper p-6 ring-1 ring-border">
        <h2 className="font-display text-2xl">Add option</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="text-xs uppercase tracking-[0.14em] text-muted-foreground">
            Question
            <select
              className="mt-2 h-11 w-full rounded-full border border-border bg-paper px-4 text-sm"
              required
              value={optionQuestionId}
              onChange={(e) => setOptionQuestionId(e.target.value)}
            >
              <option value="">Select question</option>
              {questions.map((q) => (
                <option key={String(q.id)} value={String(q.id)}>
                  #{String(q.id)} — {String(q.question ?? "")}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs uppercase tracking-[0.14em] text-muted-foreground">
            Label
            <Input className="mt-2" required value={optionLabel} onChange={(e) => setOptionLabel(e.target.value)} />
          </label>
          <label className="text-xs uppercase tracking-[0.14em] text-muted-foreground">
            Label (AR)
            <Input className="mt-2" value={optionLabelAr} onChange={(e) => setOptionLabelAr(e.target.value)} />
          </label>
        </div>
        <Button type="submit" disabled={optionBusy}>{optionBusy ? "Saving…" : "Create option"}</Button>
      </form>

      <form onSubmit={syncOptionProducts} className="space-y-4 rounded-xl bg-paper p-6 ring-1 ring-border">
        <h2 className="font-display text-2xl">Option products</h2>
        <p className="text-sm text-muted-foreground">
          Choose an answer, then attach products. Weight is 1–100 and decides how strongly that answer recommends the product.
        </p>
        <label className="block text-xs uppercase tracking-[0.14em] text-muted-foreground">
          Option
          <select
            className="mt-2 h-11 w-full rounded-full border border-border bg-paper px-4 text-sm normal-case tracking-normal"
            required
            value={syncOptionId}
            onChange={(e) => setSyncOptionId(e.target.value)}
          >
            <option value="">Select an option</option>
            {quizOptions.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
                {option.inactive ? " (archived)" : ""}
              </option>
            ))}
          </select>
        </label>
        <SearchableSelect
          value={pickerValue}
          options={pickerOptions}
          placeholder={syncOptionId ? "Add a product" : "Select an option first"}
          searchPlaceholder="Search name or slug"
          emptyMessage="No products found."
          disabled={!syncOptionId}
          searching={searchingProducts}
          onSearch={(query) => void loadProducts(query)}
          onChange={addProduct}
        />
        {syncOptionId && attachedProducts.length === 0 ? (
          <p className="text-sm text-muted-foreground">No products attached.</p>
        ) : null}
        {attachedProducts.length > 0 ? (
          <ul className="divide-y divide-border rounded-xl ring-1 ring-border">
            {attachedProducts.map((product) => (
              <li key={product.product_id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{product.name}</span>
                  {product.slug ? (
                    <span className="block truncate text-xs text-muted-foreground">{product.slug}</span>
                  ) : null}
                </span>
                <label className="text-xs uppercase tracking-[0.14em] text-muted-foreground">
                  Weight
                  <Input
                    className="mt-2 w-24"
                    type="number"
                    min={1}
                    max={100}
                    value={String(product.weight)}
                    onChange={(e) => {
                      const weight = Number(e.target.value);
                      setAttachedProducts((current) =>
                        current.map((item) =>
                          item.product_id === product.product_id
                            ? { ...item, weight: Number.isFinite(weight) ? weight : 1 }
                            : item,
                        ),
                      );
                    }}
                  />
                </label>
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
        ) : null}
        <Button type="submit" disabled={syncBusy || !syncOptionId}>
          {syncBusy ? "Saving…" : "Save products"}
        </Button>
      </form>

      {loading ? <p className="text-sm text-muted-foreground">Loading…</p> : null}
      {loadError ? <p className="text-sm text-destructive">{loadError}</p> : null}

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>ID</TableHead>
            <TableHead>Question</TableHead>
            <TableHead>Options</TableHead>
            <TableHead>Active</TableHead>
            <TableHead>Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {questions.length === 0 && !loading ? (
            <TableRow>
              <TableCell colSpan={5} className="py-10 text-center text-muted-foreground">
                No quiz questions yet.
              </TableCell>
            </TableRow>
          ) : (
            questions.map((q) => {
              const qId = String(q.id);
              const options = Array.isArray(q.options)
                ? (q.options as Record<string, unknown>[])
                : [];
              return (
                <TableRow key={qId}>
                  <TableCell className="tabular-nums">{qId}</TableCell>
                  <TableCell className="font-medium">{String(q.question ?? "—")}</TableCell>
                  <TableCell>
                    <ul className="space-y-2 text-sm">
                      {options.map((o) => {
                        const oId = String(o.id);
                        const inactive = o.is_active === false;
                        const productNames = parseWeightedProducts(o.products).map(
                          (product) => product.name,
                        );
                        return (
                          <li
                            key={oId}
                            className="flex flex-wrap items-center gap-2"
                          >
                            <span className={inactive ? "text-muted-foreground" : undefined}>
                              {String(o.label ?? "")}
                              {inactive ? " (archived)" : ""}
                            </span>
                            {productNames.length > 0 ? (
                              <span className="basis-full text-xs text-muted-foreground">
                                {productNames.join(", ")}
                              </span>
                            ) : null}
                            {!inactive ? (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                disabled={archiveBusyKey === `o-${oId}`}
                                onClick={() => void archiveOption(o)}
                              >
                                {archiveBusyKey === `o-${oId}`
                                  ? "Archiving…"
                                  : "Archive"}
                              </Button>
                            ) : null}
                          </li>
                        );
                      })}
                      {options.length === 0 ? (
                        <li className="text-muted-foreground">No options</li>
                      ) : null}
                    </ul>
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">
                      {q.is_active === false ? "Inactive" : "Active"}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {q.is_active !== false ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={archiveBusyKey === `q-${qId}`}
                        onClick={() => void archiveQuestion(q)}
                      >
                        {archiveBusyKey === `q-${qId}`
                          ? "Archiving…"
                          : "Archive"}
                      </Button>
                    ) : (
                      <span className="text-xs text-muted-foreground">Archived</span>
                    )}
                  </TableCell>
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>
    </div>
  );
}
