import { BadRequestException, Inject, Injectable, NotFoundException, OnModuleInit } from "@nestjs/common";
import { randomUUID } from "crypto";
import { and, count, desc, eq, gte, isNull, like, lte, or, sql, type SQL } from "drizzle-orm";
import { DATABASE } from "../database/database.module";
import { getDb } from "../database/db";
import {
  appSettings,
  coupons,
  couponRedemptions,
  marketingCampaigns,
  marketingIdeas,
  notificationDeliveries,
  notificationPreferences,
  notifications,
  orderItems,
  orders,
  paymentMethods,
  payments,
  products,
  settingsAuditLog,
  users,
} from "../database/schema";
import {
  CreateCampaignDto,
  CreateCouponDto,
  CreateIdeaDto,
  CreateNotificationDto,
  CreatePaymentMethodDto,
  PaymentMethodUpdateDto,
  UpdateCampaignDto,
  UpdateCouponDto,
  UpdateIdeaDto,
} from "./admin-panel.dto";
import { EmailService } from "./email.service";

type Db = ReturnType<typeof getDb>;

const ORDER_STATUSES = ["PENDING", "CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED"] as const;
const PAYMENT_STATUSES = ["PENDING", "APPROVED", "DECLINED", "CANCELLED", "REFUNDED"] as const;
const WOMPI_PAYMENT_STATUSES = ["PENDING", "APPROVED", "DECLINED", "VOIDED", "ERROR"] as const;

const DEFAULT_SETTINGS = [
  { key: "store.free_shipping_threshold", value: 200000, valueType: "number", description: "Compra mínima para envío gratis", isPublic: true },
  { key: "store.shipping_flat", value: 12000, valueType: "number", description: "Costo de envío plano", isPublic: true },
  { key: "store.currency", value: "COP", valueType: "string", description: "Moneda del sistema", isPublic: true },
  { key: "inventory.low_stock_threshold", value: 5, valueType: "number", description: "Umbral de stock bajo", isPublic: false },
  { key: "notifications.in_app_enabled", value: true, valueType: "boolean", description: "Notificaciones internas", isPublic: false },
  { key: "notifications.email_enabled", value: true, valueType: "boolean", description: "Notificaciones por email", isPublic: false },
  { key: "notifications.order_updates", value: true, valueType: "boolean", description: "Avisos de pedidos", isPublic: false },
  { key: "notifications.payments", value: true, valueType: "boolean", description: "Avisos de pagos", isPublic: false },
  { key: "notifications.low_stock", value: true, valueType: "boolean", description: "Avisos de inventario", isPublic: false },
  { key: "notifications.promotions", value: false, valueType: "boolean", description: "Avisos promocionales", isPublic: false },
  { key: "marketing.default_status", value: "DRAFT", valueType: "string", description: "Estado inicial de campañas", isPublic: false },
] as const;

const DEFAULT_PAYMENT_METHODS = [
  { code: "WOMPI", provider: "WOMPI", displayName: "Wompi", description: "Pasarela online con pagos verificados", instructions: "Pago online seguro", isActive: true, sortOrder: 1 },
  { code: "CASH_ON_DELIVERY", provider: "MANUAL", displayName: "Contraentrega", description: "Pago al recibir el pedido", instructions: "Paga cuando recibas tu pedido", isActive: false, sortOrder: 2 },
  { code: "TRANSFER", provider: "MANUAL", displayName: "Transferencia", description: "Transferencia bancaria con registro manual", instructions: "Indica la referencia del pedido en la transferencia", isActive: false, sortOrder: 3 },
] as const;

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

function toDate(value?: string | null) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new BadRequestException(`Fecha inválida: ${value}`);
  return date;
}

function toMoneyString(value: number) {
  return String(round2(Math.max(0, value)));
}

