import type { ApiProduct } from "./api";

export interface ProductFormValues {
  sku: string;
  name: string;
  slug: string;
  price: string;
  compareAtPrice: string;
  stock: string;
  categoryId: string;
  shortDescription: string;
  isActive: boolean;
  isFeatured: boolean;
  isBestSeller: boolean;
}

export const EMPTY_PRODUCT_FORM: ProductFormValues = {
  sku: "",
  name: "",
  slug: "",
  price: "",
  compareAtPrice: "",
  stock: "0",
  categoryId: "",
  shortDescription: "",
  isActive: true,
  isFeatured: false,
  isBestSeller: false,
};

export interface ProductImportValues {
  sku: string;
  name: string;
  category: string;
  price: string;
  compareAtPrice: string;
  stock: string;
  shortDescription: string;
  isActive: boolean;
  isFeatured: boolean;
  isBestSeller: boolean;
}

export interface ProductImportRow {
  line: number;
  values: ProductImportValues;
  categoryId?: string;
  slug: string;
  errors: string[];
  existingProduct?: ApiProduct;
}

export interface ProductImportSummary {
  created: number;
  updated: number;
  skipped: number;
  failed: number;
  errors: string[];
}
