import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { randomUUID } from "crypto";
import { and, count, desc, eq, gte, like, lte, or, type SQL } from "drizzle-orm";
import { DATABASE } from "../database/database.module";
import { getDb } from "../database/db";
import {
  appSettings,
  cartItems,
  carts,
  coupons,
  couponRedemptions,
  inventoryMovements,
  notifications,
  orderItems,
  orderStatusHistory,
  orders,
  products,
  users,
  type OrderStatus,
} from "../database/schema";
import { paginated, PaginationQueryDto } from "../common/dto/pagination.dto";
import { AdminCreateOrderDto, CreateOrderDto } from "./dto/order.dto";

type Db = ReturnType<typeof getDb>;

// Reglas de negocio backend (nunca confiar en appweb):

const NEXT_STATUS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["PROCESSING", "CANCELLED"],
  PROCESSING: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["DELIVERED"],
  DELIVERED: [],
  CANCELLED: [],
};

@Injectable()
export class OrdersService {
  constructor(@Inject(DATABASE) private readonly db: Db) {}

  private async numberSetting(key: string, fallback: number) {
    const [row] = await this.db.select({ value: appSettings.value }).from(appSettings).where(eq(appSettings.key, key)).limit(1);
    const value = Number(row?.value ?? fallback);
    return Number.isFinite(value) ? value : fallback;
  }

  async findAll(
    query: PaginationQueryDto & {
      userId?: string;
      status?: OrderStatus;
      paymentStatus?: string;
      source?: string;
      from?: string;
      to?: string;
    },
  ) {
    const filters: SQL[] = [];
    if (query.userId) filters.push(eq(orders.userId, query.userId));
    if (query.status) filters.push(eq(orders.status, query.status));
    if (query.paymentStatus) filters.push(eq(orders.paymentStatus, query.paymentStatus as never));
    if (query.source) filters.push(eq(orders.source, query.source as never));
    if (query.from) filters.push(gte(orders.createdAt, new Date(query.from)));
    if (query.to) filters.push(lte(orders.createdAt, new Date(query.to)));
    if (query.q) {
      const pattern = `%${query.q}%`;
      filters.push(
        or(
          like(orders.orderNumber, pattern),
          like(orders.customerName, pattern),
          like(orders.customerEmail, pattern),
          like(orders.customerPhone, pattern),
        )!,
      );
    }
    const where = filters.length ? and(...filters) : undefined;
    const [rows, [{ value: total }]] = await Promise.all([
      this.db.select().from(orders).where(where).orderBy(desc(orders.createdAt)).limit(query.limit).offset(query.offset),
      this.db.select({ value: count() }).from(orders).where(where),
    ]);
    return paginated(rows, total, query.page, query.limit);
  }

  async findOne(id: string) {
    const [order] = await this.db.select().from(orders).where(eq(orders.id, id)).limit(1);
    if (!order) throw new NotFoundException(`Pedido ${id} no encontrado`);
    const [items, history] = await Promise.all([
      this.db.select().from(orderItems).where(eq(orderItems.orderId, id)),
      this.db.select().from(orderStatusHistory).where(eq(orderStatusHistory.orderId, id)).orderBy(orderStatusHistory.createdAt),
    ]);
    return { ...order, items, history };
  }

