"use client";

import { useEffect, useMemo, useState } from "react";
import type { ApiCategory, ApiProduct } from "@/types/api";
import type { ProductImportRow, ProductImportSummary } from "@/types/admin-product";
import {
  buildImportRows,
  createCsvTemplate,
  downloadTextFile,
} from "@/services/product-import.service";

interface ProductImportDialogProps {
  open: boolean;
  categories: ApiCategory[];
  existingProducts: ApiProduct[];
  onClose: () => void;
  onImport: (
    rows: ProductImportRow[],
    allowUpdate: boolean,
  ) => Promise<ProductImportSummary>;
}

export function ProductImportDialog({
  open,
  categories,
  existingProducts,
  onClose,
  onImport,
}: ProductImportDialogProps) {
  const [text, setText] = useState("");
  const [allowUpdate, setAllowUpdate] = useState(false);
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<ProductImportSummary | null>(null);

  useEffect(() => {
    if (!open) return;
    setText("");
    setAllowUpdate(false);
    setImporting(false);
    setResult(null);
  }, [open]);

  const parsed = useMemo(
    () => buildImportRows(text, categories, existingProducts),
    [text, categories, existingProducts],
  );

  const validRows = parsed.rows.filter((row) => row.errors.length === 0);
  const createCount = validRows.filter((row) => !row.existingProduct).length;
  const updateCount = validRows.filter((row) => row.existingProduct).length;
  const canImport =
    validRows.length > 0 && (createCount > 0 || (allowUpdate && updateCount > 0));

  async function handleFile(file: File | undefined) {
    if (!file) return;
    if (!/\.(csv|tsv|txt)$/i.test(file.name)) {
      setText("");
      setResult({
        created: 0,
        updated: 0,
        skipped: 0,
        failed: 0,
        errors: ["Usa un archivo CSV o TSV. En Excel puedes guardar como CSV UTF-8."],
      });
      return;
    }
    setResult(null);
    try {
      setText(await file.text());
    } catch {
      setText("");
      setResult({
        created: 0,
        updated: 0,
        skipped: 0,
        failed: 0,
        errors: ["No se pudo leer el archivo."],
      });
    }
  }

  async function handleImport() {
    if (!canImport) return;
    setImporting(true);
    setResult(null);
    try {
      const summary = await onImport(parsed.rows, allowUpdate);
      setResult(summary);
    } catch (error) {
      setResult({
        created: 0,
        updated: 0,
        skipped: 0,
        failed: 0,
        errors: [
          error instanceof Error ? error.message : "Error inesperado al importar.",
        ],
      });
    } finally {
      setImporting(false);
    }
  }

  if (!open) return null;

  return (
    <div
      className="product-modal-overlay"
      onClick={() => {
        if (!importing) onClose();
      }}
    >
      <div
        className="product-modal card"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-products-title"
      >
        <div className="product-modal-header">
          <div>
            <h3 id="import-products-title">Importar productos</h3>
            <p className="muted">
              Sube un CSV o pega filas copiadas desde Excel. Las imágenes se suben
              después desde la tabla.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={onClose}
            disabled={importing}
          >
            Cerrar
          </button>
        </div>

        <div className="product-import-actions">
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => downloadTextFile("plantilla-productos.csv", createCsvTemplate())}
            disabled={importing}
          >
            Descargar plantilla CSV
          </button>
          <label className="btn btn-outline">
            Subir CSV
            <input
              type="file"
              accept=".csv,.tsv,.txt,text/csv,text/plain,text/tab-separated-values"
              className="sr-only"
              disabled={importing}
              onChange={(event) => {
                void handleFile(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
          </label>
        </div>

        <p className="field-hint">
          Columnas: <code>sku, nombre, categoria, precio, precio_anterior, stock,
          descripcion_corta, activo, destacado, mas_vendido</code>
        </p>
        <p className="field-hint">
          Si usas Excel, guarda el archivo como CSV UTF-8 para conservar las tildes.
          Si un campo contiene comas, enciérralo entre comillas.
        </p>

        <textarea
          className="field-input product-import-textarea"
          value={text}
          disabled={importing}
          onChange={(event) => {
            setText(event.target.value);
            setResult(null);
          }}
          placeholder={
            "sku,nombre,categoria,precio,precio_anterior,stock,descripcion_corta,activo,destacado,mas_vendido\nAUD-001,Audífonos inalámbricos,tecnologia,89900,119900,20,Audífonos con estuche,si,no,si"
          }
          rows={7}
        />

        <label className="product-import-check">
          <input
            type="checkbox"
            checked={allowUpdate}
            disabled={importing}
            onChange={(event) => {
              setAllowUpdate(event.target.checked);
              setResult(null);
            }}
          />
          Actualizar productos existentes por SKU
        </label>

        {parsed.errors.length > 0 && (
          <div className="form-error product-import-errors">
            {parsed.errors.map((error, index) => (
              <p key={`${error}-${index}`}>{error}</p>
            ))}
          </div>
        )}

        {parsed.rows.length > 0 && (
          <div className="product-import-preview">
            <div className="product-import-preview-header">
              <strong>Vista previa</strong>
              <span className="muted">
                {createCount} nuevo(s), {updateCount} existente(s)
              </span>
            </div>
            <div className="table-container">
              <table className="data-table product-import-table">
                <thead>
                  <tr>
                    <th>Línea</th>
                    <th>SKU</th>
                    <th>Nombre</th>
                    <th>Categoría</th>
                    <th>Precio</th>
                    <th>Stock</th>
                    <th>Acción</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {parsed.rows.slice(0, 100).map((row) => {
                    const status =
                      row.errors.length > 0
                        ? "Error"
                        : row.existingProduct && !allowUpdate
                          ? "Omitir"
                          : row.existingProduct
                            ? "Actualizar"
                            : "Crear";
                    return (
                      <tr key={`${row.line}-${row.values.sku}`}>
                        <td>{row.line}</td>
                        <td>{row.values.sku || "—"}</td>
                        <td>{row.values.name || "—"}</td>
                        <td>{row.values.category || "—"}</td>
                        <td>{row.values.price || "—"}</td>
                        <td>{row.values.stock || "—"}</td>
                        <td>{status}</td>
                        <td>
                          {row.errors.length > 0 ? (
                            <span className="form-error">{row.errors.join(" ")}</span>
                          ) : (
                            <span className="status-badge status-active">Listo</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {parsed.rows.length > 100 && (
              <p className="field-hint">
                Mostrando 100 de {parsed.rows.length} filas. Se procesarán todas las
                filas.
              </p>
            )}
          </div>
        )}

        {result && (
          <div className="product-import-result">
            <strong>Resultado</strong>
            <p>
              Creados: {result.created} · Actualizados: {result.updated} · Omitidos:{" "}
              {result.skipped} · Fallidos: {result.failed}
            </p>
            {result.errors.length > 0 && (
              <div className="form-error">
                {result.errors.slice(0, 10).map((error, index) => (
                  <p key={`${error}-${index}`}>{error}</p>
                ))}
                {result.errors.length > 10 && (
                  <p>Y {result.errors.length - 10} error(es) más.</p>
                )}
              </div>
            )}
          </div>
        )}

        <div className="product-modal-footer">
          <p className="field-hint">
            {allowUpdate
              ? "Los SKU existentes se actualizarán."
              : "Los SKU existentes se omitirán."}
          </p>
          <div className="product-form-actions">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={onClose}
              disabled={importing}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleImport}
              disabled={!canImport || importing}
            >
              {importing ? "Importando..." : "Importar productos"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
