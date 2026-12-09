import { apiGet, apiPatch, apiPost } from "./api";
import type { ApiOrder, Paginated } from "@/types/api";

export type ManualOrderPayload = {
  userId?: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  items: { productId: string; quantity: number }[];
  shippingAddress?: Record<string, unknown>;
  shippingCost?: number;
  discountCode?: string;
  paymentMethod?: string;
  notes?: string;
};

export const ordersService = {
  list(params: Record<string, string | number> = {}, auth = true) {
    const qs = new URLSearchParams(
      Object.entries(params).map(([k, v]) => [k, String(v)]),
    ).toString();
    return apiGet<Paginated<ApiOrder>>(qs ? `/orders?${qs}` : "/orders", auth);
  },
  get(id: string, auth = true) {
    return apiGet<ApiOrder>(`/orders/${id}`, auth);
  },
  create(data: {
    cartId?: string;
    items?: { productId: string; quantity: number }[];
    discountCode?: string;
    shippingAddress?: Record<string, unknown>;
    paymentMethod?: string;
  }) {
    return apiPost<ApiOrder>("/orders", data);
  },
  createManual(data: ManualOrderPayload) {
    return apiPost<ApiOrder>("/orders/admin/manual", data, true);
  },
  // Administración (requiere JWT ADMIN).
  updateStatus(id: string, status: string, details: { reason?: string; trackingNumber?: string; carrier?: string } = {}) {
    return apiPatch<ApiOrder>(`/orders/${id}/status`, { status, ...details }, true);
  },
};
