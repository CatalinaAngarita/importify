"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ApiState } from "@/components/ApiState";
import { SectionTitle } from "@/components/SectionTitle";
import { ProductForm } from "@/components/admin/products/ProductForm";
import { ProductImportDialog } from "@/components/admin/products/ProductImportDialog";
import { ProductTable } from "@/components/admin/products/ProductTable";
import { useApi } from "@/hooks/useApi";
import { adminProducts, listProducts } from "@/services/products.service";
import { listCategories } from "@/services/categories.service";
import { slugify } from "@/services/product-import.service";
import type { ApiCategory, ApiProduct, ApiProductImage, Paginated } from "@/types/api";
import type {
  ProductFormValues,
  ProductImportRow,
  ProductImportSummary,
} from "@/types/admin-product";
import { EMPTY_PRODUCT_FORM } from "@/types/admin-product";

async function loadAllProducts(): Promise<Paginated<ApiProduct>> {
  const first = await listProducts({ limit: 100, page: 1 });
  const all = [...first.data];
  for (let page = 2; page <= first.meta.pages; page += 1) {
    const next = await listProducts({ limit: 100, page });
    all.push(...next.data);
  }
  return {
    ...first,
    data: all,
    meta: { ...first.meta, limit: all.length, pages: 1 },
  };
}

async function loadAllCategories(): Promise<Paginated<ApiCategory>> {
  const first = await listCategories({ limit: 100, page: 1 });
  const all = [...first.data];
  for (let page = 2; page <= first.meta.pages; page += 1) {
    const next = await listCategories({ limit: 100, page });
    all.push(...next.data);
  }
  return {
    ...first,
    data: all,
    meta: { ...first.meta, limit: all.length, pages: 1 },
  };
}

function productToForm(product: ApiProduct): ProductFormValues {
  return {
    sku: product.sku,
    name: product.name,
    slug: product.slug,
    price: String(Number(product.price)),
    compareAtPrice:
      product.compareAtPrice !== null && product.compareAtPrice !== undefined
        ? String(Number(product.compareAtPrice))
        : "",
    stock: String(product.stock),
    categoryId: product.categoryId ?? "",
    shortDescription: product.shortDescription ?? "",
    isActive: product.isActive,
    isFeatured: product.isFeatured,
    isBestSeller: product.isBestSeller,
  };
}

