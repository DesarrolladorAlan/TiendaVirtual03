-- ============================================================================
-- EXTENSIÓN DE TIENDA VIRTUAL PARA TU BASE DE DATOS SUNAT: u619026678_db_k7m2x9
-- ============================================================================
-- Este script NO modifica tus tablas existentes (producto, cliente, venta,
-- detalle, venta_formas_pago, locales, stock_local).
-- Solo agrega 4 tablas ligeras `tienda_*` para el tracking en tiempo real,
-- metadatos de vitrina y autenticación segura del panel vendedor.
-- ============================================================================

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS `tienda_producto_meta` (
  `producto_codigo` INT NOT NULL,
  `brand` VARCHAR(100) NOT NULL DEFAULT 'Mercova',
  `compare_at_price` DECIMAL(11,2) DEFAULT NULL,
  `shipping_label` VARCHAR(120) NOT NULL DEFAULT 'Envío gratis 24h',
  `specs_json` TEXT DEFAULT NULL,
  `variants_json` TEXT DEFAULT NULL,
  `featured` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`producto_codigo`),
  CONSTRAINT `fk_tpm_producto`
    FOREIGN KEY (`producto_codigo`) REFERENCES `producto` (`codigo`)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `tienda_tracking` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `venta_id` INT NOT NULL,
  `tracking_code` VARCHAR(40) NOT NULL,
  `status` ENUM('confirmado','preparando','en_transito','en_reparto','entregado') NOT NULL DEFAULT 'confirmado',
  `courier` VARCHAR(120) NOT NULL DEFAULT 'Mercova Express GPS',
  `estimated_delivery` VARCHAR(120) NOT NULL DEFAULT 'Mañana entre 10:00 y 18:00',
  `shipping_district` VARCHAR(120) NOT NULL DEFAULT '',
  `shipping_reference` VARCHAR(255) NOT NULL DEFAULT '',
  `payment_method` VARCHAR(30) NOT NULL DEFAULT 'visa',
  `payment_details` VARCHAR(200) NOT NULL DEFAULT '',
  `shipping_cost` DECIMAL(11,2) NOT NULL DEFAULT 0.00,
  `paid_upfront` DECIMAL(11,2) NOT NULL DEFAULT 0.00,
  `balance_due` DECIMAL(11,2) NOT NULL DEFAULT 0.00,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_tt_venta` (`venta_id`),
  UNIQUE KEY `uk_tt_tracking` (`tracking_code`),
  CONSTRAINT `fk_tt_venta`
    FOREIGN KEY (`venta_id`) REFERENCES `venta` (`id`)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `tienda_tracking_eventos` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `venta_id` INT NOT NULL,
  `status` ENUM('confirmado','preparando','en_transito','en_reparto','entregado') NOT NULL,
  `title` VARCHAR(180) NOT NULL,
  `location` VARCHAR(180) NOT NULL,
  `description` VARCHAR(500) NOT NULL,
  `courier` VARCHAR(120) NOT NULL,
  `progress_percent` TINYINT UNSIGNED NOT NULL DEFAULT 15,
  `timestamp` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_tte_venta` (`venta_id`),
  CONSTRAINT `fk_tte_venta`
    FOREIGN KEY (`venta_id`) REFERENCES `venta` (`id`)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `tienda_config` (
  `setting_key` VARCHAR(80) NOT NULL,
  `setting_value` TEXT NOT NULL,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`setting_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `tienda_sessions` (
  `token_hash` CHAR(64) NOT NULL,
  `expires_at` DATETIME NOT NULL,
  PRIMARY KEY (`token_hash`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
