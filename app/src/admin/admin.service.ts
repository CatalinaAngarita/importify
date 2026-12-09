import { Inject, Injectable } from "@nestjs/common";
import { and, count, eq, gt, lte, sql } from "drizzle-orm";
import { DATABASE } from "../database/database.module";
import { getDb } from "../database/db";
import { appSettings, orders, products } from "../database/schema";

type Db = ReturnType<typeof getDb>;

const DEFAULT_LOW_STOCK_THRESHOLD = 5;

@Injectable()
export class AdminService {
  constructor(@Inject(DATABASE) private readonly db: Db) {}

  /** Ventas (aprobadas), pedidos por estado, stock bajo y agotados. */
  async stats() {
    const [setting] = await this.db
      .select({ value: appSettings.value })
      .from(appSettings)
      .where(eq(appSettings.key, "inventory.low_stock_threshold"))
      .limit(1);
    const lowStockThreshold = Number(setting?.value ?? DEFAULT_LOW_STOCK_THRESHOLD);
    const threshold = Number.isFinite(lowStockThreshold) ? lowStockThreshold : DEFAULT_LOW_STOCK_THRESHOLD;
    const [
      [{ value: ordersCount }],
      byStatus,
      [salesRow],
      lowStock,
      [{ value: outOfStockCount }],
      [{ value: totalProducts }],
      [{ value: inStock }],
      [{ value: lowStockCount }],
      [{ value: activeProducts }],
    ] = await Promise.all([
      this.db.select({ value: count() }).from(orders),
      this.db
        .select({ status: orders.status, value: count() })
        .from(orders)
        .groupBy(orders.status),
      this.db
        .select({ sales: sql<string>`coalesce(sum(${orders.total}), 0)` })
        .from(orders)
        .where(eq(orders.paymentStatus, "APPROVED")),
      this.db
        .select({ id: products.id, name: products.name, sku: products.sku, stock: products.stock })
        .from(products)
        .where(lte(products.stock, threshold))
        .orderBy(products.stock)
        .limit(10),
      this.db.select({ value: count() }).from(products).where(eq(products.stock, 0)),
      this.db.select({ value: count() }).from(products),
      this.db.select({ value: count() }).from(products).where(gt(products.stock, 0)),
      this.db
        .select({ value: count() })
        .from(products)
        .where(and(gt(products.stock, 0), lte(products.stock, threshold))),
      this.db.select({ value: count() }).from(products).where(eq(products.isActive, true)),
    ]);
    return {
      sales: Number(salesRow?.sales ?? 0),
      ordersCount,
      ordersByStatus: Object.fromEntries(byStatus.map((r) => [r.status, r.value])),
      lowStockThreshold: threshold,
      lowStock,
      outOfStock: outOfStockCount,
      totalProducts,
      inStock,
      lowStockCount,
      activeProducts,
    };
  }
}