export default function AdminProductsPage() {
  const { data, status, error, reload } = useApi(() => loadAllProducts());
  const { data: categoriesData } = useApi(() => loadAllCategories());
  const imageRequest = useRef(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingProduct, setEditingProduct] = useState<ApiProduct | null>(null);
  const [form, setForm] = useState<ProductFormValues>(EMPTY_PRODUCT_FORM);
  const [existingImages, setExistingImages] = useState<ApiProductImage[]>([]);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [imagesBusy, setImagesBusy] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const allCategories = categoriesData?.data ?? [];
  const activeCategories = useMemo(
    () => allCategories.filter((category) => category.isActive),
    [allCategories],
  );
  const formCategories = useMemo(() => {
    if (!editingProduct?.categoryId) return activeCategories;
    if (activeCategories.some((category) => category.id === editingProduct.categoryId)) {
      return activeCategories;
    }
    const current = allCategories.find(
      (category) => category.id === editingProduct.categoryId,
    );
    return current ? [...activeCategories, current] : activeCategories;
  }, [activeCategories, allCategories, editingProduct]);

  function scrollToForm() {
    document
      .getElementById("product-form")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("new") === "true") {
      scrollToForm();
    }
  }, []);

  async function loadImages(productId: string) {
    const request = imageRequest.current + 1;
    imageRequest.current = request;
    setImagesBusy(true);
    try {
      const images = await adminProducts.getImages(productId);
      if (request === imageRequest.current) setExistingImages(images);
    } catch (loadError) {
      if (request === imageRequest.current) {
        setNotice(
          loadError instanceof Error ? loadError.message : "Error cargando imágenes",
        );
      }
    } finally {
      if (request === imageRequest.current) setImagesBusy(false);
    }
  }

  function resetForm() {
    imageRequest.current += 1;
    setEditingId(null);
    setEditingProduct(null);
    setForm(EMPTY_PRODUCT_FORM);
    setExistingImages([]);
    setPendingFiles([]);
    setImagesBusy(false);
  }

  function startEdit(product: ApiProduct) {
    setEditingId(product.id);
    setEditingProduct(product);
    setForm(productToForm(product));
    setExistingImages([]);
    setPendingFiles([]);
    setNotice(null);
    void loadImages(product.id);
    scrollToForm();
  }

  async function handleSubmit() {
    if (busy) return;
    setBusy(true);
    setNotice(null);

    const payload: Record<string, unknown> = {
      sku: form.sku.trim(),
      name: form.name.trim(),
      slug: form.slug.trim() || slugify(form.name),
      price: Number(form.price),
      compareAtPrice:
        form.compareAtPrice.trim() === ""
          ? editingId
            ? null
            : undefined
          : Number(form.compareAtPrice),
      stock: Number(form.stock),
      categoryId: form.categoryId,
      shortDescription: form.shortDescription.trim(),
      isActive: form.isActive,
      isFeatured: form.isFeatured,
      isBestSeller: form.isBestSeller,
    };

    try {
      const saved = editingId
        ? await adminProducts.update(editingId, payload)
        : await adminProducts.create(payload);

      if (pendingFiles.length > 0) {
        const failed: File[] = [];
        for (const file of pendingFiles) {
          try {
            await adminProducts.uploadImage(saved.id, file);
          } catch {
            failed.push(file);
          }
        }

        if (failed.length > 0) {
          setEditingId(saved.id);
          setEditingProduct(saved);
          setPendingFiles(failed);
          await loadImages(saved.id);
          void reload();
          setNotice(
            `Producto guardado, pero ${failed.length} imagen(es) fallaron. Revisa e intenta de nuevo.`,
          );
          return;
        }
      }

      setNotice(editingId ? "Producto actualizado." : "Producto creado.");
      resetForm();
      void reload();
    } catch (submitError) {
      setNotice(
        submitError instanceof Error ? submitError.message : "Error guardando producto.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleRemoveImage(imageId: string) {
    if (!editingId) return;
    if (!confirm("¿Eliminar esta imagen?")) return;
    try {
      await adminProducts.removeImage(editingId, imageId);
      await loadImages(editingId);
      setNotice("Imagen eliminada.");
      void reload();
    } catch (removeError) {
      setNotice(
        removeError instanceof Error ? removeError.message : "Error eliminando imagen.",
      );
    }
  }

  async function handleSetPrimaryImage(imageId: string) {
    if (!editingId) return;
    try {
      await adminProducts.setPrimaryImage(editingId, imageId);
      await loadImages(editingId);
      setNotice("Imagen principal actualizada.");
      void reload();
    } catch (primaryError) {
      setNotice(
        primaryError instanceof Error
          ? primaryError.message
          : "Error actualizando imagen principal.",
      );
    }
  }

  async function handleImport(
    rows: ProductImportRow[],
    allowUpdate: boolean,
  ): Promise<ProductImportSummary> {
    const summary: ProductImportSummary = {
      created: 0,
      updated: 0,
      skipped: 0,
      failed: 0,
      errors: [],
    };

    for (const row of rows) {
      if (row.errors.length > 0) {
        summary.failed += 1;
        summary.errors.push(`Línea ${row.line}: ${row.errors.join(" ")}`);
        continue;
      }

      if (row.existingProduct && !allowUpdate) {
        summary.skipped += 1;
        continue;
      }

      const payload: Record<string, unknown> = {
        sku: row.values.sku.trim(),
        name: row.values.name.trim(),
        price: Number(row.values.price),
        compareAtPrice:
          row.values.compareAtPrice.trim() === ""
            ? row.existingProduct
              ? null
              : undefined
            : Number(row.values.compareAtPrice),
        stock: Number(row.values.stock),
        categoryId: row.categoryId,
        shortDescription: row.values.shortDescription,
        isActive: row.values.isActive,
        isFeatured: row.values.isFeatured,
        isBestSeller: row.values.isBestSeller,
      };
      if (!row.existingProduct) payload.slug = row.slug;

      try {
        if (row.existingProduct) {
          await adminProducts.update(row.existingProduct.id, payload);
          summary.updated += 1;
        } else {
          await adminProducts.create(payload);
          summary.created += 1;
        }
      } catch (importError) {
        summary.failed += 1;
        summary.errors.push(
          `Línea ${row.line}: ${
            importError instanceof Error ? importError.message : "Error desconocido"
          }`,
        );
      }
    }

    await reload();
    return summary;
  }

  return (
    <section className="admin-products-page">
      <div className="admin-products-heading">
        <SectionTitle
          title="Productos"
          sub="Crea, edita y carga productos de forma rápida"
        />
        <div className="admin-products-heading-actions">
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => {
              resetForm();
              scrollToForm();
            }}
            disabled={busy}
          >
            Nuevo producto
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setImportOpen(true)}
            disabled={!data || busy}
          >
            Importar CSV
          </button>
        </div>
      </div>

      {!data && (status === "loading" || status === "error") && (
        <ApiState status={status} error={error} onRetry={reload} />
      )}
      {data && status === "loading" && (
        <p className="muted admin-products-updating">Actualizando...</p>
      )}
      {data && status === "error" && (
        <p className="form-error">No se pudo actualizar: {error}</p>
      )}
      {notice && <p className="admin-products-notice">{notice}</p>}

      <ProductForm
        key={editingId ?? "new"}
        categories={formCategories}
        editingId={editingId}
        values={form}
        onChange={setForm}
        existingImages={existingImages}
        pendingFiles={pendingFiles}
        onPendingFilesChange={setPendingFiles}
        onRemoveExistingImage={handleRemoveImage}
        onSetPrimaryImage={handleSetPrimaryImage}
        onSubmit={handleSubmit}
        onCancel={resetForm}
        busy={busy}
        imagesBusy={imagesBusy}
      />

      {data && (
        <ProductTable
          products={data.data}
          categories={activeCategories}
          onReload={reload}
          onEdit={startEdit}
          onNotice={setNotice}
        />
      )}

      <ProductImportDialog
        open={importOpen}
        categories={activeCategories}
        existingProducts={data?.data ?? []}
        onClose={() => setImportOpen(false)}
        onImport={handleImport}
      />
    </section>
  );
}
