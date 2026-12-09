"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import type { ApiCategory, ApiProduct, ApiProductImage } from "@/types/api";
import { adminProducts } from "@/services/products.service";
import { normalizeKey, slugify, uniqueSlug } from "@/services/product-import.service";

interface EditableValues {
  sku: string;
  name: string;
  categoryId: string;
  price: string;
  compareAtPrice: string;
  stock: string;
  isActive: boolean;
  isFeatured: boolean;
  isBestSeller: boolean;
}

interface EditableRow {
  key: string;
  id?: string;
  original?: ApiProduct;
  values: EditableValues;
  isNew: boolean;
  dirty: boolean;
  pendingImage?: File;
  previewUrl?: string;
  error?: string;
}

const MAX_IMAGE_SIZE = 10 * 1024 * 1024;
const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp"];

function validateImage(file: File): string | null {
  if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
    return "Solo se permiten imágenes JPG, PNG o WebP.";
  }
  if (file.size > MAX_IMAGE_SIZE) return "La imagen debe pesar máximo 10 MB.";
  return null;
}

interface ProductTableProps {
  products: ApiProduct[];
  categories: ApiCategory[];
  onReload: () => Promise<unknown> | void;
  onEdit: (product: ApiProduct) => void;
  onNotice: (message: string) => void;
}

function productToRow(product: ApiProduct): EditableRow {
  return {
    key: product.id,
    id: product.id,
    original: product,
    isNew: false,
    dirty: false,
    values: {
      sku: product.sku,
      name: product.name,
      categoryId: product.categoryId ?? "",
      price: String(Number(product.price)),
      compareAtPrice:
        product.compareAtPrice !== null && product.compareAtPrice !== undefined
          ? String(Number(product.compareAtPrice))
          : "",
      stock: String(product.stock),
      isActive: product.isActive,
      isFeatured: product.isFeatured,
      isBestSeller: product.isBestSeller,
    },
  };
}

function savedValues(saved: ApiProduct, fallback: EditableValues): EditableValues {
  return {
    ...fallback,
    sku: saved.sku,
    name: saved.name,
    price: String(Number(saved.price)),
    compareAtPrice:
      saved.compareAtPrice !== null && saved.compareAtPrice !== undefined
        ? String(Number(saved.compareAtPrice))
        : "",
    stock: String(saved.stock),
    categoryId: saved.categoryId ?? fallback.categoryId,
    isActive: saved.isActive,
    isFeatured: saved.isFeatured,
    isBestSeller: saved.isBestSeller,
  };
}

