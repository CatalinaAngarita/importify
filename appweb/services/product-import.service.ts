import type { ApiCategory, ApiProduct } from "@/types/api";
import type { ProductImportRow, ProductImportValues } from "@/types/admin-product";

export const IMPORT_HEADERS = [
  "sku",
  "nombre",
  "categoria",
  "precio",
  "precio_anterior",
  "stock",
  "descripcion_corta",
  "activo",
  "destacado",
  "mas_vendido",
] as const;

const HEADER_ALIASES: Record<string, keyof ProductImportValues> = {
  sku: "sku",
  nombre: "name",
  name: "name",
  producto: "name",
  nombre_producto: "name",
  nombre_del_producto: "name",
  categoria: "category",
  category: "category",
  precio: "price",
  price: "price",
  precio_venta: "price",
  precio_de_venta: "price",
  precio_anterior: "compareAtPrice",
  compare_at_price: "compareAtPrice",
  precio_old: "compareAtPrice",
  stock: "stock",
  stock_inicial: "stock",
  cantidad: "stock",
  descripcion_corta: "shortDescription",
  short_description: "shortDescription",
  descripcion: "shortDescription",
  activo: "isActive",
  active: "isActive",
  is_active: "isActive",
  destacado: "isFeatured",
  featured: "isFeatured",
  is_featured: "isFeatured",
  mas_vendido: "isBestSeller",
  best_seller: "isBestSeller",
  is_best_seller: "isBestSeller",
};

const TRUE_VALUES = new Set([
  "si",
  "sí",
  "true",
  "verdadero",
  "1",
  "x",
  "yes",
  "y",
  "on",
]);
const FALSE_VALUES = new Set(["no", "false", "falso", "0", "", "off"]);

export function normalizeKey(value: string): string {
  return value
    .replace(/^\uFEFF/, "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}

function normalizeHeader(value: string): string {
  return normalizeKey(value)
    .replace(/^\uFEFF/, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export function slugify(value: string): string {
  return normalizeKey(value)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 220);
}

function decimalPlaces(value: number): number {
  const text = String(value);
  const dot = text.indexOf(".");
  return dot === -1 ? 0 : text.length - dot - 1;
}

export function parsePrice(value: string): number | null {
  let raw = value.replace(/[^\d.,-]/g, "");
  if (!raw) return null;

  const lastComma = raw.lastIndexOf(",");
  const lastDot = raw.lastIndexOf(".");
  const hasComma = lastComma >= 0;
  const hasDot = lastDot >= 0;

  if (hasComma && hasDot) {
    if (lastComma > lastDot) {
      raw = raw.replace(/\./g, "").replace(/,/g, ".");
    } else {
      raw = raw.replace(/,/g, "");
    }
  } else if (hasComma) {
    const parts = raw.split(",");
    raw =
      parts.length === 2 && parts[1].length <= 2
        ? parts.join(".")
        : raw.replace(/,/g, "");
  } else if (hasDot) {
    const parts = raw.split(".");
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
      raw = raw.replace(/\./g, "");
    }
  }

  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function parseBoolean(value: string, fallback: boolean): boolean | null {
  const normalized = normalizeKey(value);
  if (!normalized) return fallback;
  if (TRUE_VALUES.has(normalized)) return true;
  if (FALSE_VALUES.has(normalized)) return false;
  return null;
}

function parseDelimited(text: string): string[][] {
  const firstLine = text.split(/\r?\n/).find((line) => line.trim() !== "") ?? "";
  const tabCount = (firstLine.match(/\t/g) ?? []).length;
  const commaCount = (firstLine.match(/,/g) ?? []).length;
  const semicolonCount = (firstLine.match(/;/g) ?? []).length;
  const delimiter =
    tabCount > commaCount && tabCount > semicolonCount
      ? "\t"
      : semicolonCount > commaCount
        ? ";"
        : ",";

  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === delimiter) {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field);
      if (row.some((cell) => cell.trim() !== "")) rows.push(row);
      row = [];
      field = "";
    } else if (char !== "\r") {
      field += char;
    }
  }

  row.push(field);
  if (row.some((cell) => cell.trim() !== "")) rows.push(row);
  return rows;
}

function findCategory(value: string, categories: ApiCategory[]): ApiCategory | undefined {
  const key = normalizeKey(value);
  return categories.find(
    (category) =>
      normalizeKey(category.slug) === key || normalizeKey(category.name) === key,
  );
}

export function uniqueSlug(base: string, used: Set<string>): string {
  const root = (base || "producto").toLowerCase().slice(0, 220);
  let candidate = root;
  let suffix = 2;
  while (used.has(candidate)) {
    const suffixText = `-${suffix}`;
    candidate = `${root.slice(0, 220 - suffixText.length)}${suffixText}`;
    suffix += 1;
  }
  used.add(candidate);
  return candidate;
}

