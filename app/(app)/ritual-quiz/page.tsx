"use client";

import { useEffect, useMemo, useState } from "react";
import { ritualQuizApi } from "@/lib/api";
import { getFieldErrors, getFormErrorMessage } from "@/lib/form";
import { unwrapList, useApi } from "@/lib/hooks/use-api";
import { FormAlert } from "@/components/form-alert";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { SelectNative } from "@/components/ui/select-native";
import {
  ProductCheckboxSelect,
  fetchProductPickOptions,
  type ProductPickOption,
} from "@/components/ui/product-checkbox-select";

type WeightedProduct = {
  product_id: number;
  name: string;
  slug: string;
  weight: number;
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

function scrollToForm(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function sortRows(rows: Record<string, unknown>[]) {
  return [...rows].sort((left, right) => {
    const sortDelta = Number(left.sort_order ?? 0) - Number(right.sort_order ?? 0);
    if (sortDelta !== 0) return sortDelta;
    return Number(left.id ?? 0) - Number(right.id ?? 0);
  });
}

export default function RitualQuizPage() {
  const { data, loading, error: loadError, reload } = useApi(
    () => ritualQuizApi.listQuestions(),
    [],
  );
  const questions = useMemo(
    () => sortRows(unwrapList(data)),
    [data],
  );

  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [question, setQuestion] = useState("");
  const [questionAr, setQuestionAr] = useState("");
  const [sortOrder, setSortOrder] = useState("0");
  const [questionActive, setQuestionActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [editingOptionId, setEditingOptionId] = useState<string | null>(null);
  const [optionQuestionId, setOptionQuestionId] = useState("");
  const [optionLabel, setOptionLabel] = useState("");
  const [optionLabelAr, setOptionLabelAr] = useState("");
  const [optionSortOrder, setOptionSortOrder] = useState("0");
  const [optionActive, setOptionActive] = useState(true);
  const [optionBusy, setOptionBusy] = useState(false);

  const [syncOptionId, setSyncOptionId] = useState("");
  const [attachedProducts, setAttachedProducts] = useState<WeightedProduct[]>([]);
  const [productOptions, setProductOptions] = useState<ProductPickOption[]>([]);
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
        ? sortRows(question.options as Record<string, unknown>[])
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

  const optionCount = quizOptions.length;
  const activeQuestionCount = questions.filter((row) => row.is_active !== false).length;

  useEffect(() => {
    void loadProducts("");
  }, []);

  useEffect(() => {
    const match = quizOptions.find((option) => option.id === syncOptionId);
    setAttachedProducts(match?.products ?? []);
  }, [syncOptionId, quizOptions]);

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
          weight: 1,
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
          weight: 1,
        });
      }
      return next;
    });
  }

  function resetQuestionForm() {
    setEditingQuestionId(null);
    setQuestion("");
    setQuestionAr("");
    setSortOrder("0");
    setQuestionActive(true);
  }

  function startEditQuestion(row: Record<string, unknown>) {
    setEditingQuestionId(String(row.id));
    setQuestion(String(row.question ?? ""));
    setQuestionAr(String(row.question_ar ?? ""));
    setSortOrder(String(row.sort_order ?? 0));
    setQuestionActive(row.is_active !== false);
    setError(null);
    setFieldErrors({});
    scrollToForm("quiz-question-form");
  }

  function resetOptionForm() {
    setEditingOptionId(null);
    setOptionQuestionId("");
    setOptionLabel("");
    setOptionLabelAr("");
    setOptionSortOrder("0");
    setOptionActive(true);
  }

  function startEditOption(
    questionRow: Record<string, unknown>,
    optionRow: Record<string, unknown>,
  ) {
    setEditingOptionId(String(optionRow.id));
    setOptionQuestionId(String(questionRow.id));
    setOptionLabel(String(optionRow.label ?? ""));
    setOptionLabelAr(String(optionRow.label_ar ?? ""));
    setOptionSortOrder(String(optionRow.sort_order ?? 0));
    setOptionActive(optionRow.is_active !== false);
    setError(null);
    scrollToForm("quiz-option-form");
  }

  function startManageProducts(optionId: string) {
    setSyncOptionId(optionId);
    scrollToForm("quiz-products-form");
  }

  async function saveQuestion(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFieldErrors({});
    const payload = {
      question: question.trim(),
      question_ar: questionAr.trim() || null,
      sort_order: Number(sortOrder) || 0,
      is_active: questionActive,
    };
    try {
      if (editingQuestionId) {
        await ritualQuizApi.updateQuestion(editingQuestionId, payload);
      } else {
        await ritualQuizApi.createQuestion({ ...payload, is_active: true });
      }
      resetQuestionForm();
      reload();
    } catch (err) {
      setError(getFormErrorMessage(err));
      setFieldErrors(getFieldErrors(err));
    } finally {
      setBusy(false);
    }
  }

  async function saveOption(e: React.FormEvent) {
    e.preventDefault();
    setOptionBusy(true);
    setError(null);
    const payload = {
      label: optionLabel.trim(),
      label_ar: optionLabelAr.trim() || null,
      sort_order: Number(optionSortOrder) || 0,
      is_active: optionActive,
    };
    try {
      if (editingOptionId) {
        await ritualQuizApi.updateOption(editingOptionId, payload);
      } else {
        await ritualQuizApi.createOption(optionQuestionId, {
          ...payload,
          is_active: true,
        });
      }
      resetOptionForm();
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
      if (editingQuestionId === id) resetQuestionForm();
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
      if (editingOptionId === id) resetOptionForm();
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

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl bg-paper px-5 py-4 ring-1 ring-border">
          <p className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
            Questions
          </p>
          <p className="mt-2 font-display text-3xl tabular-nums">{questions.length}</p>
        </div>
        <div className="rounded-xl bg-paper px-5 py-4 ring-1 ring-border">
          <p className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
            Active
          </p>
          <p className="mt-2 font-display text-3xl tabular-nums">{activeQuestionCount}</p>
        </div>
        <div className="rounded-xl bg-paper px-5 py-4 ring-1 ring-border">
          <p className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
            Options
          </p>
          <p className="mt-2 font-display text-3xl tabular-nums">{optionCount}</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <form
          id="quiz-question-form"
          onSubmit={saveQuestion}
          className={`space-y-4 rounded-xl bg-paper p-6 ring-1 ${
            editingQuestionId ? "ring-olive/40" : "ring-border"
          }`}
        >
          <div>
            <h2 className="font-display text-2xl">
              {editingQuestionId ? `Edit question #${editingQuestionId}` : "New question"}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {editingQuestionId
                ? "Update the copy, sort order, or restore an archived question."
                : "Add the next question in the storefront ritual quiz."}
            </p>
          </div>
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
              <Input className="mt-2" dir="rtl" value={questionAr} onChange={(e) => setQuestionAr(e.target.value)} />
            </label>
            {editingQuestionId ? (
              <label className="flex items-center gap-2 text-sm sm:col-span-3">
                <input
                  type="checkbox"
                  checked={questionActive}
                  onChange={(e) => setQuestionActive(e.target.checked)}
                />
                Active
              </label>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy}>
              {busy ? "Saving…" : editingQuestionId ? "Update question" : "Create question"}
            </Button>
            {editingQuestionId ? (
              <Button type="button" variant="outline" onClick={resetQuestionForm}>
                Cancel
              </Button>
            ) : null}
          </div>
        </form>

        <form
          id="quiz-option-form"
          onSubmit={saveOption}
          className={`space-y-4 rounded-xl bg-paper p-6 ring-1 ${
            editingOptionId ? "ring-olive/40" : "ring-border"
          }`}
        >
          <div>
            <h2 className="font-display text-2xl">
              {editingOptionId ? `Edit option #${editingOptionId}` : "Add option"}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {editingOptionId
                ? "Update this answer. The parent question stays locked while you edit."
                : "Attach an answer to a question, then map products below."}
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs uppercase tracking-[0.14em] text-muted-foreground sm:col-span-2">
              Question
              <SelectNative
                className="mt-2"
                required
                disabled={Boolean(editingOptionId)}
                value={optionQuestionId}
                onChange={(e) => setOptionQuestionId(e.target.value)}
              >
                <option value="">Select question</option>
                {questions.map((q) => (
                  <option key={String(q.id)} value={String(q.id)}>
                    {`#${String(q.id)} — ${String(q.question ?? "")}`}
                  </option>
                ))}
              </SelectNative>
            </label>
            <label className="text-xs uppercase tracking-[0.14em] text-muted-foreground">
              Label
              <Input className="mt-2" required value={optionLabel} onChange={(e) => setOptionLabel(e.target.value)} />
            </label>
            <label className="text-xs uppercase tracking-[0.14em] text-muted-foreground">
              Label (AR)
              <Input className="mt-2" dir="rtl" value={optionLabelAr} onChange={(e) => setOptionLabelAr(e.target.value)} />
            </label>
            <label className="text-xs uppercase tracking-[0.14em] text-muted-foreground">
              Sort
              <Input
                className="mt-2"
                type="number"
                min={0}
                value={optionSortOrder}
                onChange={(e) => setOptionSortOrder(e.target.value)}
              />
            </label>
            {editingOptionId ? (
              <label className="flex items-center gap-2 self-end text-sm">
                <input
                  type="checkbox"
                  checked={optionActive}
                  onChange={(e) => setOptionActive(e.target.checked)}
                />
                Active
              </label>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={optionBusy}>
              {optionBusy ? "Saving…" : editingOptionId ? "Update option" : "Create option"}
            </Button>
            {editingOptionId ? (
              <Button type="button" variant="outline" onClick={resetOptionForm}>
                Cancel
              </Button>
            ) : null}
          </div>
        </form>
      </div>

      <form
        id="quiz-products-form"
        onSubmit={syncOptionProducts}
        className={`space-y-4 rounded-xl bg-paper p-6 ring-1 ${
          syncOptionId ? "ring-olive/30" : "ring-border"
        }`}
      >
        <div>
          <h2 className="font-display text-2xl">Option products</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Choose an answer, then check the products to attach. Uncheck a product to remove it. Weight is 1–100 and decides how strongly that answer recommends the product.
          </p>
        </div>
        <label className="block text-xs uppercase tracking-[0.14em] text-muted-foreground">
          Option
          <SelectNative
            className="mt-2 normal-case tracking-normal"
            required
            value={syncOptionId}
            onChange={(e) => setSyncOptionId(e.target.value)}
          >
            <option value="">Select an option</option>
            {quizOptions.map((option) => (
              <option key={option.id} value={option.id}>
                {`${option.label}${option.inactive ? " (archived)" : ""}`}
              </option>
            ))}
          </SelectNative>
        </label>
        <ProductCheckboxSelect
          options={productOptions}
          selectedValues={attachedProducts.map((product) => String(product.product_id))}
          placeholder={syncOptionId ? "Select products" : "Select an option first"}
          disabled={!syncOptionId}
          searching={searchingProducts}
          onSearch={(query) => void loadProducts(query)}
          onToggle={setProductChecked}
          onToggleVisible={setVisibleProductsChecked}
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

      <section className="space-y-4">
        <div>
          <h2 className="font-display text-2xl">Quiz structure</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Each question lists its answers, recommended products, and weights.
          </p>
        </div>

        {questions.length === 0 && !loading ? (
          <div className="rounded-xl bg-paper px-6 py-10 text-center text-sm text-muted-foreground ring-1 ring-border">
            No quiz questions yet.
          </div>
        ) : (
          <div className="space-y-4">
            {questions.map((q) => {
              const qId = String(q.id);
              const questionInactive = q.is_active === false;
              const options = Array.isArray(q.options)
                ? sortRows(q.options as Record<string, unknown>[])
                : [];
              return (
                <article
                  key={qId}
                  className={`overflow-hidden rounded-xl bg-paper ring-1 ${
                    editingQuestionId === qId ? "ring-olive/40" : "ring-border"
                  } ${questionInactive ? "opacity-80" : ""}`}
                >
                  <div className="flex flex-col gap-4 border-b border-border px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
                          Question {qId}
                        </span>
                        <span className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
                          Sort {String(q.sort_order ?? 0)}
                        </span>
                        <Badge variant="secondary">
                          {questionInactive ? "Inactive" : "Active"}
                        </Badge>
                      </div>
                      <h3 className="mt-2 font-display text-2xl leading-tight text-ink">
                        {String(q.question ?? "—")}
                      </h3>
                      {String(q.question_ar ?? "").trim() ? (
                        <p className="mt-1 text-sm text-muted-foreground">
                          {String(q.question_ar)}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => startEditQuestion(q)}
                      >
                        Edit
                      </Button>
                      {questionInactive ? (
                        <span className="self-center text-xs text-muted-foreground">
                          Archived
                        </span>
                      ) : (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={archiveBusyKey === `q-${qId}`}
                          onClick={() => void archiveQuestion(q)}
                        >
                          {archiveBusyKey === `q-${qId}` ? "Archiving…" : "Archive"}
                        </Button>
                      )}
                    </div>
                  </div>

                  {options.length === 0 ? (
                    <p className="px-5 py-5 text-sm text-muted-foreground">No options yet.</p>
                  ) : (
                    <ul className="divide-y divide-border">
                      {options.map((o) => {
                        const oId = String(o.id);
                        const inactive = o.is_active === false;
                        const products = parseWeightedProducts(o.products);
                        return (
                          <li
                            key={oId}
                            className={`px-5 py-4 ${
                              editingOptionId === oId || syncOptionId === oId
                                ? "bg-sand/50"
                                : "bg-paper"
                            }`}
                          >
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p
                                    className={`text-sm font-medium ${
                                      inactive ? "text-muted-foreground" : "text-ink"
                                    }`}
                                  >
                                    {String(o.label ?? "")}
                                  </p>
                                  {inactive ? (
                                    <Badge variant="outline">Archived</Badge>
                                  ) : null}
                                  <span className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                                    Sort {String(o.sort_order ?? 0)}
                                  </span>
                                </div>
                                {String(o.label_ar ?? "").trim() ? (
                                  <p className="mt-1 text-xs text-muted-foreground">
                                    {String(o.label_ar)}
                                  </p>
                                ) : null}
                                {products.length > 0 ? (
                                  <div className="mt-3 flex flex-wrap gap-2">
                                    {products.map((product) => (
                                      <span
                                        key={product.product_id}
                                        className="inline-flex items-center gap-1.5 rounded-full bg-cream px-2.5 py-1 text-xs text-ink ring-1 ring-border"
                                      >
                                        {product.name}
                                        <span className="tabular-nums text-muted-foreground">
                                          · {product.weight}
                                        </span>
                                      </span>
                                    ))}
                                  </div>
                                ) : (
                                  <p className="mt-2 text-xs text-muted-foreground">
                                    No products attached.
                                  </p>
                                )}
                              </div>
                              <div className="flex shrink-0 flex-wrap gap-2">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => startManageProducts(oId)}
                                >
                                  Products
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => startEditOption(q, o)}
                                >
                                  Edit
                                </Button>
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
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
