export const CMS_IMAGE_ACCEPT = "image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp";
export const CMS_IMAGE_MAX_BYTES = 8 * 1024 * 1024;

export function cmsImageFileError(file: File): string | null {
  const typeOk =
    ["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    /\.(jpe?g|png|webp)$/i.test(file.name);
  if (!typeOk) return "Use a JPG, PNG, or WebP image.";
  if (file.size > CMS_IMAGE_MAX_BYTES) return "Images must be 8 MB or smaller.";
  return null;
}

export function cmsUploadedImageUrl(data: unknown): string {
  if (!data || typeof data !== "object") {
    throw new Error("The image upload did not return a URL.");
  }
  const url = String((data as Record<string, unknown>).image_url ?? "").trim();
  if (!url) throw new Error("The image upload did not return a URL.");
  return url;
}

export function cmsResourceId(data: unknown): string | null {
  if (!data || typeof data !== "object") return null;
  const id = (data as Record<string, unknown>).id;
  return id == null || id === "" ? null : String(id);
}

export function isManagedCmsImage(url: string, folders: string[]): boolean {
  try {
    const path = new URL(url).pathname;
    return folders.some((folder) => path.includes(`/storage/${folder}`));
  } catch {
    return url.includes("/storage/");
  }
}
