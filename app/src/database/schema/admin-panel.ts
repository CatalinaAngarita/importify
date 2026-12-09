import {
  boolean,
  datetime,
  decimal,
  index,
  int,
  mysqlEnum,
  mysqlTable,
  text,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";
import { jsonCol, timestampCol, uuidCol, uuidPk } from "./columns";
import { orders } from "./order";
import { users } from "./users";

export const appSettings = mysqlTable(
  "app_settings",
  {
    key: varchar("setting_key", { length: 120 }).primaryKey(),
    value: jsonCol("value").notNull(),
    valueType: varchar("value_type", { length: 30 }).notNull().default("string"),
    description: text("description"),
    isPublic: boolean("is_public").notNull().default(false),
    updatedBy: uuidCol("updated_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestampCol("created_at"),
    updatedAt: timestampCol("updated_at"),
  },
  (t) => [index("app_settings_public_idx").on(t.isPublic)],
);

export const settingsAuditLog = mysqlTable(
  "settings_audit_log",
  {
    id: uuidPk(),
    settingKey: varchar("setting_key", { length: 120 }).notNull(),
    oldValue: jsonCol("old_value"),
    newValue: jsonCol("new_value"),
    changedBy: uuidCol("changed_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestampCol("created_at"),
  },
  (t) => [
    index("settings_audit_key_idx").on(t.settingKey),
    index("settings_audit_created_idx").on(t.createdAt),
  ],
);

export const paymentMethods = mysqlTable(
  "payment_methods",
  {
    id: uuidPk(),
    code: varchar("code", { length: 40 }).notNull(),
    provider: varchar("provider", { length: 40 }).notNull().default("MANUAL"),
    displayName: varchar("display_name", { length: 120 }).notNull(),
    description: text("description"),
    instructions: text("instructions"),
    isActive: boolean("is_active").notNull().default(false),
    sortOrder: int("sort_order").notNull().default(0),
    createdAt: timestampCol("created_at"),
    updatedAt: timestampCol("updated_at"),
  },
  (t) => [
    uniqueIndex("payment_methods_code_uidx").on(t.code),
    index("payment_methods_active_idx").on(t.isActive),
  ],
);

export const coupons = mysqlTable(
  "coupons",
  {
    id: uuidPk(),
    code: varchar("code", { length: 30 }).notNull(),
    name: varchar("name", { length: 120 }).notNull(),
    description: text("description"),
    type: mysqlEnum("type", ["PERCENT", "FIXED", "FREE_SHIPPING"]).notNull().default("PERCENT"),
    value: decimal("value", { precision: 12, scale: 2 }).notNull().default("0"),
    minSubtotal: decimal("min_subtotal", { precision: 12, scale: 2 }).notNull().default("0"),
    maxDiscount: decimal("max_discount", { precision: 12, scale: 2 }),
    startsAt: datetime("starts_at", { mode: "date" }),
    endsAt: datetime("ends_at", { mode: "date" }),
    usageLimit: int("usage_limit"),
    perUserLimit: int("per_user_limit"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestampCol("created_at"),
    updatedAt: timestampCol("updated_at"),
  },
  (t) => [
    uniqueIndex("coupons_code_uidx").on(t.code),
    index("coupons_active_idx").on(t.isActive),
  ],
);

export const couponRedemptions = mysqlTable(
  "coupon_redemptions",
  {
    id: uuidPk(),
    couponId: uuidCol("coupon_id")
      .notNull()
      .references(() => coupons.id, { onDelete: "cascade" }),
    orderId: uuidCol("order_id").references(() => orders.id, { onDelete: "set null" }),
    userId: uuidCol("user_id").references(() => users.id, { onDelete: "set null" }),
    email: varchar("email", { length: 255 }),
    discountAmount: decimal("discount_amount", { precision: 12, scale: 2 }).notNull().default("0"),
    createdAt: timestampCol("created_at"),
  },
  (t) => [
    uniqueIndex("coupon_redemptions_order_uidx").on(t.orderId),
    index("coupon_redemptions_coupon_idx").on(t.couponId),
    index("coupon_redemptions_user_idx").on(t.userId),
  ],
);

export const marketingCampaigns = mysqlTable(
  "marketing_campaigns",
  {
    id: uuidPk(),
    name: varchar("name", { length: 160 }).notNull(),
    type: varchar("type", { length: 60 }).notNull().default("DISCOUNT"),
    status: mysqlEnum("status", ["DRAFT", "ACTIVE", "PAUSED", "ENDED"]).notNull().default("DRAFT"),
    description: text("description"),
    startsAt: datetime("starts_at", { mode: "date" }),
    endsAt: datetime("ends_at", { mode: "date" }),
    budget: decimal("budget", { precision: 12, scale: 2 }),
    scope: jsonCol("scope"),
    createdBy: uuidCol("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestampCol("created_at"),
    updatedAt: timestampCol("updated_at"),
  },
  (t) => [
    index("marketing_campaigns_status_idx").on(t.status),
    index("marketing_campaigns_dates_idx").on(t.startsAt, t.endsAt),
  ],
);

export const marketingIdeas = mysqlTable(
  "marketing_ideas",
  {
    id: uuidPk(),
    title: varchar("title", { length: 160 }).notNull(),
    description: text("description"),
    status: mysqlEnum("status", ["IDEA", "PLANNED", "IN_PROGRESS", "DONE", "DISCARDED"])
      .notNull()
      .default("IDEA"),
    priority: mysqlEnum("priority", ["LOW", "MEDIUM", "HIGH"]).notNull().default("MEDIUM"),
    campaignId: uuidCol("campaign_id").references(() => marketingCampaigns.id, { onDelete: "set null" }),
    createdBy: uuidCol("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestampCol("created_at"),
    updatedAt: timestampCol("updated_at"),
  },
  (t) => [
    index("marketing_ideas_status_idx").on(t.status),
    index("marketing_ideas_campaign_idx").on(t.campaignId),
  ],
);

export const notifications = mysqlTable(
  "notifications",
  {
    id: uuidPk(),
    userId: uuidCol("user_id").references(() => users.id, { onDelete: "cascade" }),
    type: varchar("type", { length: 60 }).notNull().default("INFO"),
    title: varchar("title", { length: 160 }).notNull(),
    body: text("body"),
    link: varchar("link", { length: 255 }),
    data: jsonCol("data"),
    channel: mysqlEnum("channel", ["IN_APP", "EMAIL"]).notNull().default("IN_APP"),
    readAt: datetime("read_at", { mode: "date" }),
    createdBy: uuidCol("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestampCol("created_at"),
    updatedAt: timestampCol("updated_at"),
  },
  (t) => [
    index("notifications_user_idx").on(t.userId),
    index("notifications_read_idx").on(t.readAt),
    index("notifications_created_idx").on(t.createdAt),
    index("notifications_type_idx").on(t.type),
  ],
);

export const notificationPreferences = mysqlTable("notification_preferences", {
  id: uuidPk(),
  userId: uuidCol("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  inAppEnabled: boolean("in_app_enabled").notNull().default(true),
  emailEnabled: boolean("email_enabled").notNull().default(true),
  orderUpdates: boolean("order_updates").notNull().default(true),
  payments: boolean("payments").notNull().default(true),
  promotions: boolean("promotions").notNull().default(false),
  lowStock: boolean("low_stock").notNull().default(true),
  createdAt: timestampCol("created_at"),
  updatedAt: timestampCol("updated_at"),
});

export const notificationDeliveries = mysqlTable(
  "notification_deliveries",
  {
    id: uuidPk(),
    notificationId: uuidCol("notification_id")
      .notNull()
      .references(() => notifications.id, { onDelete: "cascade" }),
    channel: mysqlEnum("channel", ["IN_APP", "EMAIL"]).notNull().default("IN_APP"),
    recipient: varchar("recipient", { length: 255 }),
    status: mysqlEnum("status", ["PENDING", "SENT", "FAILED", "SKIPPED"]).notNull().default("PENDING"),
    error: text("error"),
    attemptedAt: datetime("attempted_at", { mode: "date" }),
    sentAt: datetime("sent_at", { mode: "date" }),
    createdAt: timestampCol("created_at"),
  },
  (t) => [
    index("notification_deliveries_notification_idx").on(t.notificationId),
    index("notification_deliveries_status_idx").on(t.status),
  ],
);
