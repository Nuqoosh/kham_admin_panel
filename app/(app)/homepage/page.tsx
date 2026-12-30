"use client";

import { useMemo, useState } from "react";
import {
  catalogApi,
  homepageApi,
  type HomepageHeroSlideInput,
  type HomepageSectionInput,
  type HomepageSectionType,
} from "@/lib/api";
import {
  cmsImageFileError,
  cmsResourceId,
  cmsUploadedImageUrl,
  isManagedCmsImage,
} from "@/lib/cms-image";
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
import { SelectNative } from "@/components/ui/select-native";
import { SearchableMultiSelect } from "@/components/ui/searchable-multi-select";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const PER_PAGE = 20;
const TYPES: HomepageSectionType[] = [
  "hero",
  "build_your_routine",
  "parallax",
  "banner",
  "featured",
  "promotion",
  "editorial",
  "custom",
];

const TYPE_LABELS: Record<HomepageSectionType, string> = {
  hero: "Hero",
  build_your_routine: "Build your routine",
  parallax: "Parallax",
  banner: "Banner",
  featured: "Featured",
  promotion: "Promotion",
  editorial: "Editorial",
  custom: "Custom",
};

type SlideDraft = {
  heading_en: string;
  heading_ar: string;
  subheading_en: string;
  subheading_ar: string;
  button_text_en: string;
  button_text_ar: string;
  button_url: string;
  background_image_url: string;
  is_published: boolean;
};

type FormState = {
  key: string;
  type: HomepageSectionType;
  title_en: string;
  title_ar: string;
  subtitle_en: string;
  subtitle_ar: string;
  image_url: string;
  link_url: string;
  sort_order: string;
  is_published: boolean;
  slides: SlideDraft[];
  categoryIds: string[];
  body_en: string;
  body_ar: string;
  preservedContent: Record<string, unknown> | null;
};

const emptySlide = (): SlideDraft => ({
  heading_en: "",
  heading_ar: "",
  subheading_en: "",
  subheading_ar: "",
  button_text_en: "",
  button_text_ar: "",
  button_url: "",
  background_image_url: "",
  is_published: true,
});

const emptyForm = (): FormState => ({
  key: "",
  type: "hero",
  title_en: "",
  title_ar: "",
  subtitle_en: "",
  subtitle_ar: "",
  image_url: "",
  link_url: "",
  sort_order: "0",
  is_published: true,
  slides: [emptySlide()],
  categoryIds: [],
  body_en: "",
  body_ar: "",
  preservedContent: null,
});

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function textValue(value: unknown): string {
  return value == null ? "" : String(value);
}

function parseSlides(content: Record<string, unknown> | null): SlideDraft[] {
  const raw = Array.isArray(content?.slides) ? content.slides : [];
  const slides = raw
    .map((item) => asRecord(item))
    .filter((item): item is Record<string, unknown> => Boolean(item))
    .sort(
      (a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0),
    )
    .map((slide) => ({
      heading_en: textValue(slide.heading_en),
      heading_ar: textValue(slide.heading_ar),
      subheading_en: textValue(slide.subheading_en),
      subheading_ar: textValue(slide.subheading_ar),
      button_text_en: textValue(slide.button_text_en),
      button_text_ar: textValue(slide.button_text_ar),
      button_url: textValue(slide.button_url),
      background_image_url: textValue(slide.background_image_url),
      is_published: slide.is_published !== false,
    }));
  return slides.length > 0 ? slides : [emptySlide()];
}

function parseCategoryIds(content: Record<string, unknown> | null): string[] {
  if (!Array.isArray(content?.category_ids)) return [];
  return content.category_ids
    .map((id) => Number(id))
    .filter((id) => Number.isFinite(id) && id > 0)
    .map(String);
}

