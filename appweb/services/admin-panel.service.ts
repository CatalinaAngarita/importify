import { apiDelete, apiGet, apiPatch, apiPost } from "./api";

export type PaymentMethod = {
  id: string;
  code: string;
  provider: string;
  displayName: string;
  description?: string | null;
  instructions?: string | null;
  isActive: boolean;
  sortOrder: number;
};

export type Campaign = {
  id: string;
  name: string;
  type: string;
  status: string;
  description?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
  budget?: string | number | null;
  scope?: unknown;
  createdAt?: string;
  updatedAt?: string;
};

export type Coupon = {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  type: string;
  value: string | number;
  minSubtotal: string | number;
  maxDiscount?: string | number | null;
  startsAt?: string | null;
  endsAt?: string | null;
  usageLimit?: number | null;
  perUserLimit?: number | null;
  isActive: boolean;
};

export type MarketingIdea = {
  id: string;
  title: string;
  description?: string | null;
  status: string;
  priority: string;
  campaignId?: string | null;
};

export type NotificationDelivery = {
  id: string;
  notificationId: string;
  channel: string;
  recipient?: string | null;
  status: string;
  error?: string | null;
  createdAt?: string;
};

export type AdminNotification = {
  id: string;
  type: string;
  title: string;
  body?: string | null;
  link?: string | null;
  channel: string;
  readAt?: string | null;
  createdAt?: string;
  userId?: string | null;
};

export type AdminPayment = {
  id: string;
  orderId: string;
  reference: string;
  amountCents: number;
  currency: string;
  status: string;
  paymentMethodType?: string | null;
  customerEmail?: string | null;
  createdAt?: string;
};

export type AdminSetting = {
  key: string;
  value: unknown;
  valueType: string;
  description?: string | null;
  isPublic: boolean;
};

export type AdminReport = {
  sales: number;
  revenue: number;
  ordersCount: number;
  averageTicket: number;
  ordersByStatus: Record<string, number>;
  ordersByPaymentStatus: Record<string, number>;
  paymentsByStatus: Record<string, number>;
  paymentsByMethod: { method: string; count: number }[];
  topProducts: { productName: string; sku: string; quantity: number; revenue: number }[];
  newCustomers: number;
  totalProducts: number;
  inStock: number;
  outOfStock: number;
  activeProducts: number;
  lowStock: { id: string; name: string; sku: string; stock: number }[];
};