export function buildImportRows(
  text: string,
  categories: ApiCategory[],
  existingProducts: ApiProduct[],
): { rows: ProductImportRow[]; errors: string[] } {
  const grid = parseDelimited(text);
  let lineOffset = 0;
  if (
    grid.length > 0 &&
    /^sep=/i.test((grid[0][0] ?? "").replace(/^\uFEFF/, "").trim())
  ) {
    grid.shift();
    lineOffset = 1;
  }
  if (grid.length === 0) return { rows: [], errors: ["El archivo está vacío."] };

  const headerRow = grid[0];
  const headerMap = new Map<keyof ProductImportValues, number>();
  headerRow.forEach((header, index) => {
    const key = HEADER_ALIASES[normalizeHeader(header)];
    if (key && !headerMap.has(key)) headerMap.set(key, index);
  });

  const missing = (["sku", "name", "category", "price"] as const).filter(
    (key) => !headerMap.has(key),
  );
  if (missing.length > 0) {
    return {
      rows: [],
      errors: [
        `Faltan columnas obligatorias: ${missing.join(", ")}. Descarga la plantilla para ver el formato.`,
      ],
    };
  }

  const existingBySku = new Map(
    existingProducts.map((product) => [normalizeKey(product.sku), product]),
  );
  const usedSlugs = new Set(
    existingProducts.map((product) => product.slug.toLowerCase()),
  );
  const seenSkus = new Set<string>();
  const rows: ProductImportRow[] = [];

  for (let index = 1; index < grid.length; index += 1) {
    const cells = grid[index];
    if (!cells.some((cell) => cell.trim() !== "")) continue;

    const get = (key: keyof ProductImportValues) => {
      const column = headerMap.get(key);
      return column === undefined
        ? ""
        : (cells[column] ?? "").replace(/^\uFEFF/, "").trim();
    };

    const sku = get("sku");
    const nameInput = get("name");
    const skuKey = normalizeKey(sku);
    const existingProduct = skuKey ? existingBySku.get(skuKey) : undefined;
    const name = nameInput || existingProduct?.name || "";
    const categoryInput = get("category");
    const categoryValue =
      categoryInput ||
      existingProduct?.categorySlug ||
      existingProduct?.categoryName ||
      "";
    const priceValue =
      get("price") ||
      (existingProduct ? String(Number(existingProduct.price)) : "");
    const compareAtValue =
      get("compareAtPrice") ||
      (existingProduct?.compareAtPrice
        ? String(Number(existingProduct.compareAtPrice))
        : "");
    const stockValue =
      get("stock") || (existingProduct ? String(existingProduct.stock) : "0");
    const shortDescription =
      get("shortDescription") || existingProduct?.shortDescription || "";
    const errors: string[] = [];

    if (!sku) errors.push("SKU obligatorio.");
    else if (sku.length > 60) errors.push("SKU máximo 60 caracteres.");
    if (!name) errors.push("Nombre obligatorio.");
    else if (name.length > 200) errors.push("Nombre máximo 200 caracteres.");
    if (!categoryValue) errors.push("Categoría obligatoria.");
    if (shortDescription.length > 300) {
      errors.push("Descripción corta máximo 300 caracteres.");
    }

    const price = parsePrice(priceValue);
    if (price === null) errors.push(`Precio inválido: "${priceValue}".`);
    else if (decimalPlaces(price) > 2) {
      errors.push("El precio admite máximo 2 decimales.");
    }

    const compareAtPrice = compareAtValue ? parsePrice(compareAtValue) : null;
    if (compareAtValue && compareAtPrice === null) {
      errors.push(`Precio anterior inválido: "${compareAtValue}".`);
    } else if (compareAtPrice !== null && decimalPlaces(compareAtPrice) > 2) {
      errors.push("El precio anterior admite máximo 2 decimales.");
    }

    const parsedStock = parsePrice(stockValue);
    const stock = parsedStock ?? NaN;
    if (!Number.isInteger(stock) || stock < 0) {
      errors.push(`Stock inválido: "${stockValue}".`);
    }

    const isActive = parseBoolean(
      get("isActive"),
      existingProduct ? existingProduct.isActive : true,
    );
    if (isActive === null) errors.push(`Valor de activo inválido: "${get("isActive")}".`);

    const isFeatured = parseBoolean(
      get("isFeatured"),
      existingProduct ? existingProduct.isFeatured : false,
    );
    if (isFeatured === null) errors.push(`Valor de destacado inválido: "${get("isFeatured")}".`);

    const isBestSeller = parseBoolean(
      get("isBestSeller"),
      existingProduct ? existingProduct.isBestSeller : false,
    );
    if (isBestSeller === null) {
      errors.push(`Valor de más vendido inválido: "${get("isBestSeller")}".`);
    }

    const category = categoryValue ? findCategory(categoryValue, categories) : undefined;
    if (categoryValue && !category && (categoryInput || !existingProduct)) {
      errors.push(`Categoría "${categoryValue}" no existe o no está activa.`);
    }

    if (skuKey && seenSkus.has(skuKey)) errors.push("SKU repetido dentro del archivo.");
    if (skuKey && errors.length === 0) seenSkus.add(skuKey);

    const slug = existingProduct
      ? existingProduct.slug
      : errors.length === 0
        ? uniqueSlug(slugify(name), usedSlugs)
        : slugify(name);

    rows.push({
      line: index + 1 + lineOffset,
      values: {
        sku,
        name,
        category: categoryValue,
        price: price === null ? priceValue : String(price),
        compareAtPrice:
          compareAtPrice === null ? compareAtValue : String(compareAtPrice),
        stock: Number.isInteger(stock) && stock >= 0 ? String(stock) : stockValue,
        shortDescription,
        isActive: isActive ?? true,
        isFeatured: isFeatured ?? false,
        isBestSeller: isBestSeller ?? false,
      },
      categoryId:
        category?.id ??
        (categoryInput ? undefined : existingProduct?.categoryId ?? undefined),
      slug,
      errors,
      existingProduct,
    });
  }

  return {
    rows,
    errors: rows.length === 0 ? ["No se encontraron filas de productos."] : [],
  };
}

export function createCsvTemplate(): string {
  return `\uFEFF${IMPORT_HEADERS.join(",")}\n`;
}

export function downloadTextFile(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