function parseNumber(value: unknown, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeCode(value: string) {
  return value.trim().toUpperCase();
}

@Injectable()
export class AdminPanelService implements OnModuleInit {
  constructor(
    @Inject(DATABASE) private readonly db: Db,
    private readonly email: EmailService,
  ) {}

  async onModuleInit() {
    await this.ensureDefaults();
  }

  async ensureDefaults() {
    const existingSettings = await this.db.select({ key: appSettings.key }).from(appSettings);
    const settingsSet = new Set(existingSettings.map((r) => r.key));
    for (const setting of DEFAULT_SETTINGS) {
      if (settingsSet.has(setting.key)) continue;
      await this.db.insert(appSettings).values(setting);
    }

    const existingMethods = await this.db.select({ code: paymentMethods.code }).from(paymentMethods);
    const methodsSet = new Set(existingMethods.map((r) => r.code));
    for (const method of DEFAULT_PAYMENT_METHODS) {
      if (methodsSet.has(method.code)) continue;
      await this.db.insert(paymentMethods).values(method);
    }

    const [existingCoupon] = await this.db.select({ id: coupons.id }).from(coupons).where(eq(coupons.code, "IMPORTIFY10")).limit(1);
    if (!existingCoupon) {
      await this.db.insert(coupons).values({ id: randomUUID(), code: "IMPORTIFY10", name: "10% Importify", type: "PERCENT", value: "10", minSubtotal: "0", isActive: true });
    }
  }

  async listSettings() {
    await this.ensureDefaults();
    return this.db.select().from(appSettings).orderBy(appSettings.key);
  }

  async listPublicSettings() {
    return this.db.select().from(appSettings).where(eq(appSettings.isPublic, true)).orderBy(appSettings.key);
  }

  async updateSettings(items: { key: string; value: unknown }[], userId?: string) {
    for (const item of items) {
      const [existing] = await this.db.select().from(appSettings).where(eq(appSettings.key, item.key)).limit(1);
      const valueType = typeof item.value === "number" ? "number" : typeof item.value === "boolean" ? "boolean" : "string";
      if (existing) {
        await this.db.insert(settingsAuditLog).values({ id: randomUUID(), settingKey: item.key, oldValue: existing.value, newValue: item.value, changedBy: userId });
        await this.db
          .update(appSettings)
          .set({ value: item.value, valueType, updatedAt: new Date(), updatedBy: userId })
          .where(eq(appSettings.key, item.key));
      } else {
        const known = DEFAULT_SETTINGS.find((s) => s.key === item.key);
        if (!known) throw new BadRequestException(`Ajuste no permitido: ${item.key}`);
        await this.db.insert(appSettings).values({ key: item.key, value: item.value, valueType, description: known.description, isPublic: known.isPublic, updatedBy: userId });
        await this.db.insert(settingsAuditLog).values({ id: randomUUID(), settingKey: item.key, oldValue: null, newValue: item.value, changedBy: userId });
      }
    }
    return this.listSettings();
  }

  async getNumberSetting(key: string, fallback: number) {
    const [row] = await this.db.select({ value: appSettings.value }).from(appSettings).where(eq(appSettings.key, key)).limit(1);
    return parseNumber(row?.value, fallback);
  }

  async listSettingsAudit() {
    return this.db.select().from(settingsAuditLog).orderBy(desc(settingsAuditLog.createdAt)).limit(100);
  }

  async listPaymentMethods(activeOnly = false) {
    await this.ensureDefaults();
    const query = this.db.select().from(paymentMethods);
    if (activeOnly) return query.where(eq(paymentMethods.isActive, true)).orderBy(paymentMethods.sortOrder, paymentMethods.displayName);
    return query.orderBy(paymentMethods.sortOrder, paymentMethods.displayName);
  }

  async createPaymentMethod(dto: CreatePaymentMethodDto) {
    const id = randomUUID();
    await this.db.insert(paymentMethods).values({
      id,
      code: normalizeCode(dto.code),
      provider: dto.provider.toUpperCase(),
      displayName: dto.displayName,
      description: dto.description,
      instructions: dto.instructions,
      isActive: dto.isActive ?? false,
      sortOrder: dto.sortOrder ?? 0,
    });
    const [row] = await this.db.select().from(paymentMethods).where(eq(paymentMethods.id, id)).limit(1);
    return row;
  }

  async updatePaymentMethod(id: string, dto: PaymentMethodUpdateDto) {
    const [existing] = await this.db.select().from(paymentMethods).where(eq(paymentMethods.id, id)).limit(1);
    if (!existing) throw new NotFoundException("Método de pago no encontrado");
    const set: Record<string, unknown> = { updatedAt: new Date() };
    if (dto.displayName !== undefined) set.displayName = dto.displayName;
    if (dto.description !== undefined) set.description = dto.description;
    if (dto.instructions !== undefined) set.instructions = dto.instructions;
    if (dto.isActive !== undefined) set.isActive = dto.isActive;
    if (dto.sortOrder !== undefined) set.sortOrder = dto.sortOrder;
    await this.db.update(paymentMethods).set(set).where(eq(paymentMethods.id, id));
    const [row] = await this.db.select().from(paymentMethods).where(eq(paymentMethods.id, id)).limit(1);
    return row;
  }

  async listCampaigns() {
    return this.db.select().from(marketingCampaigns).orderBy(desc(marketingCampaigns.createdAt));
  }

  async createCampaign(dto: CreateCampaignDto, userId?: string) {
    const id = randomUUID();
    await this.db.insert(marketingCampaigns).values({
      id,
      name: dto.name,
      type: dto.type ?? "DISCOUNT",
      status: (dto.status as never) ?? "DRAFT",
      description: dto.description,
      startsAt: toDate(dto.startsAt),
      endsAt: toDate(dto.endsAt),
      budget: dto.budget !== undefined ? toMoneyString(dto.budget) : undefined,
      scope: dto.scope,
      createdBy: userId,
    });
    return this.getCampaign(id);
  }

  async getCampaign(id: string) {
    const [row] = await this.db.select().from(marketingCampaigns).where(eq(marketingCampaigns.id, id)).limit(1);
    if (!row) throw new NotFoundException("Campaña no encontrada");
    return row;
  }

  async updateCampaign(id: string, dto: UpdateCampaignDto) {
    await this.getCampaign(id);
    const set: Record<string, unknown> = { updatedAt: new Date() };
    if (dto.name !== undefined) set.name = dto.name;
    if (dto.type !== undefined) set.type = dto.type;
    if (dto.status !== undefined) set.status = dto.status;
    if (dto.description !== undefined) set.description = dto.description;
    if (dto.startsAt !== undefined) set.startsAt = toDate(dto.startsAt);
    if (dto.endsAt !== undefined) set.endsAt = toDate(dto.endsAt);
    if (dto.budget !== undefined) set.budget = toMoneyString(dto.budget);
    if (dto.scope !== undefined) set.scope = dto.scope;
    await this.db.update(marketingCampaigns).set(set).where(eq(marketingCampaigns.id, id));
    return this.getCampaign(id);
  }

  async removeCampaign(id: string) {
    await this.getCampaign(id);
    await this.db.delete(marketingCampaigns).where(eq(marketingCampaigns.id, id));
    return { deleted: true, id };
  }

  async listCoupons() {
    await this.ensureDefaults();
    return this.db.select().from(coupons).orderBy(coupons.code);
  }

  async createCoupon(dto: CreateCouponDto) {
    const id = randomUUID();
    await this.db.insert(coupons).values({
      id,
      code: normalizeCode(dto.code ?? ""),
      name: dto.name ?? dto.code ?? "Cupón",
      description: dto.description,
      type: dto.type ?? "PERCENT",
      value: toMoneyString(dto.value ?? 0),
      minSubtotal: toMoneyString(dto.minSubtotal ?? 0),
      maxDiscount: dto.maxDiscount !== undefined ? toMoneyString(dto.maxDiscount) : undefined,
      startsAt: toDate(dto.startsAt),
      endsAt: toDate(dto.endsAt),
      usageLimit: dto.usageLimit,
      perUserLimit: dto.perUserLimit,
      isActive: dto.isActive ?? true,
    });
    return this.getCoupon(id);
  }

  async getCoupon(id: string) {
    const [row] = await this.db.select().from(coupons).where(eq(coupons.id, id)).limit(1);
    if (!row) throw new NotFoundException("Cupón no encontrado");
    return row;
  }

  async updateCoupon(id: string, dto: UpdateCouponDto) {
    await this.getCoupon(id);
    const set: Record<string, unknown> = { updatedAt: new Date() };
    if (dto.code !== undefined) set.code = normalizeCode(dto.code);
    if (dto.name !== undefined) set.name = dto.name;
    if (dto.description !== undefined) set.description = dto.description;
    if (dto.type !== undefined) set.type = dto.type;
    if (dto.value !== undefined) set.value = toMoneyString(dto.value);
    if (dto.minSubtotal !== undefined) set.minSubtotal = toMoneyString(dto.minSubtotal);
    if (dto.maxDiscount !== undefined) set.maxDiscount = toMoneyString(dto.maxDiscount);
    if (dto.startsAt !== undefined) set.startsAt = toDate(dto.startsAt);
    if (dto.endsAt !== undefined) set.endsAt = toDate(dto.endsAt);
    if (dto.usageLimit !== undefined) set.usageLimit = dto.usageLimit;
    if (dto.perUserLimit !== undefined) set.perUserLimit = dto.perUserLimit;
    if (dto.isActive !== undefined) set.isActive = dto.isActive;
    await this.db.update(coupons).set(set).where(eq(coupons.id, id));
    return this.getCoupon(id);
  }

  async removeCoupon(id: string) {
    await this.getCoupon(id);
    await this.db.delete(coupons).where(eq(coupons.id, id));
    return { deleted: true, id };
  }

  async validateCoupon(code: string, subtotal: number, userId?: string) {
    const [coupon] = await this.db.select().from(coupons).where(eq(coupons.code, normalizeCode(code))).limit(1);
    if (!coupon) throw new BadRequestException(`Cupón '${code}' inválido`);
    if (!coupon.isActive) throw new BadRequestException("Cupón inactivo");
    const now = new Date();
    if (coupon.startsAt && coupon.startsAt > now) throw new BadRequestException("Cupón aún no vigente");
    if (coupon.endsAt && coupon.endsAt < now) throw new BadRequestException("Cupón vencido");
    if (subtotal < Number(coupon.minSubtotal)) throw new BadRequestException(`Compra mínima: ${coupon.minSubtotal}`);

    if (coupon.usageLimit !== null && coupon.usageLimit !== undefined) {
      const [[{ value: used }]] = await Promise.all([
        this.db.select({ value: count() }).from(couponRedemptions).where(eq(couponRedemptions.couponId, coupon.id)),
      ]);
      if (Number(used) >= coupon.usageLimit) throw new BadRequestException("Cupón sin disponibilidad");
    }
    if (coupon.perUserLimit && userId) {
      const [{ value: usedByUser }] = await this.db
        .select({ value: count() })
        .from(couponRedemptions)
        .where(and(eq(couponRedemptions.couponId, coupon.id), eq(couponRedemptions.userId, userId)));
      if (Number(usedByUser) >= coupon.perUserLimit) throw new BadRequestException("Límite por usuario alcanzado");
    }

    const value = Number(coupon.value);
    let discountAmount = 0;
    if (coupon.type === "PERCENT") discountAmount = round2(subtotal * value / 100);
    if (coupon.type === "FIXED") discountAmount = round2(value);
    if (coupon.maxDiscount !== null && coupon.maxDiscount !== undefined) discountAmount = Math.min(discountAmount, Number(coupon.maxDiscount));
    discountAmount = Math.min(discountAmount, subtotal);
    return { valid: true, coupon, discountAmount, freeShipping: coupon.type === "FREE_SHIPPING" };
  }

  async listPayments(query: { status?: string; method?: string; orderId?: string } = {}) {
    const filters: SQL[] = [];
    if (query.status) filters.push(eq(payments.status, query.status as never));
    if (query.method) filters.push(eq(payments.paymentMethodType, query.method));
    if (query.orderId) filters.push(eq(payments.orderId, query.orderId));
    return this.db.select().from(payments).where(filters.length ? and(...filters) : undefined).orderBy(desc(payments.createdAt)).limit(200);
  }

  async registerManualPayment(dto: { orderId: string; methodCode: string; amount: number; reference?: string; note?: string }) {
    const [order] = await this.db.select().from(orders).where(eq(orders.id, dto.orderId)).limit(1);
    if (!order) throw new NotFoundException("Pedido no encontrado");
    const [method] = await this.db.select().from(paymentMethods).where(eq(paymentMethods.code, normalizeCode(dto.methodCode))).limit(1);
    if (!method) throw new BadRequestException("Método de pago no encontrado");
    if (method.code === "WOMPI") throw new BadRequestException("Wompi se verifica por webhook; no registrar pago manual");
    const amount = round2(dto.amount);
    const orderTotal = round2(Number(order.total));
    if (amount !== orderTotal) throw new BadRequestException(`El monto debe ser igual al total del pedido: ${orderTotal}`);

    const id = randomUUID();
    const reference = dto.reference?.trim() || `MANUAL-${order.orderNumber}-${Date.now()}`;
    await this.db.insert(payments).values({
      id,
      orderId: order.id,
      reference,
      amountCents: Math.round(amount * 100),
      currency: "COP",
      status: "APPROVED",
      paymentMethodType: method.code,
      customerEmail: order.customerEmail ?? undefined,
      rawResponse: { source: "MANUAL", note: dto.note, methodName: method.displayName },
    });
    await this.db.update(orders).set({ paymentStatus: "APPROVED", paymentMethod: method.code, updatedAt: new Date() }).where(eq(orders.id, order.id));
    const [payment] = await this.db.select().from(payments).where(eq(payments.id, id)).limit(1);
    return payment;
  }

  async listIdeas() {
    return this.db.select().from(marketingIdeas).orderBy(desc(marketingIdeas.createdAt));
  }

  async createIdea(dto: CreateIdeaDto, userId?: string) {
    const id = randomUUID();
    await this.db.insert(marketingIdeas).values({
      id,
      title: dto.title,
      description: dto.description,
      status: (dto.status as never) ?? "IDEA",
      priority: (dto.priority as never) ?? "MEDIUM",
      campaignId: dto.campaignId,
      createdBy: userId,
    });
    return this.getIdea(id);
  }

  async getIdea(id: string) {
    const [row] = await this.db.select().from(marketingIdeas).where(eq(marketingIdeas.id, id)).limit(1);
    if (!row) throw new NotFoundException("Idea no encontrada");
    return row;
  }

  async updateIdea(id: string, dto: UpdateIdeaDto) {
    await this.getIdea(id);
    const set: Record<string, unknown> = { updatedAt: new Date() };
    if (dto.title !== undefined) set.title = dto.title;
    if (dto.description !== undefined) set.description = dto.description;
    if (dto.status !== undefined) set.status = dto.status;
    if (dto.priority !== undefined) set.priority = dto.priority;
    if (dto.campaignId !== undefined) set.campaignId = dto.campaignId;
    await this.db.update(marketingIdeas).set(set).where(eq(marketingIdeas.id, id));
    return this.getIdea(id);
  }

  async removeIdea(id: string) {
    await this.getIdea(id);
    await this.db.delete(marketingIdeas).where(eq(marketingIdeas.id, id));
    return { deleted: true, id };
  }

  async convertIdeaToCampaign(id: string, userId?: string) {
    const idea = await this.getIdea(id);
    const campaign = await this.createCampaign({ name: idea.title, description: idea.description ?? undefined, type: "IDEA", status: "DRAFT" }, userId);
    await this.db.update(marketingIdeas).set({ campaignId: campaign.id, status: "PLANNED", updatedAt: new Date() }).where(eq(marketingIdeas.id, id));
    return campaign;
  }

  async getNotificationPreferences(userId: string) {
    const [existing] = await this.db.select().from(notificationPreferences).where(eq(notificationPreferences.userId, userId)).limit(1);
    if (existing) return existing;
    const id = randomUUID();
    await this.db.insert(notificationPreferences).values({ id, userId });
    const [created] = await this.db.select().from(notificationPreferences).where(eq(notificationPreferences.id, id)).limit(1);
    return created;
  }

  async updateNotificationPreferences(userId: string, dto: Partial<Record<"inAppEnabled" | "emailEnabled" | "orderUpdates" | "payments" | "promotions" | "lowStock", boolean>>) {
    await this.getNotificationPreferences(userId);
    await this.db.update(notificationPreferences).set({ ...dto, updatedAt: new Date() }).where(eq(notificationPreferences.userId, userId));
    return this.getNotificationPreferences(userId);
  }

  async listNotifications(query: { userId?: string; admin?: boolean; unread?: boolean; type?: string } = {}) {
    const filters: SQL[] = [];
    if (!query.admin && query.userId) filters.push(or(eq(notifications.userId, query.userId), isNull(notifications.userId))!);
    if (query.userId && query.admin) filters.push(eq(notifications.userId, query.userId));
    if (query.type) filters.push(eq(notifications.type, query.type));
    if (query.unread) filters.push(isNull(notifications.readAt));
    return this.db.select().from(notifications).where(filters.length ? and(...filters) : undefined).orderBy(desc(notifications.createdAt)).limit(200);
  }

  async unreadCount(userId?: string, admin = false) {
    const filters: SQL[] = [isNull(notifications.readAt)];
    if (!admin && userId) filters.push(or(eq(notifications.userId, userId), isNull(notifications.userId))!);
    const [{ value }] = await this.db.select({ value: count() }).from(notifications).where(and(...filters));
    return { count: Number(value ?? 0) };
  }

  async createNotification(dto: CreateNotificationDto, createdBy?: string) {
    const id = randomUUID();
    let recipient = dto.recipientEmail;
    if (!recipient && dto.userId) {
      const [user] = await this.db.select({ email: users.email }).from(users).where(eq(users.id, dto.userId)).limit(1);
      recipient = user?.email;
    }
    await this.db.insert(notifications).values({
      id,
      userId: dto.userId,
      type: dto.type ?? "INFO",
      title: dto.title,
      body: dto.body,
      link: dto.link,
      data: { ...(dto.data ?? {}), recipientEmail: recipient },
      channel: dto.channel ?? "IN_APP",
      createdBy,
    });
    await this.db.insert(notificationDeliveries).values({ id: randomUUID(), notificationId: id, channel: "IN_APP", recipient, status: "SENT", attemptedAt: new Date(), sentAt: new Date() });
    if (dto.channel === "EMAIL") {
      await this.db.insert(notificationDeliveries).values({ id: randomUUID(), notificationId: id, channel: "EMAIL", recipient, status: "PENDING", attemptedAt: new Date() });
      await this.sendEmailDelivery((await this.db.select().from(notificationDeliveries).where(and(eq(notificationDeliveries.notificationId, id), eq(notificationDeliveries.channel, "EMAIL"))).limit(1))[0]?.id ?? "");
    }
    return this.getNotification(id);
  }

  async getNotification(id: string) {
    const [row] = await this.db.select().from(notifications).where(eq(notifications.id, id)).limit(1);
    if (!row) throw new NotFoundException("Notificación no encontrada");
    return row;
  }

  async markRead(id: string) {
    await this.getNotification(id);
    await this.db.update(notifications).set({ readAt: new Date(), updatedAt: new Date() }).where(eq(notifications.id, id));
    return this.getNotification(id);
  }

  async markAllRead(userId?: string) {
    const filters: SQL[] = [isNull(notifications.readAt)];
    if (userId) filters.push(or(eq(notifications.userId, userId), isNull(notifications.userId))!);
    await this.db.update(notifications).set({ readAt: new Date(), updatedAt: new Date() }).where(and(...filters));
    return { ok: true };
  }

  async listDeliveries(status?: string) {
    return this.db
      .select()
      .from(notificationDeliveries)
      .where(status ? eq(notificationDeliveries.status, status as never) : undefined)
      .orderBy(desc(notificationDeliveries.createdAt))
      .limit(200);
  }

  async sendEmailDelivery(deliveryId: string) {
    if (!deliveryId) return { sent: false, error: "Entrega no encontrada" };
    const [delivery] = await this.db.select().from(notificationDeliveries).where(eq(notificationDeliveries.id, deliveryId)).limit(1);
    if (!delivery) throw new NotFoundException("Entrega no encontrada");
    if (delivery.channel !== "EMAIL") throw new BadRequestException("La entrega no es por email");
    const notification = await this.getNotification(delivery.notificationId);
    try {
      const result = await this.email.send(delivery.recipient ?? "", notification.title, `${notification.body ?? ""}${notification.link ? `\n\n${notification.link}` : ""}`);
      if (!result.sent) throw new Error(result.error ?? "No se pudo enviar");
      await this.db.update(notificationDeliveries).set({ status: "SENT", error: null, attemptedAt: new Date(), sentAt: new Date() }).where(eq(notificationDeliveries.id, deliveryId));
      return { sent: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Error enviando email";
      await this.db.update(notificationDeliveries).set({ status: "FAILED", error: message, attemptedAt: new Date() }).where(eq(notificationDeliveries.id, deliveryId));
      return { sent: false, error: message };
    }
  }

  async reports(from?: string, to?: string) {
    const fromDate = from ? new Date(from) : undefined;
    const toDateValue = to ? new Date(to) : undefined;
    if (fromDate && Number.isNaN(fromDate.getTime())) throw new BadRequestException("Fecha inicial inválida");
    if (toDateValue && Number.isNaN(toDateValue.getTime())) throw new BadRequestException("Fecha final inválida");

    const orderFilters: SQL[] = [];
    if (fromDate) orderFilters.push(gte(orders.createdAt, fromDate));
    if (toDateValue) orderFilters.push(lte(orders.createdAt, toDateValue));
    const orderWhere = orderFilters.length ? and(...orderFilters) : undefined;
    const approvedFilters = [eq(orders.paymentStatus, "APPROVED"), ...orderFilters];
    const approvedWhere = and(...approvedFilters);

    const [lowStockSetting] = await this.db
      .select({ value: appSettings.value })
      .from(appSettings)
      .where(eq(appSettings.key, "inventory.low_stock_threshold"))
      .limit(1);
    const parsedLowStockThreshold = Number(lowStockSetting?.value ?? 5);
    const lowStockThreshold = Number.isFinite(parsedLowStockThreshold) ? parsedLowStockThreshold : 5;

    const paymentFilters: SQL[] = [];
    if (fromDate) paymentFilters.push(gte(payments.createdAt, fromDate));
    if (toDateValue) paymentFilters.push(lte(payments.createdAt, toDateValue));
    const paymentWhere = paymentFilters.length ? and(...paymentFilters) : undefined;

    const userFilters: SQL[] = [];
    if (fromDate) userFilters.push(gte(users.createdAt, fromDate));
    if (toDateValue) userFilters.push(lte(users.createdAt, toDateValue));
    const userWhere = userFilters.length ? and(...userFilters) : undefined;

    const [
      [{ value: ordersCount }],
      [salesRow],
      byOrderStatus,
      byPaymentStatus,
      rawPaymentsByStatus,
      paymentsByMethod,
      topProducts,
      [{ value: newCustomers }],
      [{ value: totalProducts }],
      [{ value: inStock }],
      [{ value: outOfStock }],
      [{ value: activeProducts }],
      lowStock,
    ] = await Promise.all([
      this.db.select({ value: count() }).from(orders).where(orderWhere),
      this.db.select({ value: sql<string>`coalesce(sum(${orders.total}), 0)` }).from(orders).where(approvedWhere),
      this.db.select({ status: orders.status, value: count() }).from(orders).where(orderWhere).groupBy(orders.status),
      this.db.select({ status: orders.paymentStatus, value: count() }).from(orders).where(orderWhere).groupBy(orders.paymentStatus),
      this.db.select({ status: payments.status, value: count() }).from(payments).where(paymentWhere).groupBy(payments.status),
      this.db.select({ method: sql<string>`coalesce(${payments.paymentMethodType}, 'Sin método')`, value: count() }).from(payments).where(paymentWhere).groupBy(payments.paymentMethodType),
      this.db
        .select({
          productName: orderItems.productName,
          sku: orderItems.sku,
          quantity: sql<string>`coalesce(sum(${orderItems.quantity}), 0)`,
          revenue: sql<string>`coalesce(sum(${orderItems.subtotal}), 0)`,
        })
        .from(orderItems)
        .innerJoin(orders, eq(orderItems.orderId, orders.id))
        .where(orderWhere)
        .groupBy(orderItems.productName, orderItems.sku)
        .orderBy(sql`sum(${orderItems.quantity}) desc`)
        .limit(10),
      this.db.select({ value: count() }).from(users).where(userWhere),
      this.db.select({ value: count() }).from(products),
      this.db.select({ value: count() }).from(products).where(gte(products.stock, 1)),
      this.db.select({ value: count() }).from(products).where(eq(products.stock, 0)),
      this.db.select({ value: count() }).from(products).where(eq(products.isActive, true)),
      this.db.select({ id: products.id, name: products.name, sku: products.sku, stock: products.stock }).from(products).where(lte(products.stock, lowStockThreshold)).orderBy(products.stock).limit(10),
    ]);

    const sales = Number(salesRow?.value ?? 0);
    const totalOrders = Number(ordersCount ?? 0);
    const ordersByStatus: Record<string, number> = Object.fromEntries(ORDER_STATUSES.map((s) => [s, 0]));
    const ordersByPaymentStatus: Record<string, number> = Object.fromEntries(PAYMENT_STATUSES.map((s) => [s, 0]));
    const paymentsByStatus: Record<string, number> = Object.fromEntries(WOMPI_PAYMENT_STATUSES.map((s) => [s, 0]));
    for (const row of byOrderStatus) ordersByStatus[row.status] = Number(row.value ?? 0);
    for (const row of byPaymentStatus) ordersByPaymentStatus[row.status] = Number(row.value ?? 0);
    for (const row of rawPaymentsByStatus) paymentsByStatus[row.status] = Number(row.value ?? 0);

    return {
      period: { from: fromDate ?? null, to: toDateValue ?? null },
      sales,
      revenue: sales,
      ordersCount: totalOrders,
      averageTicket: totalOrders > 0 ? round2(sales / totalOrders) : 0,
      ordersByStatus,
      ordersByPaymentStatus,
      paymentsByStatus,
      paymentsByMethod: paymentsByMethod.map((r) => ({ method: r.method, count: Number(r.value ?? 0) })),
      topProducts: topProducts.map((r) => ({ ...r, quantity: Number(r.quantity ?? 0), revenue: Number(r.revenue ?? 0) })),
      newCustomers: Number(newCustomers ?? 0),
      totalProducts: Number(totalProducts ?? 0),
      inStock: Number(inStock ?? 0),
      outOfStock: Number(outOfStock ?? 0),
      activeProducts: Number(activeProducts ?? 0),
      lowStock,
    };
  }
}