function contentSummary(row: Record<string, unknown>): string {
  const type = String(row.type ?? "");
  const content = asRecord(row.content);
  if (type === "hero") {
    const count = Array.isArray(content?.slides) ? content.slides.length : 0;
    return count === 1 ? "1 slide" : `${count} slides`;
  }
  if (type === "build_your_routine") {
    const count = Array.isArray(content?.category_ids)
      ? content.category_ids.length
      : 0;
    return count === 1 ? "1 category" : `${count} categories`;
  }
  if (type === "parallax") {
    const body = textValue(content?.body_en).trim();
    return body ? body.slice(0, 48) + (body.length > 48 ? "…" : "") : "No body";
  }
  return "—";
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function moveItem<T>(items: T[], index: number, direction: -1 | 1): T[] {
  const nextIndex = index + direction;
  if (nextIndex < 0 || nextIndex >= items.length) return items;
  const copy = [...items];
  const [removed] = copy.splice(index, 1);
  if (removed === undefined) return items;
  copy.splice(nextIndex, 0, removed);
  return copy;
}

function flattenActiveCategories(
  tree: Record<string, unknown>[],
  parentPath: string[] = [],
): Array<{ id: number; label: string }> {
  const rows: Array<{ id: number; label: string }> = [];
  for (const node of tree) {
    const id = Number(node.id);
    const name = String(node.name ?? id);
    const path = [...parentPath, name];
    const children = Array.isArray(node.children)
      ? (node.children as Record<string, unknown>[])
      : [];
    if (Number.isFinite(id) && node.is_active !== false) {
      rows.push({ id, label: path.join(" / ") });
    }
    if (children.length > 0) {
      rows.push(...flattenActiveCategories(children, path));
    }
  }
  return rows;
}

export default function HomepagePage() {
  const [page, setPage] = useState(1);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [sectionImage, setSectionImage] = useState<File | null>(null);
  const [slideImages, setSlideImages] = useState<(File | null)[]>([null]);
  const [imageFieldKey, setImageFieldKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const { data, meta, loading, error: loadError, reload } = useApi(
    () => homepageApi.list({ page, per_page: PER_PAGE }),
    [page],
  );
  const categories = useApi(() => catalogApi.categories({ tree: true }), []);
  const items = unwrapList(data);
  const pagination = parsePagination(meta, data, PER_PAGE);
  const categoryOptions = useMemo(
    () =>
      flattenActiveCategories(unwrapList(categories.data)).map((row) => ({
        value: String(row.id),
        label: row.label,
      })),
    [categories.data],
  );
  const categoryLabel = useMemo(() => {
    const map = new Map(categoryOptions.map((row) => [row.value, row.label]));
    return (id: string) => map.get(id) ?? `Category #${id}`;
  }, [categoryOptions]);

  function startCreate() {
    setEditingId(null);
    setForm(emptyForm());
    setSectionImage(null);
    setSlideImages([null]);
    setImageFieldKey((key) => key + 1);
    setError(null);
    setFieldErrors({});
  }

  function startEdit(row: Record<string, unknown>) {
    const type = (String(row.type ?? "hero") as HomepageSectionType) || "hero";
    const content = asRecord(row.content);
    setEditingId(String(row.id));
    setForm({
      key: String(row.key ?? ""),
      type: TYPES.includes(type) ? type : "custom",
      title_en: String(row.title_en ?? row.title ?? ""),
      title_ar: String(row.title_ar ?? ""),
      subtitle_en: String(row.subtitle_en ?? row.subtitle ?? ""),
      subtitle_ar: String(row.subtitle_ar ?? ""),
      image_url: String(row.image_url ?? ""),
      link_url: String(row.link_url ?? ""),
      sort_order: String(row.sort_order ?? 0),
      is_published: Boolean(row.is_published),
      slides: type === "hero" ? parseSlides(content) : [emptySlide()],
      categoryIds: type === "build_your_routine" ? parseCategoryIds(content) : [],
      body_en: type === "parallax" ? textValue(content?.body_en) : "",
      body_ar: type === "parallax" ? textValue(content?.body_ar) : "",
      preservedContent: content,
    });
    setSectionImage(null);
    setSlideImages(
      type === "hero"
        ? parseSlides(content).map(() => null)
        : [null],
    );
    setImageFieldKey((key) => key + 1);
    setError(null);
    setFieldErrors({});
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function updateSlide(index: number, patch: Partial<SlideDraft>) {
    setForm((current) => ({
      ...current,
      slides: current.slides.map((slide, i) =>
        i === index ? { ...slide, ...patch } : slide,
      ),
    }));
  }

  function validateForm(): string | null {
    if (!form.title_en.trim()) return "Title (EN) is required.";
    if (form.type === "hero") {
      if (form.slides.length === 0) {
        return "Add at least one hero slide.";
      }
      for (const [index, slide] of form.slides.entries()) {
        if (!slide.heading_en.trim()) {
          return `Slide ${index + 1} needs an English heading.`;
        }
        if (!slideImages[index] && !isHttpUrl(slide.background_image_url.trim())) {
          return `Slide ${index + 1} needs an uploaded background image or a full http(s) image URL.`;
        }
        if (slideImages[index]) {
          const fileError = cmsImageFileError(slideImages[index]!);
          if (fileError) return `Slide ${index + 1}: ${fileError}`;
        }
      }
    }
    if (form.type === "build_your_routine" && form.categoryIds.length === 0) {
      return "Choose at least one active category for Build your routine.";
    }
    if (form.type === "parallax") {
      if (!sectionImage && !isHttpUrl(form.image_url.trim())) {
        return "Parallax needs an uploaded background image or a full http(s) image URL.";
      }
      if (!form.body_en.trim()) return "Parallax body (EN) is required.";
    }
    if (sectionImage) {
      const fileError = cmsImageFileError(sectionImage);
      if (fileError) return fileError;
    }
    return null;
  }

  function buildContent(): Record<string, unknown> | null | undefined {
    if (form.type === "hero") {
      const slides: HomepageHeroSlideInput[] = form.slides.map(
        (slide, index) => ({
          heading_en: slide.heading_en.trim(),
          heading_ar: slide.heading_ar.trim() || null,
          subheading_en: slide.subheading_en.trim() || null,
          subheading_ar: slide.subheading_ar.trim() || null,
          button_text_en: slide.button_text_en.trim() || null,
          button_text_ar: slide.button_text_ar.trim() || null,
          button_url: slide.button_url.trim() || null,
          background_image_url: slide.background_image_url.trim(),
          sort_order: index,
          is_published: slide.is_published,
        }),
      );
      return { slides };
    }
    if (form.type === "build_your_routine") {
      return { category_ids: form.categoryIds.map(Number) };
    }
    if (form.type === "parallax") {
      return {
        body_en: form.body_en.trim(),
        body_ar: form.body_ar.trim() || null,
      };
    }
    return form.preservedContent ?? undefined;
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const localError = validateForm();
    if (localError) {
      setError(localError);
      setFieldErrors({});
      return;
    }
    setBusy(true);
    setError(null);
    setFieldErrors({});
    try {
      let slides = form.slides;
      if (form.type === "hero") {
        slides = await Promise.all(
          form.slides.map(async (slide, index) => {
            const file = slideImages[index];
            if (!file) return slide;
            const uploaded = await homepageApi.uploadHeroImage(file);
            return {
              ...slide,
              background_image_url: cmsUploadedImageUrl(uploaded.data),
            };
          }),
        );
      }

      let imageUrl = form.image_url.trim();
      if (form.type === "parallax" && sectionImage && !editingId) {
        const uploaded = await homepageApi.uploadParallaxImage(sectionImage);
        imageUrl = cmsUploadedImageUrl(uploaded.data);
      }

      const payload: HomepageSectionInput = {
        key: form.key.trim() || slugify(form.title_en),
        type: form.type,
        title_en: form.title_en.trim(),
        title_ar: form.title_ar.trim() || null,
        subtitle_en: form.subtitle_en.trim() || null,
        subtitle_ar: form.subtitle_ar.trim() || null,
        image_url: imageUrl || null,
        link_url: form.link_url.trim() || null,
        sort_order: Number(form.sort_order) || 0,
        is_published: form.is_published,
      };
      const content =
        form.type === "hero"
          ? {
              slides: slides.map((slide, index) => ({
                heading_en: slide.heading_en.trim(),
                heading_ar: slide.heading_ar.trim() || null,
                subheading_en: slide.subheading_en.trim() || null,
                subheading_ar: slide.subheading_ar.trim() || null,
                button_text_en: slide.button_text_en.trim() || null,
                button_text_ar: slide.button_text_ar.trim() || null,
                button_url: slide.button_url.trim() || null,
                background_image_url: slide.background_image_url.trim(),
                sort_order: index,
                is_published: slide.is_published,
              })),
            }
          : buildContent();
      if (content !== undefined) payload.content = content;

      let sectionId = editingId;
      if (editingId) await homepageApi.update(editingId, payload);
      else {
        const created = await homepageApi.create(payload);
        sectionId = cmsResourceId(created.data);
      }

      if (sectionImage && sectionId && !(form.type === "parallax" && !editingId)) {
        await homepageApi.uploadSectionImage(sectionId, sectionImage);
      }

      startCreate();
      reload();
    } catch (err) {
      setError(getFormErrorMessage(err));
      setFieldErrors(getFieldErrors(err));
    } finally {
      setBusy(false);
    }
  }

  async function removeSectionImage() {
    if (!editingId) {
      setSectionImage(null);
      setForm((f) => ({ ...f, image_url: "" }));
      return;
    }
    if (!confirm("Remove this section image?")) return;
    setBusy(true);
    setError(null);
    try {
      await homepageApi.removeSectionImage(editingId);
      setSectionImage(null);
      setForm((f) => ({ ...f, image_url: "" }));
      reload();
    } catch (err) {
      setError(getFormErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function removeSlideImage(index: number) {
    const currentUrl = form.slides[index]?.background_image_url.trim() ?? "";
    if (
      currentUrl &&
      isManagedCmsImage(currentUrl, ["homepage/hero-slides/"]) &&
      !confirm("Remove this uploaded slide image?")
    ) {
      return;
    }
    if (currentUrl && isManagedCmsImage(currentUrl, ["homepage/hero-slides/"])) {
      try {
        await homepageApi.deleteHeroImage(currentUrl);
      } catch {
        // Keep the slide editable even if the file was already gone.
      }
    }
    setSlideImages((files) => files.map((file, i) => (i === index ? null : file)));
    updateSlide(index, { background_image_url: "" });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="CMS"
        title="Homepage"
        description="Hero slides, routine categories, parallax, and the other published homepage sections."
        actions={
          <Button type="button" variant="outline" className="bg-paper" onClick={reload}>
            Refresh
          </Button>
        }
      />

      <form
        onSubmit={onSubmit}
        className="space-y-5 rounded-xl bg-paper p-6 ring-1 ring-border"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-2xl">
            {editingId ? `Edit section #${editingId}` : "New section"}
          </h2>
          {editingId ? (
            <Button type="button" variant="outline" onClick={startCreate}>
              Cancel edit
            </Button>
          ) : null}
        </div>
        <FormAlert error={error} fieldErrors={fieldErrors} />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Key">
            <Input
              value={form.key}
              onChange={(e) => setForm((f) => ({ ...f, key: e.target.value }))}
              placeholder="hero-main"
              required={!editingId}
            />
          </Field>
          <Field label="Type">
            <SelectNative
              value={form.type}
              onChange={(e) => {
                const type = e.target.value as HomepageSectionType;
                setForm((f) => ({
                  ...f,
                  type,
                  slides:
                    type === "hero" && f.slides.length === 0
                      ? [emptySlide()]
                      : f.slides,
                }));
                setSectionImage(null);
                setSlideImages((files) =>
                  type === "hero"
                    ? (form.slides.length > 0 ? form.slides : [emptySlide()]).map(
                        (_, index) => files[index] ?? null,
                      )
                    : [null],
                );
              }}
            >
              {TYPES.map((t) => (
                <option key={t} value={t}>
                  {TYPE_LABELS[t]}
                </option>
              ))}
            </SelectNative>
          </Field>
          <Field label="Sort order">
            <Input
              type="number"
              min={0}
              value={form.sort_order}
              onChange={(e) =>
                setForm((f) => ({ ...f, sort_order: e.target.value }))
              }
            />
          </Field>
          <Field label="Title (EN)">
            <Input
              required
              value={form.title_en}
              onChange={(e) =>
                setForm((f) => ({ ...f, title_en: e.target.value }))
              }
            />
          </Field>
          <Field label="Title (AR)">
            <Input
              value={form.title_ar}
              onChange={(e) =>
                setForm((f) => ({ ...f, title_ar: e.target.value }))
              }
            />
          </Field>
          <Field label="Subtitle (EN)">
            <Input
              value={form.subtitle_en}
              onChange={(e) =>
                setForm((f) => ({ ...f, subtitle_en: e.target.value }))
              }
            />
          </Field>
          <Field label="Subtitle (AR)">
            <Input
              value={form.subtitle_ar}
              onChange={(e) =>
                setForm((f) => ({ ...f, subtitle_ar: e.target.value }))
              }
            />
          </Field>
          {form.type !== "hero" ? (
            <div className="sm:col-span-2 lg:col-span-3">
              <CmsImageField
                id="section-image"
                label={
                  form.type === "parallax" ? "Background image" : "Section image"
                }
                imageUrl={form.image_url}
                file={sectionImage}
                required={form.type === "parallax"}
                disabled={busy}
                hint="JPG, PNG, or WebP up to 8 MB."
                resetKey={imageFieldKey}
                onFile={setSectionImage}
                onUrlChange={(image_url) =>
                  setForm((f) => ({ ...f, image_url }))
                }
                onRemove={
                  form.type === "parallax" ? undefined : () => void removeSectionImage()
                }
              />
            </div>
          ) : null}
          <Field label="Link URL">
            <Input
              value={form.link_url}
              onChange={(e) =>
                setForm((f) => ({ ...f, link_url: e.target.value }))
              }
              placeholder="/shop or https://..."
            />
          </Field>
          <label className="flex items-center gap-2 self-end text-sm">
            <input
              type="checkbox"
              checked={form.is_published}
              onChange={(e) =>
                setForm((f) => ({ ...f, is_published: e.target.checked }))
              }
            />
            Published
          </label>
        </div>

        {form.type === "hero" ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-xl">Hero slides</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  Each slide needs an English heading and a background image.
                  Order here is the storefront order.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setForm((f) => ({ ...f, slides: [...f.slides, emptySlide()] }));
                  setSlideImages((files) => [...files, null]);
                }}
              >
                Add slide
              </Button>
            </div>
            {form.slides.map((slide, index) => (
              <div
                key={index}
                className="space-y-3 rounded-xl bg-cream/40 p-4 ring-1 ring-border/70"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium text-ink">
                    Slide {index + 1}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={index === 0}
                      onClick={() => {
                        setForm((f) => ({
                          ...f,
                          slides: moveItem(f.slides, index, -1),
                        }));
                        setSlideImages((files) => moveItem(files, index, -1));
                      }}
                    >
                      Up
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={index === form.slides.length - 1}
                      onClick={() => {
                        setForm((f) => ({
                          ...f,
                          slides: moveItem(f.slides, index, 1),
                        }));
                        setSlideImages((files) => moveItem(files, index, 1));
                      }}
                    >
                      Down
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={form.slides.length <= 1}
                      onClick={() => {
                        setForm((f) => ({
                          ...f,
                          slides: f.slides.filter((_, i) => i !== index),
                        }));
                        setSlideImages((files) =>
                          files.filter((_, i) => i !== index),
                        );
                      }}
                    >
                      Remove
                    </Button>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Heading (EN)">
                    <Input
                      required
                      value={slide.heading_en}
                      onChange={(e) =>
                        updateSlide(index, { heading_en: e.target.value })
                      }
                    />
                  </Field>
                  <Field label="Heading (AR)">
                    <Input
                      value={slide.heading_ar}
                      onChange={(e) =>
                        updateSlide(index, { heading_ar: e.target.value })
                      }
                    />
                  </Field>
                  <Field label="Subheading (EN)">
                    <Textarea
                      rows={3}
                      value={slide.subheading_en}
                      onChange={(e) =>
                        updateSlide(index, { subheading_en: e.target.value })
                      }
                    />
                  </Field>
                  <Field label="Subheading (AR)">
                    <Textarea
                      rows={3}
                      value={slide.subheading_ar}
                      onChange={(e) =>
                        updateSlide(index, { subheading_ar: e.target.value })
                      }
                    />
                  </Field>
                  <Field label="Button text (EN)">
                    <Input
                      value={slide.button_text_en}
                      onChange={(e) =>
                        updateSlide(index, { button_text_en: e.target.value })
                      }
                    />
                  </Field>
                  <Field label="Button text (AR)">
                    <Input
                      value={slide.button_text_ar}
                      onChange={(e) =>
                        updateSlide(index, { button_text_ar: e.target.value })
                      }
                    />
                  </Field>
                  <Field label="Button URL">
                    <Input
                      value={slide.button_url}
                      onChange={(e) =>
                        updateSlide(index, { button_url: e.target.value })
                      }
                      placeholder="/shop or https://..."
                    />
                  </Field>
                </div>
                <CmsImageField
                  id={`slide-image-${index}`}
                  label="Background image"
                  imageUrl={slide.background_image_url}
                  file={slideImages[index] ?? null}
                  required
                  disabled={busy}
                  hint="JPG, PNG, or WebP up to 8 MB."
                  resetKey={`${imageFieldKey}-${index}`}
                  onFile={(file) =>
                    setSlideImages((files) =>
                      files.map((current, i) => (i === index ? file : current)),
                    )
                  }
                  onUrlChange={(background_image_url) =>
                    updateSlide(index, { background_image_url })
                  }
                  onRemove={() => void removeSlideImage(index)}
                />
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={slide.is_published}
                    onChange={(e) =>
                      updateSlide(index, { is_published: e.target.checked })
                    }
                  />
                  Slide published
                </label>
              </div>
            ))}
          </div>
        ) : null}

        {form.type === "build_your_routine" ? (
          <div className="space-y-3">
            <div>
              <h3 className="font-display text-xl">Routine categories</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Choose active categories. The numbered list is the storefront
                order.
              </p>
            </div>
            {categories.loading ? (
              <p className="text-sm text-muted-foreground">Loading categories…</p>
            ) : null}
            {categories.error ? (
              <p className="text-sm text-destructive">{categories.error}</p>
            ) : null}
            <SearchableMultiSelect
              values={form.categoryIds}
              onChange={(categoryIds) =>
                setForm((f) => ({ ...f, categoryIds }))
              }
              options={categoryOptions}
              placeholder="Select categories"
              searchPlaceholder="Search categories…"
              emptyMessage="No active categories found."
            />
            {form.categoryIds.length > 0 ? (
              <ol className="space-y-2">
                {form.categoryIds.map((id, index) => (
                  <li
                    key={id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-cream/40 px-3 py-2 ring-1 ring-border/70"
                  >
                    <span className="text-sm text-ink">
                      {index + 1}. {categoryLabel(id)}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={index === 0}
                        onClick={() =>
                          setForm((f) => ({
                            ...f,
                            categoryIds: moveItem(f.categoryIds, index, -1),
                          }))
                        }
                      >
                        Up
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={index === form.categoryIds.length - 1}
                        onClick={() =>
                          setForm((f) => ({
                            ...f,
                            categoryIds: moveItem(f.categoryIds, index, 1),
                          }))
                        }
                      >
                        Down
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setForm((f) => ({
                            ...f,
                            categoryIds: f.categoryIds.filter(
                              (value) => value !== id,
                            ),
                          }))
                        }
                      >
                        Remove
                      </Button>
                    </div>
                  </li>
                ))}
              </ol>
            ) : null}
          </div>
        ) : null}

        {form.type === "parallax" ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Body (EN)">
              <Textarea
                required
                rows={5}
                value={form.body_en}
                onChange={(e) =>
                  setForm((f) => ({ ...f, body_en: e.target.value }))
                }
              />
            </Field>
            <Field label="Body (AR)">
              <Textarea
                rows={5}
                value={form.body_ar}
                onChange={(e) =>
                  setForm((f) => ({ ...f, body_ar: e.target.value }))
                }
              />
            </Field>
          </div>
        ) : null}

        <Button type="submit" disabled={busy}>
          {busy ? "Saving…" : editingId ? "Update section" : "Create section"}
        </Button>
      </form>

      {loading ? <p className="text-sm text-muted-foreground">Loading…</p> : null}
      {loadError ? <p className="text-sm text-destructive">{loadError}</p> : null}

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Key</TableHead>
            <TableHead>Type</TableHead>
            <TableHead>Title</TableHead>
            <TableHead>Content</TableHead>
            <TableHead>Sort</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.length === 0 && !loading ? (
            <TableRow>
              <TableCell colSpan={7} className="py-10 text-center text-muted-foreground">
                No homepage sections yet.
              </TableCell>
            </TableRow>
          ) : (
            items.map((row) => (
              <TableRow key={String(row.id)}>
                <TableCell className="font-medium">{String(row.key ?? "—")}</TableCell>
                <TableCell>
                  {TYPE_LABELS[String(row.type) as HomepageSectionType] ??
                    String(row.type ?? "—")}
                </TableCell>
                <TableCell>{String(row.title_en ?? row.title ?? "—")}</TableCell>
                <TableCell className="max-w-xs truncate text-sm text-muted-foreground">
                  {contentSummary(row)}
                </TableCell>
                <TableCell className="tabular-nums">{String(row.sort_order ?? 0)}</TableCell>
                <TableCell>
                  <Badge variant="secondary">
                    {row.is_published ? "Published" : "Draft"}
                  </Badge>
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={() => startEdit(row)}>
                      Edit
                    </Button>
                    <TableActions
                      confirmMessage={`Delete section "${String(row.key)}"?`}
                      onDelete={async () => {
                        await homepageApi.remove(String(row.id));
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

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-xs uppercase tracking-[0.14em] text-muted-foreground">
      {label}
      <div className="mt-2">{children}</div>
    </label>
  );
}
