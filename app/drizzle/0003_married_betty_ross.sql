CREATE TABLE `order_status_history` (
	`id` char(36) NOT NULL,
	`order_id` char(36) NOT NULL,
	`from_status` enum('PENDING','CONFIRMED','PROCESSING','SHIPPED','DELIVERED','CANCELLED'),
	`to_status` enum('PENDING','CONFIRMED','PROCESSING','SHIPPED','DELIVERED','CANCELLED') NOT NULL,
	`changed_by` char(36),
	`reason` text,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `order_status_history_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `app_settings` (
	`setting_key` varchar(120) NOT NULL,
	`value` json NOT NULL,
	`value_type` varchar(30) NOT NULL DEFAULT 'string',
	`description` text,
	`is_public` boolean NOT NULL DEFAULT false,
	`updated_by` char(36),
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `app_settings_setting_key` PRIMARY KEY(`setting_key`)
);
--> statement-breakpoint
CREATE TABLE `coupon_redemptions` (
	`id` char(36) NOT NULL,
	`coupon_id` char(36) NOT NULL,
	`order_id` char(36),
	`user_id` char(36),
	`email` varchar(255),
	`discount_amount` decimal(12,2) NOT NULL DEFAULT '0',
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `coupon_redemptions_id` PRIMARY KEY(`id`),
	CONSTRAINT `coupon_redemptions_order_uidx` UNIQUE(`order_id`)
);
--> statement-breakpoint
CREATE TABLE `coupons` (
	`id` char(36) NOT NULL,
	`code` varchar(30) NOT NULL,
	`name` varchar(120) NOT NULL,
	`description` text,
	`type` enum('PERCENT','FIXED','FREE_SHIPPING') NOT NULL DEFAULT 'PERCENT',
	`value` decimal(12,2) NOT NULL DEFAULT '0',
	`min_subtotal` decimal(12,2) NOT NULL DEFAULT '0',
	`max_discount` decimal(12,2),
	`starts_at` datetime,
	`ends_at` datetime,
	`usage_limit` int,
	`per_user_limit` int,
	`is_active` boolean NOT NULL DEFAULT true,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `coupons_id` PRIMARY KEY(`id`),
	CONSTRAINT `coupons_code_uidx` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `marketing_campaigns` (
	`id` char(36) NOT NULL,
	`name` varchar(160) NOT NULL,
	`type` varchar(60) NOT NULL DEFAULT 'DISCOUNT',
	`status` enum('DRAFT','ACTIVE','PAUSED','ENDED') NOT NULL DEFAULT 'DRAFT',
	`description` text,
	`starts_at` datetime,
	`ends_at` datetime,
	`budget` decimal(12,2),
	`scope` json,
	`created_by` char(36),
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `marketing_campaigns_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `marketing_ideas` (
	`id` char(36) NOT NULL,
	`title` varchar(160) NOT NULL,
	`description` text,
	`status` enum('IDEA','PLANNED','IN_PROGRESS','DONE','DISCARDED') NOT NULL DEFAULT 'IDEA',
	`priority` enum('LOW','MEDIUM','HIGH') NOT NULL DEFAULT 'MEDIUM',
	`campaign_id` char(36),
	`created_by` char(36),
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `marketing_ideas_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `notification_deliveries` (
	`id` char(36) NOT NULL,
	`notification_id` char(36) NOT NULL,
	`channel` enum('IN_APP','EMAIL') NOT NULL DEFAULT 'IN_APP',
	`recipient` varchar(255),
	`status` enum('PENDING','SENT','FAILED','SKIPPED') NOT NULL DEFAULT 'PENDING',
	`error` text,
	`attempted_at` datetime,
	`sent_at` datetime,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `notification_deliveries_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `notification_preferences` (
	`id` char(36) NOT NULL,
	`user_id` char(36) NOT NULL,
	`in_app_enabled` boolean NOT NULL DEFAULT true,
	`email_enabled` boolean NOT NULL DEFAULT true,
	`order_updates` boolean NOT NULL DEFAULT true,
	`payments` boolean NOT NULL DEFAULT true,
	`promotions` boolean NOT NULL DEFAULT false,
	`low_stock` boolean NOT NULL DEFAULT true,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `notification_preferences_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `notifications` (
	`id` char(36) NOT NULL,
	`user_id` char(36),
	`type` varchar(60) NOT NULL DEFAULT 'INFO',
	`title` varchar(160) NOT NULL,
	`body` text,
	`link` varchar(255),
	`data` json,
	`channel` enum('IN_APP','EMAIL') NOT NULL DEFAULT 'IN_APP',
	`read_at` datetime,
	`created_by` char(36),
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `notifications_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `payment_methods` (
	`id` char(36) NOT NULL,
	`code` varchar(40) NOT NULL,
	`provider` varchar(40) NOT NULL DEFAULT 'MANUAL',
	`display_name` varchar(120) NOT NULL,
	`description` text,
	`instructions` text,
	`is_active` boolean NOT NULL DEFAULT false,
	`sort_order` int NOT NULL DEFAULT 0,
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	`updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `payment_methods_id` PRIMARY KEY(`id`),
	CONSTRAINT `payment_methods_code_uidx` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `settings_audit_log` (
	`id` char(36) NOT NULL,
	`setting_key` varchar(120) NOT NULL,
	`old_value` json,
	`new_value` json,
	`changed_by` char(36),
	`created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
	CONSTRAINT `settings_audit_log_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `orders` ADD `source` enum('WEB','MANUAL') DEFAULT 'WEB' NOT NULL;--> statement-breakpoint
ALTER TABLE `orders` ADD `customer_name` varchar(200);--> statement-breakpoint
ALTER TABLE `orders` ADD `customer_email` varchar(255);--> statement-breakpoint
ALTER TABLE `orders` ADD `customer_phone` varchar(60);--> statement-breakpoint
ALTER TABLE `orders` ADD `payment_method` varchar(40);--> statement-breakpoint
ALTER TABLE `orders` ADD `coupon_code` varchar(30);--> statement-breakpoint
ALTER TABLE `orders` ADD `notes` text;--> statement-breakpoint
ALTER TABLE `orders` ADD `carrier` varchar(120);--> statement-breakpoint
ALTER TABLE `orders` ADD `tracking_number` varchar(120);--> statement-breakpoint
ALTER TABLE `orders` ADD `cancel_reason` text;--> statement-breakpoint
ALTER TABLE `orders` ADD `shipped_at` datetime;--> statement-breakpoint
ALTER TABLE `orders` ADD `delivered_at` datetime;--> statement-breakpoint
ALTER TABLE `orders` ADD `created_by` char(36);--> statement-breakpoint
ALTER TABLE `order_status_history` ADD CONSTRAINT `order_status_history_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `order_status_history` ADD CONSTRAINT `order_status_history_changed_by_users_id_fk` FOREIGN KEY (`changed_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `app_settings` ADD CONSTRAINT `app_settings_updated_by_users_id_fk` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `coupon_redemptions` ADD CONSTRAINT `coupon_redemptions_coupon_id_coupons_id_fk` FOREIGN KEY (`coupon_id`) REFERENCES `coupons`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `coupon_redemptions` ADD CONSTRAINT `coupon_redemptions_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `coupon_redemptions` ADD CONSTRAINT `coupon_redemptions_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `marketing_campaigns` ADD CONSTRAINT `marketing_campaigns_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `marketing_ideas` ADD CONSTRAINT `marketing_ideas_campaign_id_marketing_campaigns_id_fk` FOREIGN KEY (`campaign_id`) REFERENCES `marketing_campaigns`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `marketing_ideas` ADD CONSTRAINT `marketing_ideas_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `notification_deliveries` ADD CONSTRAINT `notification_deliveries_notification_id_notifications_id_fk` FOREIGN KEY (`notification_id`) REFERENCES `notifications`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `notification_preferences` ADD CONSTRAINT `notification_preferences_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `notifications` ADD CONSTRAINT `notifications_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `notifications` ADD CONSTRAINT `notifications_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `settings_audit_log` ADD CONSTRAINT `settings_audit_log_changed_by_users_id_fk` FOREIGN KEY (`changed_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `order_status_history_order_idx` ON `order_status_history` (`order_id`);--> statement-breakpoint
CREATE INDEX `order_status_history_created_idx` ON `order_status_history` (`created_at`);--> statement-breakpoint
CREATE INDEX `app_settings_public_idx` ON `app_settings` (`is_public`);--> statement-breakpoint
CREATE INDEX `coupon_redemptions_coupon_idx` ON `coupon_redemptions` (`coupon_id`);--> statement-breakpoint
CREATE INDEX `coupon_redemptions_user_idx` ON `coupon_redemptions` (`user_id`);--> statement-breakpoint
CREATE INDEX `coupons_active_idx` ON `coupons` (`is_active`);--> statement-breakpoint
CREATE INDEX `marketing_campaigns_status_idx` ON `marketing_campaigns` (`status`);--> statement-breakpoint
CREATE INDEX `marketing_campaigns_dates_idx` ON `marketing_campaigns` (`starts_at`,`ends_at`);--> statement-breakpoint
CREATE INDEX `marketing_ideas_status_idx` ON `marketing_ideas` (`status`);--> statement-breakpoint
CREATE INDEX `marketing_ideas_campaign_idx` ON `marketing_ideas` (`campaign_id`);--> statement-breakpoint
CREATE INDEX `notification_deliveries_notification_idx` ON `notification_deliveries` (`notification_id`);--> statement-breakpoint
CREATE INDEX `notification_deliveries_status_idx` ON `notification_deliveries` (`status`);--> statement-breakpoint
CREATE INDEX `notifications_user_idx` ON `notifications` (`user_id`);--> statement-breakpoint
CREATE INDEX `notifications_read_idx` ON `notifications` (`read_at`);--> statement-breakpoint
CREATE INDEX `notifications_created_idx` ON `notifications` (`created_at`);--> statement-breakpoint
CREATE INDEX `notifications_type_idx` ON `notifications` (`type`);--> statement-breakpoint
CREATE INDEX `payment_methods_active_idx` ON `payment_methods` (`is_active`);--> statement-breakpoint
CREATE INDEX `settings_audit_key_idx` ON `settings_audit_log` (`setting_key`);--> statement-breakpoint
CREATE INDEX `settings_audit_created_idx` ON `settings_audit_log` (`created_at`);--> statement-breakpoint
ALTER TABLE `orders` ADD CONSTRAINT `orders_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;