function emptyRow(categories: ApiCategory[]): EditableRow {
  return {
    key: `new-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    isNew: true,
    dirty: true,
    values: {
      sku: "",
      name: "",
      categoryId: categories[0]?.id ?? "",
      price: "",
      compareAtPrice: "",
      stock: "0",
      isActive: true,
      isFeatured: false,
      isBestSeller: false,
    },
  };
}

function countDecimals(value: string): number {
  const dot = value.trim().indexOf(".");
  return dot === -1 ? 0 : value.trim().length - dot - 1;
}

function validateRow(row: EditableRow): string | null {
  if (!row.values.name.trim()) return "El nombre es obligatorio.";
  if (!row.values.sku.trim()) return "El SKU es obligatorio.";
  if (!row.values.categoryId) return "Selecciona una categoría.";
  if (!row.values.price.trim()) return "El precio es obligatorio.";

  const price = Number(row.values.price);
  if (!Number.isFinite(price) || price < 0) return "El precio no es válido.";
  if (countDecimals(row.values.price) > 2) {
    return "El precio admite máximo 2 decimales.";
  }

  if (row.values.compareAtPrice.trim()) {
    const compareAtPrice = Number(row.values.compareAtPrice);
    if (!Number.isFinite(compareAtPrice) || compareAtPrice < 0) {
      return "El precio anterior no es válido.";
    }
    if (countDecimals(row.values.compareAtPrice) > 2) {
      return "El precio anterior admite máximo 2 decimales.";
    }
  }

  const stock = Number(row.values.stock);
  if (!Number.isInteger(stock) || stock < 0) return "El stock no es válido.";
  return null;
}

export function ProductTable({
  products,
  categories,
  onReload,
  onEdit,
  onNotice,
}: ProductTableProps) {
  const [rows, setRows] = useState<EditableRow[]>([]);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [savingKeys, setSavingKeys] = useState<Set<string>>(new Set());
  const [bulkSaving, setBulkSaving] = useState(false);

  useEffect(() => {
    setRows((previous) => {
      if (previous.some((row) => row.dirty || row.isNew)) return previous;
      const errors = new Map(
        previous
          .filter((row) => row.error)
          .map((row) => [row.key, row.error] as const),
      );
      return products.map((product) => {
        const row = productToRow(product);
        const error = errors.get(row.key);
        return error ? { ...row, error } : row;
      });
    });
  }, [products]);

  const filteredRows = useMemo(() => {
    const query = normalizeKey(search);
    return rows.filter((row) => {
      if (row.isNew) return true;
      if (categoryFilter && row.values.categoryId !== categoryFilter) return false;
      if (!query) return true;
      const category = categories.find((item) => item.id === row.values.categoryId);
      const categoryName = category?.name ?? row.original?.categoryName ?? "";
      return [row.values.name, row.values.sku, categoryName].some((value) =>
        normalizeKey(value).includes(query),
      );
    });
  }, [rows, search, categoryFilter, categories]);

  const dirtyCount = rows.filter((row) => row.dirty).length;

  function setSaving(key: string, saving: boolean) {
    setSavingKeys((previous) => {
      const next = new Set(previous);
      if (saving) next.add(key);
      else next.delete(key);
      return next;
    });
  }

  function clearError(key: string) {
    setRows((previous) =>
      previous.map((row) =>
        row.key === key ? { ...row, error: undefined } : row,
      ),
    );
  }

  function updateRow(
    key: string,
    field: keyof EditableValues,
    value: string | boolean,
  ) {
    setRows((previous) =>
      previous.map((row) =>
        row.key === key
          ? {
              ...row,
              values: { ...row.values, [field]: value } as EditableValues,
              dirty: true,
              error: undefined,
            }
          : row,
      ),
    );
  }

  function addRow() {
    setRows((previous) => [emptyRow(categories), ...previous]);
  }

  function discardRow(row: EditableRow) {
    if (row.previewUrl) URL.revokeObjectURL(row.previewUrl);
    if (row.isNew) {
      setRows((previous) => previous.filter((item) => item.key !== row.key));
      return;
    }
    if (!row.original) return;
    setRows((previous) =>
      previous.map((item) =>
        item.key === row.key ? productToRow(row.original as ApiProduct) : item,
      ),
    );
  }

  async function removeRow(row: EditableRow) {
    if (row.isNew) {
      discardRow(row);
      return;
    }
    if (!row.id) return;
    if (!confirm(`¿Eliminar el producto "${row.values.name}"?`)) return;

    setSaving(row.key, true);
    try {
      await adminProducts.remove(row.id);
      if (row.previewUrl) URL.revokeObjectURL(row.previewUrl);
      setRows((previous) => previous.filter((item) => item.key !== row.key));
      onNotice("Producto eliminado.");
      void onReload();
    } catch (error) {
      setRows((previous) =>
        previous.map((item) =>
          item.key === row.key
            ? {
                ...item,
                error: error instanceof Error ? error.message : "Error eliminando producto.",
              }
            : item,
        ),
      );
    } finally {
      setSaving(row.key, false);
    }
  }

  function handleImage(row: EditableRow, file: File | undefined) {
    if (!file) return;
    const imageError = validateImage(file);
    if (imageError) {
      setRows((previous) =>
        previous.map((item) =>
          item.key === row.key ? { ...item, error: imageError } : item,
        ),
      );
      return;
    }

    if (row.id) {
      const productId = row.id;
      setSaving(row.key, true);
      adminProducts
        .uploadImage(productId, file)
        .then(async (uploaded) => {
          let image = uploaded;
          if (!uploaded.isPrimary) {
            try {
              image = await adminProducts.setPrimaryImage(productId, uploaded.id);
            } catch (primaryError) {
              setRows((previous) =>
                previous.map((item) =>
                  item.key === row.key
                    ? {
                        ...item,
                        error: `Imagen subida, pero no se pudo marcar como principal: ${
                          primaryError instanceof Error
                            ? primaryError.message
                            : "error desconocido"
                        }`,
                      }
                    : item,
                ),
              );
              onNotice("Imagen subida. Revisa la imagen principal.");
              void onReload();
              return;
            }
          }

          if (row.previewUrl) URL.revokeObjectURL(row.previewUrl);
          setRows((previous) =>
            previous.map((item) =>
              item.key === row.key
                ? {
                    ...item,
                    original: item.original
                      ? {
                          ...item.original,
                          primaryImage: image.processedImage ?? image.image,
                          primaryImageOriginal: image.image,
                        }
                      : item.original,
                    pendingImage: undefined,
                    previewUrl: undefined,
                    error: undefined,
                  }
                : item,
            ),
          );
          onNotice("Imagen actualizada correctamente.");
          void onReload();
        })
        .catch((error) => {
          setRows((previous) =>
            previous.map((item) =>
              item.key === row.key
                ? {
                    ...item,
                    error:
                      error instanceof Error ? error.message : "Error subiendo imagen.",
                  }
                : item,
            ),
          );
        })
        .finally(() => setSaving(row.key, false));
      return;
    }

    if (row.previewUrl) URL.revokeObjectURL(row.previewUrl);
    const previewUrl = URL.createObjectURL(file);
    setRows((previous) =>
      previous.map((item) =>
        item.key === row.key
          ? { ...item, pendingImage: file, previewUrl, dirty: true, error: undefined }
          : item,
      ),
    );
  }

  async function saveRow(row: EditableRow, reservedSlugs?: Set<string>) {
    if (savingKeys.has(row.key)) return;
    const validationError = validateRow(row);
    if (validationError) {
      setRows((previous) =>
        previous.map((item) =>
          item.key === row.key ? { ...item, error: validationError } : item,
        ),
      );
      return;
    }

    setSaving(row.key, true);
    const payload: Record<string, unknown> = {
      sku: row.values.sku.trim(),
      name: row.values.name.trim(),
      price: Number(row.values.price),
      compareAtPrice:
        row.values.compareAtPrice.trim() === ""
          ? row.id
            ? null
            : undefined
          : Number(row.values.compareAtPrice),
      stock: Number(row.values.stock),
      categoryId: row.values.categoryId,
      isActive: row.values.isActive,
      isFeatured: row.values.isFeatured,
      isBestSeller: row.values.isBestSeller,
    };
    if (!row.id) {
      const usedSlugs = reservedSlugs ?? new Set<string>();
      for (const product of products) usedSlugs.add(product.slug.toLowerCase());
      for (const item of rows) {
        if (item.key === row.key) continue;
        if (item.original?.slug) usedSlugs.add(item.original.slug.toLowerCase());
        else if (item.isNew && item.values.name.trim()) {
          usedSlugs.add(slugify(item.values.name));
        }
      }
      payload.slug = uniqueSlug(slugify(row.values.name), usedSlugs);
    }

    try {
      const saved = row.id
        ? await adminProducts.update(row.id, payload)
        : await adminProducts.create(payload);
      let uploadedImage: ApiProductImage | null = null;

      if (row.pendingImage) {
        try {
          uploadedImage = await adminProducts.uploadImage(saved.id, row.pendingImage);
        } catch (error) {
          setRows((previous) =>
            previous.map((item) =>
              item.key === row.key
                ? {
                    ...item,
                    id: saved.id,
                    isNew: false,
                    dirty: true,
                    values: savedValues(saved, item.values),
                    original: row.original ? { ...row.original, ...saved } : saved,
                    error: `Producto guardado, pero la imagen falló: ${
                      error instanceof Error ? error.message : "error desconocido"
                    }`,
                  }
                : item,
            ),
          );
          onNotice("Producto guardado. Revisa el error de la imagen.");
          void onReload();
          return;
        }
      }

      if (row.previewUrl) URL.revokeObjectURL(row.previewUrl);
      const savedWithPresentation = row.original ? { ...row.original, ...saved } : saved;
      const nextOriginal = uploadedImage
        ? {
            ...savedWithPresentation,
            primaryImage: uploadedImage.processedImage ?? uploadedImage.image,
            primaryImageOriginal: uploadedImage.image,
          }
        : savedWithPresentation;
      setRows((previous) =>
        previous.map((item) =>
          item.key === row.key
            ? {
                ...item,
                id: saved.id,
                values: savedValues(saved, item.values),
                original: nextOriginal,
                isNew: false,
                dirty: false,
                pendingImage: undefined,
                previewUrl: undefined,
                error: undefined,
              }
            : item,
        ),
      );
      onNotice(row.id ? "Producto actualizado." : "Producto creado.");
      void onReload();
    } catch (error) {
      setRows((previous) =>
        previous.map((item) =>
          item.key === row.key
            ? {
                ...item,
                error:
                  error instanceof Error ? error.message : "Error guardando producto.",
              }
            : item,
        ),
      );
    } finally {
      setSaving(row.key, false);
    }
  }

  async function saveAll() {
    if (bulkSaving || savingKeys.size > 0) return;
    setBulkSaving(true);
    try {
      const pendingRows = rows
        .filter((row) => row.dirty)
        .sort((a, b) => Number(a.isNew) - Number(b.isNew));
      const reservedSlugs = new Set<string>();
      for (const row of pendingRows) {
        await saveRow(row, reservedSlugs);
      }
    } finally {
      setBulkSaving(false);
    }
  }

  return (
    <div className="product-table-card card">
      <div className="product-table-toolbar">
        <div className="product-table-toolbar-left">
          <input
            className="field-input product-table-search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar por nombre o SKU..."
            aria-label="Buscar productos"
          />
          <select
            className="field-input product-table-filter"
            value={categoryFilter}
            onChange={(event) => setCategoryFilter(event.target.value)}
            aria-label="Filtrar por categoría"
          >
            <option value="">Todas las categorías</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </div>
        <div className="product-table-toolbar-right">
          <span className="muted">
            {filteredRows.length} de {rows.length}
          </span>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => void saveAll()}
            disabled={dirtyCount === 0 || savingKeys.size > 0 || bulkSaving}
          >
            Guardar cambios{dirtyCount > 0 ? ` (${dirtyCount})` : ""}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={addRow}
            disabled={bulkSaving || savingKeys.size > 0}
          >
            Agregar fila
          </button>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="product-table-empty">
          <p className="muted">Aún no hay productos.</p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={addRow}
            disabled={bulkSaving || savingKeys.size > 0}
          >
            Agregar el primero
          </button>
        </div>
      ) : (
        <div className="table-container product-table-container">
          <table className="data-table product-table">
            <thead>
              <tr>
                <th>Imagen</th>
                <th>Producto</th>
                <th>SKU</th>
                <th>Categoría</th>
                <th>Precio</th>
                <th>P. anterior</th>
                <th>Stock</th>
                <th>Activo</th>
                <th>Destacado</th>
                <th>Más vendido</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.length === 0 && (
                <tr>
                  <td colSpan={11} className="empty-state">
                    No hay productos que coincidan con el filtro.
                  </td>
                </tr>
              )}
              {filteredRows.map((row) => {
                const rowSaving = savingKeys.has(row.key);
                const locked = rowSaving || bulkSaving;
                const image = row.previewUrl
                  ? row.previewUrl
                  : row.original?.primaryImage ?? row.original?.primaryImageOriginal;
                return (
                  <Fragment key={row.key}>
                    <tr
                      className={[
                        row.isNew ? "is-new" : "",
                        row.dirty ? "is-dirty" : "",
                        rowSaving ? "is-saving" : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      <td>
                        <div className="product-table-image">
                          {image ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={image} alt="" />
                          ) : (
                            <span className="product-table-image-empty">Sin imagen</span>
                          )}
                          <label className="product-table-image-upload">
                            {row.original?.primaryImage ? "Cambiar" : "Elegir"}
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              onChange={(event) => {
                                handleImage(row, event.target.files?.[0]);
                                event.target.value = "";
                              }}
                              disabled={locked}
                            />
                          </label>
                        </div>
                      </td>
                      <td>
                        <input
                          className="product-table-input product-table-input-name"
                          value={row.values.name}
                          disabled={locked}
                          maxLength={200}
                          onChange={(event) =>
                            updateRow(row.key, "name", event.target.value)
                          }
                          placeholder="Nombre del producto"
                          aria-label="Nombre"
                        />
                      </td>
                      <td>
                        <input
                          className="product-table-input"
                          value={row.values.sku}
                          disabled={locked}
                          maxLength={60}
                          onChange={(event) =>
                            updateRow(row.key, "sku", event.target.value)
                          }
                          placeholder="SKU"
                          aria-label="SKU"
                        />
                      </td>
                      <td>
                        <select
                          className="product-table-input"
                          value={row.values.categoryId}
                          disabled={locked}
                          onChange={(event) =>
                            updateRow(row.key, "categoryId", event.target.value)
                          }
                          aria-label="Categoría"
                        >
                          <option value="">Selecciona</option>
                          {row.values.categoryId &&
                            !categories.some(
                              (category) => category.id === row.values.categoryId,
                            ) && (
                              <option value={row.values.categoryId}>
                                {row.original?.categoryName ?? "Categoría actual"}{" "}
                                (inactiva)
                              </option>
                            )}
                          {categories.map((category) => (
                            <option key={category.id} value={category.id}>
                              {category.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <input
                          className="product-table-input product-table-input-number"
                          type="number"
                          min="0"
                          step="0.01"
                          value={row.values.price}
                          disabled={locked}
                          onChange={(event) =>
                            updateRow(row.key, "price", event.target.value)
                          }
                          placeholder="Precio"
                          aria-label="Precio"
                        />
                      </td>
                      <td>
                        <input
                          className="product-table-input product-table-input-number"
                          type="number"
                          min="0"
                          step="0.01"
                          value={row.values.compareAtPrice}
                          disabled={locked}
                          onChange={(event) =>
                            updateRow(row.key, "compareAtPrice", event.target.value)
                          }
                          placeholder="Opcional"
                          aria-label="Precio anterior"
                        />
                      </td>
                      <td>
                        <input
                          className="product-table-input product-table-input-number"
                          type="number"
                          min="0"
                          step="1"
                          value={row.values.stock}
                          disabled={locked}
                          onChange={(event) =>
                            updateRow(row.key, "stock", event.target.value)
                          }
                          placeholder="0"
                          aria-label="Stock"
                        />
                      </td>
                      <td className="product-table-check-cell">
                        <input
                          type="checkbox"
                          checked={row.values.isActive}
                          disabled={locked}
                          onChange={(event) =>
                            updateRow(row.key, "isActive", event.target.checked)
                          }
                          aria-label="Activo"
                        />
                      </td>
                      <td className="product-table-check-cell">
                        <input
                          type="checkbox"
                          checked={row.values.isFeatured}
                          disabled={locked}
                          onChange={(event) =>
                            updateRow(row.key, "isFeatured", event.target.checked)
                          }
                          aria-label="Destacado"
                        />
                      </td>
                      <td className="product-table-check-cell">
                        <input
                          type="checkbox"
                          checked={row.values.isBestSeller}
                          disabled={locked}
                          onChange={(event) =>
                            updateRow(row.key, "isBestSeller", event.target.checked)
                          }
                          aria-label="Más vendido"
                        />
                      </td>
                      <td>
                        <div className="product-table-actions">
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => saveRow(row)}
                            disabled={locked || !row.dirty}
                          >
                            {rowSaving ? "Guardando..." : "Guardar"}
                          </button>
                          {row.dirty && (
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => discardRow(row)}
                              disabled={locked}
                            >
                              Descartar
                            </button>
                          )}
                          {row.original && (
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => {
                                if (
                                  row.dirty &&
                                  !confirm(
                                    "Hay cambios sin guardar. ¿Abrir el formulario y descartarlos?",
                                  )
                                ) {
                                  return;
                                }
                                onEdit(row.original as ApiProduct);
                              }}
                              disabled={locked}
                            >
                              Editar completo
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm btn-danger"
                            onClick={() => removeRow(row)}
                            disabled={locked}
                          >
                            Eliminar
                          </button>
                        </div>
                      </td>
                    </tr>
                    {row.error && (
                      <tr className="product-table-error-row">
                        <td colSpan={11}>
                          <div className="product-table-error-content">
                            <span>{row.error}</span>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => clearError(row.key)}
                            >
                              Cerrar
                            </button>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
