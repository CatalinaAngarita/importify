"use client";

import { useState } from "react";
import Link from "next/link";
import type { ApiCategory, ApiProductImage } from "@/types/api";
import type { ProductFormValues } from "@/types/admin-product";
import { slugify } from "@/services/product-import.service";
import { ProductImageUploader } from "./ProductImageUploader";

interface ProductFormProps {
  categories: ApiCategory[];
  editingId: string | null;
  values: ProductFormValues;
  onChange: (values: ProductFormValues) => void;
  existingImages: ApiProductImage[];
  pendingFiles: File[];
  onPendingFilesChange: (files: File[]) => void;
  onRemoveExistingImage: (imageId: string) => void;
  onSetPrimaryImage: (imageId: string) => void;
  onSubmit: () => void;
  onCancel: () => void;
  busy: boolean;
  imagesBusy: boolean;
}

export function ProductForm({
  categories,
  editingId,
  values,
  onChange,
  existingImages,
  pendingFiles,
  onPendingFilesChange,
  onRemoveExistingImage,
  onSetPrimaryImage,
  onSubmit,
  onCancel,
  busy,
  imagesBusy,
}: ProductFormProps) {
  const [slugTouched, setSlugTouched] = useState(Boolean(editingId));

  function update<K extends keyof ProductFormValues>(key: K, value: ProductFormValues[K]) {
    onChange({ ...values, [key]: value });
  }

  function handleNameChange(name: string) {
    const next = { ...values, name };
    if (!slugTouched) next.slug = slugify(name);
    onChange(next);
  }

  return (
    <form
      id="product-form"
      className="product-form card"
      aria-busy={busy}
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <div className="product-form-header">
        <div>
          <h3>{editingId ? "Editar producto" : "Crear producto"}</h3>
          <p className="muted">
            {editingId
              ? "Actualiza la información y las imágenes del producto."
              : "Completa los datos básicos; la imagen se sube al guardar."}
          </p>
        </div>
        <span className={`status-badge ${editingId ? "status-warning" : "status-active"}`}>
          {editingId ? "Editando" : "Nuevo"}
        </span>
      </div>

      <div className={`product-form-layout${busy ? " is-busy" : ""}`}>
        <div className="product-form-fields">
          <section className="product-form-section">
            <h4>Información básica</h4>
            <div className="form-field">
              <label className="field-label" htmlFor="product-name">
                Nombre del producto
              </label>
              <input
                id="product-name"
                className="field-input"
                value={values.name}
                onChange={(event) => handleNameChange(event.target.value)}
                placeholder="Ej. Audífonos inalámbricos"
                maxLength={200}
                autoFocus={!editingId}
                required
              />
            </div>

            <div className="product-form-row">
              <div className="form-field">
                <label className="field-label" htmlFor="product-category">
                  Categoría
                </label>
                <select
                  id="product-category"
                  className="field-input"
                  value={values.categoryId}
                  onChange={(event) => update("categoryId", event.target.value)}
                  required
                >
                  <option value="">Selecciona una categoría</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                      {category.isActive ? "" : " (inactiva)"}
                    </option>
                  ))}
                </select>
                <p className="field-hint">
                  Solo categorías activas. Si el producto ya tenía una inactiva, se
                  mantiene para no perderla.
                </p>
                {categories.length === 0 && (
                  <p className="form-error">
                    No hay categorías activas.{" "}
                    <Link href="/admin/categories">Crea una categoría primero</Link>.
                  </p>
                )}
              </div>

              <div className="form-field">
                <label className="field-label" htmlFor="product-sku">
                  SKU
                </label>
                <input
                  id="product-sku"
                  className="field-input"
                  value={values.sku}
                  onChange={(event) => update("sku", event.target.value)}
                  placeholder="Ej. AUD-001"
                  maxLength={60}
                  required
                />
                <p className="field-hint">Código interno único para inventario.</p>
              </div>
            </div>

            <div className="form-field">
              <label className="field-label" htmlFor="product-short-description">
                Descripción corta
              </label>
              <textarea
                id="product-short-description"
                className="field-input field-textarea"
                value={values.shortDescription}
                onChange={(event) => update("shortDescription", event.target.value)}
                placeholder="Resumen breve que verá el cliente."
                maxLength={300}
                rows={3}
              />
              <p className="field-hint">{values.shortDescription.length}/300 caracteres.</p>
            </div>
          </section>

          <section className="product-form-section">
            <h4>Precio e inventario</h4>
            <div className="product-form-row product-form-row-3">
              <div className="form-field">
                <label className="field-label" htmlFor="product-price">
                  Precio de venta
                </label>
                <input
                  id="product-price"
                  className="field-input"
                  type="number"
                  min="0"
                  step="0.01"
                  value={values.price}
                  onChange={(event) => update("price", event.target.value)}
                  placeholder="45900"
                  required
                />
              </div>

              <div className="form-field">
                <label className="field-label" htmlFor="product-compare-price">
                  Precio anterior
                </label>
                <input
                  id="product-compare-price"
                  className="field-input"
                  type="number"
                  min="0"
                  step="0.01"
                  value={values.compareAtPrice}
                  onChange={(event) => update("compareAtPrice", event.target.value)}
                  placeholder="Opcional"
                />
                <p className="field-hint">Se muestra tachado si es mayor al precio actual.</p>
              </div>

              <div className="form-field">
                <label className="field-label" htmlFor="product-stock">
                  Stock inicial
                </label>
                <input
                  id="product-stock"
                  className="field-input"
                  type="number"
                  min="0"
                  step="1"
                  value={values.stock}
                  onChange={(event) => update("stock", event.target.value)}
                  required
                />
                <p className="field-hint">Los ajustes posteriores se registran en Inventario.</p>
              </div>
            </div>
          </section>

          <section className="product-form-section">
            <h4>Visibilidad en la tienda</h4>
            <div className="product-toggle-grid">
              <label className="product-toggle">
                <input
                  type="checkbox"
                  checked={values.isActive}
                  onChange={(event) => update("isActive", event.target.checked)}
                />
                <span>
                  <strong>Activo</strong>
                  <small>Visible para los clientes.</small>
                </span>
              </label>
              <label className="product-toggle">
                <input
                  type="checkbox"
                  checked={values.isFeatured}
                  onChange={(event) => update("isFeatured", event.target.checked)}
                />
                <span>
                  <strong>Destacado</strong>
                  <small>Aparece en la sección de destacados.</small>
                </span>
              </label>
              <label className="product-toggle">
                <input
                  type="checkbox"
                  checked={values.isBestSeller}
                  onChange={(event) => update("isBestSeller", event.target.checked)}
                />
                <span>
                  <strong>Más vendido</strong>
                  <small>Aparece en el carrusel de más vendidos.</small>
                </span>
              </label>
            </div>
          </section>

          <details className="product-advanced">
            <summary>Opciones avanzadas</summary>
            <div className="form-field">
              <label className="field-label" htmlFor="product-slug">
                Slug
              </label>
              <div className="product-slug-row">
                <input
                  id="product-slug"
                  className="field-input"
                  value={values.slug}
                  onChange={(event) => {
                    setSlugTouched(true);
                    update("slug", event.target.value);
                  }}
                  placeholder="se-genera-desde-el-nombre"
                  maxLength={220}
                  required
                />
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => {
                    setSlugTouched(false);
                    update("slug", slugify(values.name));
                  }}
                >
                  Regenerar
                </button>
              </div>
              <p className="field-hint">
                Se usa en la URL del producto. Normalmente no necesitas cambiarlo.
              </p>
            </div>
          </details>
        </div>

        <aside className="product-form-media">
          <h4>Imagen del producto</h4>
          <p className="muted">
            La primera imagen será la principal. Puedes agregar varias.
          </p>
          <ProductImageUploader
            existingImages={existingImages}
            pendingFiles={pendingFiles}
            onPendingFilesChange={onPendingFilesChange}
            onRemoveExisting={onRemoveExistingImage}
            onSetPrimary={onSetPrimaryImage}
            disabled={busy || imagesBusy}
            imagesBusy={imagesBusy}
          />
        </aside>
      </div>

      <div className="form-actions">
        <div className="product-form-actions">
          <button
            type="submit"
            className="btn btn-primary"
            disabled={busy || categories.length === 0}
          >
            {busy
              ? editingId
                ? "Guardando..."
                : "Creando..."
              : editingId
                ? "Guardar cambios"
                : "Crear producto"}
          </button>
          {editingId && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={onCancel}
              disabled={busy}
            >
              Cancelar edición
            </button>
          )}
        </div>
        <p className="field-hint">
          {pendingFiles.length > 0
            ? `${pendingFiles.length} imagen(es) pendiente(s) de subir.`
            : "Puedes guardar sin imagen y agregarla después."}
        </p>
      </div>
    </form>
  );
}
