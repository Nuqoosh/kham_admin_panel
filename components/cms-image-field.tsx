"use client";

import { useEffect, useState } from "react";
import { CMS_IMAGE_ACCEPT } from "@/lib/cms-image";
import { resolveMediaUrl } from "@/lib/media";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function CmsImageField({
  id,
  label,
  imageUrl,
  file,
  required,
  disabled,
  hint,
  resetKey,
  onFile,
  onUrlChange,
  onRemove,
}: {
  id: string;
  label: string;
  imageUrl: string;
  file: File | null;
  required?: boolean;
  disabled?: boolean;
  hint?: string;
  resetKey?: string | number;
  onFile: (file: File | null) => void;
  onUrlChange?: (url: string) => void;
  onRemove?: () => void;
}) {
  const [preview, setPreview] = useState<string | null>(null);

  useEffect(() => {
    if (!file) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const current = preview || resolveMediaUrl(imageUrl) || "";

  return (
    <div className="space-y-3">
      <p className="text-xs uppercase tracking-[0.14em] text-muted-foreground">
        {label}
      </p>
      {current ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={current}
          alt=""
          className="h-28 w-44 rounded-xl object-cover ring-1 ring-border"
        />
      ) : (
        <p className="text-sm text-muted-foreground">No image yet.</p>
      )}
      <Input
        key={`${id}-${resetKey ?? ""}`}
        id={id}
        type="file"
        accept={CMS_IMAGE_ACCEPT}
        disabled={disabled}
        onChange={(e) => onFile(e.target.files?.[0] ?? null)}
      />
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      {onUrlChange ? (
        <Input
          value={imageUrl}
          disabled={disabled}
          required={required && !file && !imageUrl.trim()}
          placeholder="Or paste an image URL"
          onChange={(e) => onUrlChange(e.target.value)}
        />
      ) : null}
      {onRemove && (imageUrl || file) ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          onClick={onRemove}
        >
          Remove image
        </Button>
      ) : null}
    </div>
  );
}