export const adminPanelService = {
  listSettings: () => apiGet<AdminSetting[]>("/admin-panel/settings", true),
  listSettingsAudit: () => apiGet<{ id: string; settingKey: string; createdAt?: string }[]>("/admin-panel/settings/audit", true),
  updateSettings: (settings: { key: string; value: unknown }[]) => apiPatch<AdminSetting[]>("/admin-panel/settings", { settings }, true),
  listPublicSettings: () => apiGet<AdminSetting[]>("/admin-panel/settings/public", false),
  systemStatus: () =>
    apiGet<{ emailConfigured: boolean; wompiConfigured: boolean; wompiEventsConfigured: boolean; nodeEnv: string }>(
      "/admin-panel/system-status",
      true,
    ),
  listPaymentMethods: () => apiGet<PaymentMethod[]>("/admin-panel/payment-methods", true),
  listPublicPaymentMethods: () => apiGet<PaymentMethod[]>("/payments/methods", false),
  createPaymentMethod: (data: Partial<PaymentMethod>) => apiPost<PaymentMethod>("/admin-panel/payment-methods", data, true),
  updatePaymentMethod: (id: string, data: Partial<PaymentMethod>) => apiPatch<PaymentMethod>(`/admin-panel/payment-methods/${id}`, data, true),
  listPayments: (params: Record<string, string> = {}) => {
    const qs = new URLSearchParams(params).toString();
    return apiGet<AdminPayment[]>(qs ? `/admin-panel/payments?${qs}` : "/admin-panel/payments", true);
  },
  registerManualPayment: (data: { orderId: string; methodCode: string; amount: number; reference?: string; note?: string }) =>
    apiPost<AdminPayment>("/admin-panel/payments/manual", data, true),
  listCampaigns: () => apiGet<Campaign[]>("/admin-panel/marketing/campaigns", true),
  createCampaign: (data: Partial<Campaign>) => apiPost<Campaign>("/admin-panel/marketing/campaigns", data, true),
  updateCampaign: (id: string, data: Partial<Campaign>) => apiPatch<Campaign>(`/admin-panel/marketing/campaigns/${id}`, data, true),
  removeCampaign: (id: string) => apiDelete<{ deleted: boolean }>(`/admin-panel/marketing/campaigns/${id}`, true),
  listCoupons: () => apiGet<Coupon[]>("/admin-panel/marketing/coupons", true),
  createCoupon: (data: Partial<Coupon>) => apiPost<Coupon>("/admin-panel/marketing/coupons", data, true),
  updateCoupon: (id: string, data: Partial<Coupon>) => apiPatch<Coupon>(`/admin-panel/marketing/coupons/${id}`, data, true),
  removeCoupon: (id: string) => apiDelete<{ deleted: boolean }>(`/admin-panel/marketing/coupons/${id}`, true),
  validateCoupon: (code: string, subtotal = 0) =>
    apiGet<{ valid: boolean; discountAmount: number; freeShipping: boolean }>(
      `/admin-panel/marketing/coupons/validate?code=${encodeURIComponent(code)}&subtotal=${subtotal}`,
      true,
    ),
  listIdeas: () => apiGet<MarketingIdea[]>("/admin-panel/marketing/ideas", true),
  createIdea: (data: Partial<MarketingIdea>) => apiPost<MarketingIdea>("/admin-panel/marketing/ideas", data, true),
  updateIdea: (id: string, data: Partial<MarketingIdea>) => apiPatch<MarketingIdea>(`/admin-panel/marketing/ideas/${id}`, data, true),
  removeIdea: (id: string) => apiDelete<{ deleted: boolean }>(`/admin-panel/marketing/ideas/${id}`, true),
  convertIdeaToCampaign: (id: string) => apiPost<Campaign>(`/admin-panel/marketing/ideas/${id}/convert-to-campaign`, {}, true),
  listPreferences: () => apiGet<Record<string, boolean>>("/admin-panel/notifications/preferences", true),
  updatePreferences: (data: Partial<Record<string, boolean>>) => apiPatch<Record<string, boolean>>("/admin-panel/notifications/preferences", data, true),
  listDeliveries: (params: Record<string, string> = {}) => {
    const qs = new URLSearchParams(params).toString();
    return apiGet<NotificationDelivery[]>(qs ? `/admin-panel/notifications/deliveries?${qs}` : "/admin-panel/notifications/deliveries", true);
  },
  listNotifications: (params: Record<string, string> = {}) => {
    const qs = new URLSearchParams(params).toString();
    return apiGet<AdminNotification[]>(qs ? `/admin-panel/notifications?${qs}` : "/admin-panel/notifications", true);
  },
  unreadCount: () => apiGet<{ count: number }>("/admin-panel/notifications/unread-count", true),
  createNotification: (data: {
    title: string;
    body?: string;
    type?: string;
    link?: string;
    channel?: "IN_APP" | "EMAIL";
    userId?: string;
    recipientEmail?: string;
  }) => apiPost<AdminNotification>("/admin-panel/notifications", data, true),
  markRead: (id: string) => apiPatch<AdminNotification>(`/admin-panel/notifications/${id}/read`, {}, true),
  markAllRead: () => apiPost<{ ok: boolean }>("/admin-panel/notifications/read-all", {}, true),
  retryDelivery: (id: string) => apiPost<{ sent: boolean; error?: string }>(`/admin-panel/notifications/deliveries/${id}/retry`, {}, true),
  reports: (from = "", to = "") => {
    const params = new URLSearchParams();
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    const qs = params.toString();
    return apiGet<AdminReport>(qs ? `/admin-panel/reports?${qs}` : "/admin-panel/reports", true);
  },
};
