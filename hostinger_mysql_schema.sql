-- ============================================================================
-- MERCOVA E-COMMERCE — ESQUEMA MYSQL / MARIADB COMPATIBLE CON HOSTINGER
-- Motor: InnoDB | Codificación: utf8mb4_unicode_ci
-- Instrucciones: Importar directamente desde phpMyAdmin en hPanel de Hostinger.
-- ============================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

CREATE TABLE IF NOT EXISTS `products` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `sku` VARCHAR(64) NOT NULL,
  `name` VARCHAR(180) NOT NULL,
  `brand` VARCHAR(100) NOT NULL,
  `category` VARCHAR(80) NOT NULL,
  `description` TEXT NOT NULL,
  `price` DECIMAL(10, 2) NOT NULL,
  `compare_at_price` DECIMAL(10, 2) DEFAULT NULL,
  `stock` INT UNSIGNED NOT NULL DEFAULT 0,
  `image_url` VARCHAR(500) NOT NULL,
  `image_position` VARCHAR(40) DEFAULT 'center',
  `rating` DECIMAL(3, 2) NOT NULL DEFAULT 4.90,
  `review_count` INT UNSIGNED NOT NULL DEFAULT 0,
  `shipping_label` VARCHAR(120) NOT NULL DEFAULT 'Envío gratis 24h',
  `specs_json` JSON NOT NULL,
  `variants_json` JSON NOT NULL,
  `featured` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_products_sku` (`sku`),
  KEY `idx_products_category` (`category`),
  KEY `idx_products_featured` (`featured`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `orders` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `tracking_code` VARCHAR(40) NOT NULL,
  `customer_name` VARCHAR(160) NOT NULL,
  `customer_email` VARCHAR(160) NOT NULL,
  `customer_phone` VARCHAR(40) NOT NULL,
  `shipping_address` VARCHAR(255) NOT NULL,
  `shipping_district` VARCHAR(120) NOT NULL,
  `shipping_reference` VARCHAR(255) DEFAULT '',
  `payment_method` ENUM('visa', 'credito', 'yape', 'plin', 'contra_entrega') NOT NULL,
  `payment_details` VARCHAR(160) NOT NULL,
  `subtotal` DECIMAL(10, 2) NOT NULL,
  `shipping_cost` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  `total` DECIMAL(10, 2) NOT NULL,
  `paid_upfront` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  `balance_due` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  `status` ENUM('confirmado', 'preparando', 'en_transito', 'en_reparto', 'entregado') NOT NULL DEFAULT 'confirmado',
  `courier` VARCHAR(100) NOT NULL DEFAULT 'Mercova Express',
  `estimated_delivery` VARCHAR(80) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_orders_tracking_code` (`tracking_code`),
  KEY `idx_orders_status` (`status`),
  KEY `idx_orders_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `order_items` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `order_id` INT UNSIGNED NOT NULL,
  `product_id` INT UNSIGNED NOT NULL,
  `name` VARCHAR(180) NOT NULL,
  `image_url` VARCHAR(500) NOT NULL,
  `variant` VARCHAR(100) NOT NULL,
  `unit_price` DECIMAL(10, 2) NOT NULL,
  `quantity` INT UNSIGNED NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_order_items_order` (`order_id`),
  CONSTRAINT `fk_order_items_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `tracking_events` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `order_id` INT UNSIGNED NOT NULL,
  `status` ENUM('confirmado', 'preparando', 'en_transito', 'en_reparto', 'entregado') NOT NULL,
  `title` VARCHAR(180) NOT NULL,
  `location` VARCHAR(180) NOT NULL,
  `description` VARCHAR(300) NOT NULL,
  `courier` VARCHAR(100) NOT NULL,
  `progress_percent` TINYINT UNSIGNED NOT NULL DEFAULT 15,
  `timestamp` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_tracking_order` (`order_id`),
  CONSTRAINT `fk_tracking_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `settings` (
  `setting_key` VARCHAR(100) NOT NULL,
  `setting_value` TEXT NOT NULL,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`setting_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;
