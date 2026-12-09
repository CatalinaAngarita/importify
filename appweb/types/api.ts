// Tipos espejo de la API de `app`. Fuente de verdad: app/src.
export interface Paginated<T> {
  data: T[];
  meta: { total: number; page: number; limit: number; pages: number };
}

export interface ApiCategory {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  image?: string | null;
  isActive: boolean;
}

export interface ApiProduct {
  id: string;
  sku: string;
  name: string;
  slug: string;
  shortDescription?: string | null;
  price: string;
  compareAtPrice?: string | null;
  stock: number;
  categoryId?: string | null;
  categoryName?: string | null;
  categorySlug?: string | null;
  isActive: boolean;
  isFeatured: boolean;
  isBestSeller: boolean;
  primaryImage?: string | null;
  primaryImageOriginal?: string | null;
}

export interface ApiProductImage {
  id: string;
  productId: string;
  image: string;
  processedImage: string | null;
  altText: string | null;
  isPrimary: boolean;
  processingStatus: string;
  processingError: string | null;
}

export interface ApiCartItem {
  id: string;
  productId: string;
  quantity: number;
  unitPrice: string;
  productName: string;
  productSlug: string;
  productSku: string;
  productStock?: number;
  productActive?: boolean;
  productCompareAtPrice?: string | null;
  productCategorySlug?: string | null;
  productImage?: string | null;
  productImageOriginal?: string | null;
  subtotal: number;
}

export interface ApiCart {
  id: string;
  userId?: string | null;
  items: ApiCartItem[];
  meta: { count: number; totalQuantity: number; total: number };
}

export interface ApiOrderItem {
  id: string;
  productId?: string | null;
  productName: string;
  sku: string;
  unitPrice: string;
  quantity: number;
  subtotal: string;
}

export interface ApiOrder {
  id: string;
  orderNumber: string;
  status: string;
  subtotal: string;
  shippingCost: string;
  discount: string;
  total: string;
  paymentStatus: string;
  items?: ApiOrderItem[];
  history?: { id: string; fromStatus?: string | null; toStatus: string; reason?: string | null; createdAt?: string }[];
  userId?: string | null;
  createdAt?: string;
  updatedAt?: string;
  source?: string;
  customerName?: string | null;
  customerEmail?: string | null;
  customerPhone?: string | null;
  paymentMethod?: string | null;
  notes?: string | null;
  couponCode?: string | null;
  trackingNumber?: string | null;
  carrier?: string | null;
  shippingAddress?: Record<string, unknown> | null;
}

export interface ApiPayment {
  id: string;
  orderId: string;
  reference: string;
  amountCents: number;
  currency: string;
  status: string;
  wompiTransactionId?: string | null;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export type RequestStatus = "idle" | "loading" | "success" | "error" | "empty";
