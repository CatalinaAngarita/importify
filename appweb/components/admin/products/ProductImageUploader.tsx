"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { ApiProductImage } from "@/types/api";

const MAX_SIZE = 10 * 1024 * 1024;
const ACCEPTED_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp"];

interface ProductImageUploaderProps {
  existingImages: ApiProductImage[];
  pendingFiles: File[];
  onPendingFilesChange: (files: File[]) => void;
  onRemoveExisting: (imageId: string) => void;
  onSetPrimary: (imageId: string) => void;
  disabled?: boolean;
  imagesBusy?: boolean;
}

export function ProductImageUploader({
  existingImages,
  pendingFiles,
  onPendingFilesChange,
  onRemoveExisting,
  onSetPrimary,
  disabled = false,
  imagesBusy = false,
}: ProductImageUploaderProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previews, setPreviews] = useState<string[]>([]);

  useEffect(() => {
    const urls = pendingFiles.map((file) => URL.createObjectURL(file));
    setPreviews(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [pendingFiles]);

  function addFiles(files: FileList | File[]) {
    setError(null);
    const accepted: File[] = [];
    Array.from(files).forEach((file) => {
      if (!ACCEPTED_TYPES.includes(file.type)) {
        setError("Solo se permiten imágenes JPG, PNG o WebP.");
        return;
      }
      if (file.size > MAX_SIZE) {
        setError("Cada imagen debe pesar máximo 10 MB.");
        return;
      }
      accepted.push(file);
    });
    if (accepted.length > 0) onPendingFilesChange([...pendingFiles, ...accepted]);
  }

  function handleDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    if (disabled) return;
    addFiles(event.dataTransfer.files);
  }

  function removePending(index: number) {
    onPendingFilesChange(pendingFiles.filter((_, fileIndex) => fileIndex !== index));
  }

  return (
    <div className="product-image-uploader">
      <div
        className={`product-dropzone${dragging ? " is-dragging" : ""}`}
        onDragOver={(event) => {
          event.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        onClick={() => !disabled && inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(event) => {
          if (disabled) return;
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            inputRef.current?.click();
          }
        }}
      >
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept={ACCEPTED_TYPES.join(",")}
          multiple
          className="sr-only"
          disabled={disabled}
          onClick={(event) => event.stopPropagation()}
          onChange={(event) => {
            if (event.target.files) addFiles(event.target.files);
            event.target.value = "";
          }}
        />
        <span className="product-dropzone-icon" aria-hidden="true">
          +
        </span>
        <strong>Selecciona o arrastra imágenes</strong>
        <span className="muted">JPG, PNG o WebP · máximo 10 MB por imagen</span>
      </div>

      {error && <p className="form-error">{error}</p>}

      {(existingImages.length > 0 || pendingFiles.length > 0) && (
        <div className="product-image-grid">
          {existingImages.map((image) => {
            const src = image.processedImage || image.image;
            return (
              <div className="product-image-card" key={image.id}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt={image.altText ?? ""} />
                {image.isPrimary && (
                  <span className="product-image-badge">Principal</span>
                )}
                <div className="product-image-actions">
                  {!image.isPrimary && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={disabled || imagesBusy}
                      onClick={() => onSetPrimary(image.id)}
                    >
                      Principal
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm btn-danger"
                    disabled={disabled || imagesBusy}
                    onClick={() => onRemoveExisting(image.id)}
                  >
                    Eliminar
                  </button>
                </div>
              </div>
            );
          })}

          {pendingFiles.map((file, index) => (
            <div className="product-image-card is-pending" key={`${file.name}-${index}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={previews[index]} alt={file.name} />
              <span className="product-image-badge is-pending">Nueva</span>
              <div className="product-image-actions">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm btn-danger"
                  disabled={disabled}
                  onClick={() => removePending(index)}
                >
                  Quitar
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {pendingFiles.length > 0 && (
        <p className="field-hint">
          Las imágenes nuevas se subirán automáticamente al guardar el producto.
        </p>
      )}
    </div>
  );
}
