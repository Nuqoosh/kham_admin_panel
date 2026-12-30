import { apiFormRequest, apiRequest } from "./client";
import type { HomepageSectionInput, HomepageSectionType, ListParams } from "./types";

function imageForm(image: File): FormData {
  const form = new FormData();
  form.append("image", image);
  return form;
}

export const homepageApi = {
  list(params?: ListParams & { type?: HomepageSectionType }) {
    return apiRequest<unknown[]>("/homepage/sections", { query: params });
  },

  create(payload: HomepageSectionInput) {
    return apiRequest<unknown>("/homepage/sections", {
      method: "POST",
      body: payload,
    });
  },

  update(sectionId: number | string, payload: Partial<HomepageSectionInput>) {
    return apiRequest<unknown>(`/homepage/sections/${sectionId}`, {
      method: "PATCH",
      body: payload,
    });
  },

  remove(sectionId: number | string) {
    return apiRequest<null>(`/homepage/sections/${sectionId}`, {
      method: "DELETE",
    });
  },

  uploadHeroImage(image: File) {
    return apiFormRequest<unknown>("/homepage/images", {
      formData: imageForm(image),
    });
  },

  deleteHeroImage(imageUrl: string) {
    return apiRequest<null>("/homepage/images", {
      method: "DELETE",
      body: { image_url: imageUrl },
    });
  },

  uploadParallaxImage(image: File) {
    return apiFormRequest<unknown>("/homepage/parallax/images", {
      formData: imageForm(image),
    });
  },

  deleteParallaxImage(imageUrl: string) {
    return apiRequest<null>("/homepage/parallax/images", {
      method: "DELETE",
      body: { image_url: imageUrl },
    });
  },

  uploadSectionImage(sectionId: number | string, image: File) {
    return apiFormRequest<unknown>(`/homepage/sections/${sectionId}/image`, {
      formData: imageForm(image),
    });
  },

  removeSectionImage(sectionId: number | string) {
    return apiRequest<unknown>(`/homepage/sections/${sectionId}/image`, {
      method: "DELETE",
    });
  },
};