  /** Crea el pedido calculando todo en backend, descuenta stock y vacía carrito. */
  async create(dto: CreateOrderDto) {
    // Resolver líneas solicitadas: desde carrito o lista directa (solo productId+quantity).
    let lines: { productId: string; quantity: number }[] = dto.items ?? [];
    let cartId: string | undefined = dto.cartId;
    if (cartId) {
      const [cart] = await this.db.select().from(carts).where(eq(carts.id, cartId)).limit(1);
      if (!cart) throw new NotFoundException(`Carrito ${cartId} no encontrado`);
      const cis = await this.db.select().from(cartItems).where(eq(cartItems.cartId, cartId));
      if (!cis.length) throw new BadRequestException("El carrito está vacío");
      lines = cis.map((c) => ({ productId: c.productId, quantity: c.quantity }));
    }
    if (!lines.length) throw new BadRequestException("El pedido requiere al menos un ítem");
    for (const l of lines) {
      if (!Number.isInteger(l.quantity) || l.quantity < 1) {
        throw new BadRequestException("Cada quantity debe ser un entero >= 1");
      }
    }

    return this.db.transaction(async (tx) => {
      // Snapshot + validación de stock con precios backend.
      let subtotal = 0;
      const snapshots: {
        productId: string; productName: string; sku: string; unitPrice: number; quantity: number; subtotal: number;
      }[] = [];
      for (const l of lines) {
        // Bloqueo de fila (FOR UPDATE) dentro de la transacción: evita
        // condiciones de carrera entre checkouts concurrentes del mismo producto.
        const [p] = await tx
          .select()
          .from(products)
          .where(eq(products.id, l.productId))
          .limit(1)
          .for("update");
        if (!p) throw new NotFoundException(`Producto ${l.productId} no encontrado`);
        if (!p.isActive) throw new BadRequestException(`Producto '${p.name}' no disponible`);
        if (l.quantity > p.stock) {
          throw new BadRequestException(`Stock insuficiente para '${p.name}': disponible ${p.stock}, solicitado ${l.quantity}`);
        }
        const unit = Number(p.price);
        const lineSub = unit * l.quantity;
        subtotal += lineSub;
        snapshots.push({ productId: p.id, productName: p.name, sku: p.sku, unitPrice: unit, quantity: l.quantity, subtotal: lineSub });
      }

      let discount = 0;
      let freeShipping = false;
      let appliedCouponId: string | null = null;
      let appliedCouponCode: string | null = null;
      if (dto.discountCode) {
        const code = dto.discountCode.trim().toUpperCase();
        const [coupon] = await tx.select().from(coupons).where(eq(coupons.code, code)).limit(1);
        if (!coupon) throw new BadRequestException(`Cupón '${dto.discountCode}' inválido`);
        if (!coupon.isActive) throw new BadRequestException("Cupón inactivo");
        const now = new Date();
        if (coupon.startsAt && coupon.startsAt > now) throw new BadRequestException("Cupón aún no vigente");
        if (coupon.endsAt && coupon.endsAt < now) throw new BadRequestException("Cupón vencido");
        if (subtotal < Number(coupon.minSubtotal)) throw new BadRequestException(`Compra mínima: ${coupon.minSubtotal}`);
        if (coupon.usageLimit !== null && coupon.usageLimit !== undefined) {
          const [{ value: used }] = await tx.select({ value: count() }).from(couponRedemptions).where(eq(couponRedemptions.couponId, coupon.id));
          if (Number(used ?? 0) >= coupon.usageLimit) throw new BadRequestException("Cupón sin disponibilidad");
        }
        if (coupon.perUserLimit && dto.userId) {
          const [{ value: usedByUser }] = await tx
            .select({ value: count() })
            .from(couponRedemptions)
            .where(and(eq(couponRedemptions.couponId, coupon.id), eq(couponRedemptions.userId, dto.userId)));
          if (Number(usedByUser ?? 0) >= coupon.perUserLimit) throw new BadRequestException("Límite por usuario alcanzado");
        }
        const couponValue = Number(coupon.value);
        if (coupon.type === "PERCENT") discount = subtotal * couponValue / 100;
        if (coupon.type === "FIXED") discount = couponValue;
        if (coupon.type === "FREE_SHIPPING") freeShipping = true;
        if (coupon.maxDiscount !== null && coupon.maxDiscount !== undefined) discount = Math.min(discount, Number(coupon.maxDiscount));
        discount = Math.min(Math.round(discount * 100) / 100, subtotal);
        appliedCouponId = coupon.id;
        appliedCouponCode = coupon.code;
      }
      const freeShippingThreshold = await this.numberSetting("store.free_shipping_threshold", 200000);
      const shippingFlat = await this.numberSetting("store.shipping_flat", 12000);
      const shippingCost = freeShipping || subtotal - discount >= freeShippingThreshold || subtotal === 0 ? 0 : shippingFlat;
      const total = Math.round((subtotal - discount + shippingCost) * 100) / 100;

      const orderNumber = `IMP-${new Date().getFullYear()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
      const orderId = randomUUID();
      await tx
        .insert(orders)
        .values({
          id: orderId,
          orderNumber,
          userId: dto.userId,
          status: "PENDING",
          subtotal: String(subtotal),
          shippingCost: String(shippingCost),
          discount: String(discount),
          total: String(total),
          paymentStatus: "PENDING",
          shippingAddress: dto.shippingAddress as never,
          source: "WEB",
          paymentMethod: dto.paymentMethod ?? "WOMPI",
          couponCode: appliedCouponCode,
        });
      const [order] = await tx.select().from(orders).where(eq(orders.id, orderId)).limit(1);

      await tx.insert(orderItems).values(
        snapshots.map((s) => ({
          orderId: order.id,
          productId: s.productId,
          productName: s.productName,
          sku: s.sku,
          unitPrice: String(s.unitPrice),
          quantity: s.quantity,
          subtotal: String(s.subtotal),
        })),
      );
      await tx.insert(orderStatusHistory).values({ id: randomUUID(), orderId, toStatus: "PENDING", reason: "Pedido web" });
      await tx.insert(notifications).values({
        id: randomUUID(),
        type: "ORDER",
        title: "Nuevo pedido",
        body: `Pedido ${orderNumber} recibido`,
        link: "/admin/orders",
        data: { orderId, orderNumber },
        channel: "IN_APP",
      });
      if (appliedCouponId) {
        await tx.insert(couponRedemptions).values({
          id: randomUUID(),
          couponId: appliedCouponId,
          orderId,
          userId: dto.userId,
          email: dto.userId ? undefined : undefined,
          discountAmount: String(discount),
        });
      }

      // Descuento de stock + movimientos SALE en la misma transacción.
      // Las filas ya están bloqueadas (FOR UPDATE) desde la validación.
      for (const s of snapshots) {
        const [p] = await tx.select().from(products).where(eq(products.id, s.productId)).limit(1);
        const newStock = p!.stock - s.quantity;
        await tx.update(products).set({ stock: newStock, updatedAt: new Date() }).where(eq(products.id, s.productId));
        await tx.insert(inventoryMovements).values({
          productId: s.productId,
          movementType: "SALE",
          quantity: -s.quantity,
          previousStock: p!.stock,
          newStock,
          reason: `Pedido ${orderNumber}`,
          reference: order.id,
        });
      }

      if (cartId) await tx.delete(cartItems).where(eq(cartItems.cartId, cartId));

      return { ...order, items: snapshots };
    });
  }

  async createManual(dto: AdminCreateOrderDto, createdBy?: string) {
    if (!dto.items?.length) throw new BadRequestException("El pedido requiere al menos un ítem");
    for (const item of dto.items) {
      if (!Number.isInteger(item.quantity) || item.quantity < 1) throw new BadRequestException("Cada quantity debe ser un entero >= 1");
    }

    let customerName = dto.customerName?.trim() || undefined;
    let customerEmail = dto.customerEmail?.trim() || undefined;
    let customerPhone = dto.customerPhone?.trim() || undefined;
    if (dto.userId) {
      const [user] = await this.db.select().from(users).where(eq(users.id, dto.userId)).limit(1);
      if (!user) throw new NotFoundException(`Cliente ${dto.userId} no encontrado`);
      if (!user.isActive) throw new BadRequestException("Cliente inactivo");
      customerName = customerName ?? ([user.firstName, user.lastName].filter(Boolean).join(" ").trim() || user.email);
      customerEmail = customerEmail ?? user.email;
    }
    if (!dto.userId && !customerName) throw new BadRequestException("El cliente invitado requiere nombre");

    const createdOrderId = await this.db.transaction(async (tx) => {
      let subtotal = 0;
      const snapshots: { productId: string; productName: string; sku: string; unitPrice: number; quantity: number; subtotal: number }[] = [];
      for (const item of dto.items) {
        const [p] = await tx.select().from(products).where(eq(products.id, item.productId)).limit(1).for("update");
        if (!p) throw new NotFoundException(`Producto ${item.productId} no encontrado`);
        if (!p.isActive) throw new BadRequestException(`Producto '${p.name}' no disponible`);
        if (item.quantity > p.stock) throw new BadRequestException(`Stock insuficiente para '${p.name}'`);
        const unit = Number(p.price);
        const lineSubtotal = unit * item.quantity;
        subtotal += lineSubtotal;
        snapshots.push({ productId: p.id, productName: p.name, sku: p.sku, unitPrice: unit, quantity: item.quantity, subtotal: lineSubtotal });
      }

      let discount = 0;
      let freeShipping = false;
      let appliedCouponId: string | null = null;
      let appliedCouponCode: string | null = null;
      if (dto.discountCode) {
        const code = dto.discountCode.trim().toUpperCase();
        const [coupon] = await tx.select().from(coupons).where(eq(coupons.code, code)).limit(1);
        if (!coupon) throw new BadRequestException(`Cupón '${dto.discountCode}' inválido`);
        if (!coupon.isActive) throw new BadRequestException("Cupón inactivo");
        if (subtotal < Number(coupon.minSubtotal)) throw new BadRequestException(`Compra mínima: ${coupon.minSubtotal}`);
        const couponValue = Number(coupon.value);
        if (coupon.type === "PERCENT") discount = subtotal * couponValue / 100;
        if (coupon.type === "FIXED") discount = couponValue;
        if (coupon.type === "FREE_SHIPPING") freeShipping = true;
        if (coupon.maxDiscount !== null && coupon.maxDiscount !== undefined) discount = Math.min(discount, Number(coupon.maxDiscount));
        discount = Math.min(Math.round(discount * 100) / 100, subtotal);
        appliedCouponId = coupon.id;
        appliedCouponCode = coupon.code;
      }

      const freeShippingThreshold = await this.numberSetting("store.free_shipping_threshold", 200000);
      const shippingFlat = await this.numberSetting("store.shipping_flat", 12000);
      const calculatedShipping = freeShipping || subtotal - discount >= freeShippingThreshold || subtotal === 0 ? 0 : shippingFlat;
      const shippingCost = Math.round((dto.shippingCost ?? calculatedShipping) * 100) / 100;
      const total = Math.max(0, Math.round((subtotal - discount + shippingCost) * 100) / 100);
      const orderNumber = `IMP-M-${new Date().getFullYear()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
      const orderId = randomUUID();
      await tx.insert(orders).values({
        id: orderId,
        orderNumber,
        userId: dto.userId,
        status: "PENDING",
        subtotal: String(subtotal),
        shippingCost: String(shippingCost),
        discount: String(discount),
        total: String(total),
        paymentStatus: "PENDING",
        shippingAddress: dto.shippingAddress as never,
        source: "MANUAL",
        customerName,
        customerEmail,
        customerPhone,
        paymentMethod: dto.paymentMethod ?? "WOMPI",
        couponCode: appliedCouponCode,
        notes: dto.notes,
        createdBy,
      });
      await tx.insert(orderItems).values(
        snapshots.map((s) => ({
          orderId,
          productId: s.productId,
          productName: s.productName,
          sku: s.sku,
          unitPrice: String(s.unitPrice),
          quantity: s.quantity,
          subtotal: String(s.subtotal),
        })),
      );
      await tx.insert(orderStatusHistory).values({ id: randomUUID(), orderId, toStatus: "PENDING", changedBy: createdBy, reason: "Pedido manual" });
      await tx.insert(notifications).values({
        id: randomUUID(),
        type: "ORDER",
        title: "Nuevo pedido manual",
        body: `Pedido ${orderNumber} creado`,
        link: "/admin/orders",
        data: { orderId, orderNumber, source: "MANUAL" },
        channel: "IN_APP",
        createdBy,
      });
      if (appliedCouponId) {
        await tx.insert(couponRedemptions).values({
          id: randomUUID(),
          couponId: appliedCouponId,
          orderId,
          userId: dto.userId,
          email: customerEmail,
          discountAmount: String(discount),
        });
      }
      for (const s of snapshots) {
        const [p] = await tx.select().from(products).where(eq(products.id, s.productId)).limit(1);
        const previousStock = p?.stock ?? 0;
        const newStock = previousStock - s.quantity;
        await tx.update(products).set({ stock: newStock, updatedAt: new Date() }).where(eq(products.id, s.productId));
        await tx.insert(inventoryMovements).values({
          productId: s.productId,
          movementType: "SALE",
          quantity: -s.quantity,
          previousStock,
          newStock,
          reason: `Pedido ${orderNumber}`,
          reference: orderId,
          createdBy,
        });
      }
      return orderId;
    });
    return this.findOne(createdOrderId);
  }

  /** Cambia de estado con transiciones válidas; CANCELLED restaura stock. */
  async updateStatus(
    id: string,
    status: OrderStatus,
    options: { reason?: string; trackingNumber?: string; carrier?: string; changedBy?: string } = {},
  ) {
    const [order] = await this.db.select().from(orders).where(eq(orders.id, id)).limit(1);
    if (!order) throw new NotFoundException(`Pedido ${id} no encontrado`);
    if (order.status === status) {
      const set: Record<string, unknown> = { updatedAt: new Date() };
      if (options.trackingNumber !== undefined) set.trackingNumber = options.trackingNumber;
      if (options.carrier !== undefined) set.carrier = options.carrier;
      await this.db.update(orders).set(set).where(eq(orders.id, id));
      return this.findOne(id);
    }
    if (!NEXT_STATUS[order.status].includes(status)) {
      throw new BadRequestException(`Transición inválida: ${order.status} → ${status}`);
    }
    return this.db.transaction(async (tx) => {
      if (status === "CANCELLED" && order.status !== "CANCELLED") {
        const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, id));
        for (const it of items) {
          if (!it.productId) continue;
          const [p] = await tx.select().from(products).where(eq(products.id, it.productId)).limit(1);
          if (!p) continue;
          const newStock = p.stock + it.quantity;
          await tx.update(products).set({ stock: newStock, updatedAt: new Date() }).where(eq(products.id, it.productId));
          await tx.insert(inventoryMovements).values({
            productId: it.productId,
            movementType: "CANCELLATION",
            quantity: it.quantity,
            previousStock: p.stock,
            newStock,
            reason: `Cancelación pedido ${order.orderNumber}`,
            reference: order.id,
          });
        }
      }
      const set: Record<string, unknown> = { status, updatedAt: new Date() };
      if (options.trackingNumber !== undefined) set.trackingNumber = options.trackingNumber;
      if (options.carrier !== undefined) set.carrier = options.carrier;
      if (status === "CANCELLED") set.cancelReason = options.reason;
      if (status === "SHIPPED") set.shippedAt = new Date();
      if (status === "DELIVERED") set.deliveredAt = new Date();
      await tx.update(orders).set(set).where(eq(orders.id, id));
      await tx.insert(orderStatusHistory).values({
        id: randomUUID(),
        orderId: id,
        fromStatus: order.status,
        toStatus: status,
        changedBy: options.changedBy,
        reason: options.reason,
      });
      await tx.insert(notifications).values({
        id: randomUUID(),
        type: "ORDER",
        title: `Pedido ${order.orderNumber}: ${status}`,
        body: options.reason ?? `Cambio de ${order.status} a ${status}`,
        link: "/admin/orders",
        data: { orderId: id, orderNumber: order.orderNumber, status },
        channel: "IN_APP",
        createdBy: options.changedBy,
      });
    }).then(() => this.findOne(id));
  }
}
