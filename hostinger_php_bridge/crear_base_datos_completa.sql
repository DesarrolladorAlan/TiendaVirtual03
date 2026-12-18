-- ============================================================================
-- BASE DE DATOS COMPLETA: TIENDA VIRTUAL + FACTURACIÓN ELECTRÓNICA SUNAT + ERP
-- Compatible con MySQL 8.0 / MariaDB 10.4+ (Hostinger / phpMyAdmin)
-- Base de datos destino: u619026678_db_k7m2x9
-- ============================================================================

SET NAMES utf8mb4;
SET @OLD_FOREIGN_KEY_CHECKS = @@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS = 0;
SET @OLD_SQL_MODE = @@SQL_MODE, SQL_MODE = 'NO_AUTO_VALUE_ON_ZERO';

CREATE DATABASE IF NOT EXISTS `u619026678_db_k7m2x9`
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_general_ci;

USE `u619026678_db_k7m2x9`;

-- ============================================================================
-- 1. CATÁLOGOS PARAMÉTRICOS SUNAT
-- ============================================================================

CREATE TABLE IF NOT EXISTS `unidad` (
  `codigo` CHAR(3) NOT NULL,
  `descripcion` VARCHAR(50) NOT NULL,
  `factor_base` INT NOT NULL DEFAULT 1,
  PRIMARY KEY (`codigo`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `moneda` (
  `codigo` CHAR(3) NOT NULL,
  `descripcion` VARCHAR(50) NOT NULL,
  PRIMARY KEY (`codigo`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `tipo_documento` (
  `codigo` CHAR(1) NOT NULL,
  `descripcion` VARCHAR(60) NOT NULL,
  PRIMARY KEY (`codigo`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `tipo_comprobante` (
  `codigo` CHAR(2) NOT NULL,
  `descripcion` VARCHAR(100) NOT NULL,
  PRIMARY KEY (`codigo`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `tipo_afectacion` (
  `codigo` CHAR(2) NOT NULL,
  `descripcion` VARCHAR(60) NOT NULL,
  `codigo_afectacion` CHAR(4) DEFAULT NULL,
  `nombre_afectacion` CHAR(3) DEFAULT NULL,
  `tipo_afectacion` CHAR(3) DEFAULT NULL,
  PRIMARY KEY (`codigo`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `tabla_parametrica` (
  `codigo` VARCHAR(5) NOT NULL,
  `tipo` CHAR(1) NOT NULL,
  `descripcion` VARCHAR(255) NOT NULL,
  PRIMARY KEY (`codigo`, `tipo`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `ubigeo` (
  `ubigeo` CHAR(6) NOT NULL,
  `departamento` VARCHAR(50) NOT NULL,
  `provincia` VARCHAR(50) NOT NULL,
  `distrito` VARCHAR(50) NOT NULL,
  PRIMARY KEY (`ubigeo`),
  KEY `idx_distrito` (`distrito`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- ============================================================================
-- 2. EMISOR, LOCALES, USUARIOS Y SERIES SUNAT
-- ============================================================================

CREATE TABLE IF NOT EXISTS `emisor` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `tipodoc` CHAR(1) NOT NULL DEFAULT '6',
  `ruc` CHAR(11) NOT NULL,
  `razon_social` VARCHAR(150) NOT NULL,
  `nombre_comercial` VARCHAR(150) DEFAULT NULL,
  `direccion` VARCHAR(200) NOT NULL,
  `pais` VARCHAR(100) NOT NULL DEFAULT 'PE',
  `departamento` VARCHAR(100) DEFAULT 'LIMA',
  `provincia` VARCHAR(100) DEFAULT 'LIMA',
  `distrito` VARCHAR(100) DEFAULT 'LIMA',
  `ubigeo` CHAR(6) DEFAULT '150101',
  `telefono` VARCHAR(30) DEFAULT NULL,
  `usuario_secundario` VARCHAR(40) DEFAULT NULL,
  `clave_usuario_secundario` VARCHAR(60) DEFAULT NULL,
  `sunat_client_id` VARCHAR(255) DEFAULT NULL,
  `sunat_client_secret` VARCHAR(255) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `locales` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `nombre` VARCHAR(100) NOT NULL,
  `tipo` ENUM('ALMACEN','TIENDA') NOT NULL DEFAULT 'TIENDA',
  `tipo_establecimiento` ENUM('DOMICILIO','ANEXO') DEFAULT 'DOMICILIO',
  `codigo_sunat` CHAR(4) DEFAULT NULL,
  `numero_serie` SMALLINT UNSIGNED DEFAULT NULL,
  `direccion` VARCHAR(255) DEFAULT NULL,
  `telefono` VARCHAR(30) DEFAULT NULL,
  `estado` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_locales_nombre` (`nombre`),
  UNIQUE KEY `uk_locales_codigo_sunat` (`codigo_sunat`),
  UNIQUE KEY `uk_locales_numero_serie` (`numero_serie`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `usuarios` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `username` VARCHAR(50) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `nombre` VARCHAR(100) NOT NULL,
  `email` VARCHAR(100) NOT NULL,
  `rol` ENUM('admin','vendedor') NOT NULL DEFAULT 'vendedor',
  `local_id` INT DEFAULT NULL,
  `estado` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_usuarios_username` (`username`),
  UNIQUE KEY `uk_usuarios_email` (`email`),
  KEY `idx_usuarios_local` (`local_id`),
  CONSTRAINT `fk_usuarios_local` FOREIGN KEY (`local_id`) REFERENCES `locales` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `login_intentos` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `ip` VARCHAR(45) NOT NULL,
  `username` VARCHAR(100) DEFAULT NULL,
  `intentos` INT NOT NULL DEFAULT 1,
  `ultimo_intento` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `bloqueado_hasta` DATETIME DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_ip_user` (`ip`, `username`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `serie` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `tipocomp` CHAR(2) NOT NULL,
  `serie` VARCHAR(8) NOT NULL,
  `correlativo` INT NOT NULL DEFAULT 0,
  `local_id` INT DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_serie_local` (`local_id`),
  KEY `idx_serie_tipocomp` (`tipocomp`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `control_correlativos` (
  `tipo_comprobante` VARCHAR(2) NOT NULL,
  `serie` VARCHAR(4) NOT NULL,
  `ultimo_correlativo` INT NOT NULL DEFAULT 0,
  PRIMARY KEY (`tipo_comprobante`, `serie`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- ============================================================================
-- 3. CLIENTES, PROVEEDORES, TRANSPORTISTAS Y PRODUCTOS (CON UNIDADES DE MEDIDA)
-- ============================================================================

CREATE TABLE IF NOT EXISTS `cliente` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `tipodoc` CHAR(1) NOT NULL DEFAULT '1',
  `nrodoc` VARCHAR(15) NOT NULL,
  `razon_social` VARCHAR(150) NOT NULL,
  `direccion` VARCHAR(200) DEFAULT NULL,
  `ubigeo` CHAR(6) DEFAULT NULL,
  `telefono` VARCHAR(20) DEFAULT NULL,
  `email` VARCHAR(100) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_cliente_doc` (`tipodoc`, `nrodoc`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `proveedor` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `tipo_documento` CHAR(1) NOT NULL DEFAULT '6',
  `documento` VARCHAR(15) NOT NULL,
  `nombre` VARCHAR(255) NOT NULL,
  `direccion` VARCHAR(255) DEFAULT NULL,
  `telefono` VARCHAR(20) DEFAULT NULL,
  `email` VARCHAR(100) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_proveedor_doc` (`documento`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `transportista` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `ruc` CHAR(11) NOT NULL,
  `razon_social` VARCHAR(255) NOT NULL,
  `direccion` VARCHAR(255) DEFAULT NULL,
  `ubigeo` CHAR(6) DEFAULT NULL,
  `registro_mtc` VARCHAR(20) DEFAULT NULL,
  `telefono` VARCHAR(30) DEFAULT NULL,
  `estado` TINYINT(1) NOT NULL DEFAULT 1,
  `fecha_creacion` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_transportista_ruc` (`ruc`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `conductores` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `tipo_doc` CHAR(1) NOT NULL DEFAULT '1',
  `nro_doc` VARCHAR(15) NOT NULL,
  `nombre` VARCHAR(255) NOT NULL,
  `licencia` VARCHAR(20) NOT NULL,
  `placa` VARCHAR(12) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `vehiculos` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `placa` VARCHAR(10) NOT NULL,
  `placa_secundaria` VARCHAR(10) DEFAULT NULL,
  `marca` VARCHAR(50) DEFAULT NULL,
  `modelo` VARCHAR(50) DEFAULT NULL,
  `config_vehicular` VARCHAR(20) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_vehiculo_placa` (`placa`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `producto` (
  `codigo` INT NOT NULL AUTO_INCREMENT,
  `codigointerno` VARCHAR(50) DEFAULT NULL,
  `nombre` VARCHAR(255) NOT NULL,
  `precio` DECIMAL(11,2) NOT NULL DEFAULT 0.00,
  `tipo_precio` CHAR(2) NOT NULL DEFAULT '01',
  `precio_incluye_igv` TINYINT(1) NOT NULL DEFAULT 1,
  `codigoafectacion` CHAR(2) NOT NULL DEFAULT '10',
  `unidad` CHAR(3) NOT NULL DEFAULT 'NIU' COMMENT 'NIU=Unidades, DEC=Decenas, DZN=Docenas, CEN=Cientos, BX=Cajas',
  `cantidad_presentacion` INT NOT NULL DEFAULT 1 COMMENT 'Cantidad de unidades base (ej. unidades por caja)',
  `requiere_serie` TINYINT(1) NOT NULL DEFAULT 0,
  `stock_actual` DECIMAL(11,2) NOT NULL DEFAULT 0.00 COMMENT 'Stock expresado en unidades base',
  `precio_compra` DECIMAL(11,2) DEFAULT 0.00,
  `descripcion` MEDIUMTEXT,
  `categoria` VARCHAR(100) DEFAULT NULL,
  `stock_minimo` INT NOT NULL DEFAULT 0,
  `imagen` VARCHAR(255) DEFAULT NULL,
  `estado` TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`codigo`),
  UNIQUE KEY `uk_codigointerno` (`codigointerno`),
  KEY `idx_producto_unidad` (`unidad`),
  KEY `idx_producto_afectacion` (`codigoafectacion`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `stock_local` (
  `producto_id` INT NOT NULL,
  `local_id` INT NOT NULL,
  `stock` DECIMAL(11,2) NOT NULL DEFAULT 0.00,
  PRIMARY KEY (`producto_id`, `local_id`),
  KEY `idx_stock_local_local` (`local_id`),
  CONSTRAINT `fk_stock_local_producto` FOREIGN KEY (`producto_id`) REFERENCES `producto` (`codigo`) ON DELETE CASCADE,
  CONSTRAINT `fk_stock_local_local` FOREIGN KEY (`local_id`) REFERENCES `locales` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- ============================================================================
-- 4. VENTAS, PROFORMAS, FORMAS DE PAGO MIXTAS, CRÉDITOS Y PAGOS
-- ============================================================================

CREATE TABLE IF NOT EXISTS `venta` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `idemisor` INT DEFAULT 1,
  `tipocomp` CHAR(2) NOT NULL DEFAULT '10' COMMENT '10=Proforma, 01=Factura, 03=Boleta',
  `idserie` INT DEFAULT NULL,
  `serie` CHAR(4) DEFAULT NULL,
  `correlativo` INT DEFAULT NULL,
  `fecha_emision` DATE NOT NULL,
  `codmoneda` CHAR(3) NOT NULL DEFAULT 'PEN',
  `op_gravadas` DECIMAL(11,2) NOT NULL DEFAULT 0.00,
  `op_exoneradas` DECIMAL(11,2) NOT NULL DEFAULT 0.00,
  `op_inafectas` DECIMAL(11,2) NOT NULL DEFAULT 0.00,
  `igv` DECIMAL(11,2) NOT NULL DEFAULT 0.00,
  `total` DECIMAL(11,2) NOT NULL DEFAULT 0.00,
  `codcliente` INT DEFAULT NULL,
  `feestado` CHAR(1) DEFAULT NULL,
  `fecodigoerror` VARCHAR(255) DEFAULT NULL,
  `femensajesunat` MEDIUMTEXT,
  `nombrexml` VARCHAR(100) DEFAULT NULL,
  `xmlbase64` MEDIUMTEXT,
  `cdrbase64` MEDIUMTEXT,
  `forma_pago` VARCHAR(50) DEFAULT 'Contado',
  `monto_pendiente` DECIMAL(11,2) NOT NULL DEFAULT 0.00,
  `estado_sunat` VARCHAR(20) NOT NULL DEFAULT 'pendiente',
  `usuario_id` INT DEFAULT NULL,
  `es_proforma` TINYINT(1) NOT NULL DEFAULT 0,
  `tipo_destino` CHAR(2) DEFAULT NULL COMMENT '01=Factura, 03=Boleta',
  `venta_convertida_id` INT DEFAULT NULL,
  `proforma_origen_id` INT DEFAULT NULL,
  `eliminado` TINYINT(1) NOT NULL DEFAULT 0,
  `local_id` INT DEFAULT NULL,
  `entrega_tipo` ENUM('LOCAL','DELIVERY') DEFAULT 'DELIVERY',
  `entrega_local_id` INT DEFAULT NULL,
  `entrega_detalle` VARCHAR(255) DEFAULT NULL,
  `pago_verificado` TINYINT(1) NOT NULL DEFAULT 0,
  `pago_verificado_por` INT DEFAULT NULL,
  `pago_verificado_at` DATETIME DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_venta_tipocomp` (`tipocomp`),
  KEY `idx_venta_cliente` (`codcliente`),
  KEY `idx_venta_proforma` (`es_proforma`, `venta_convertida_id`),
  KEY `idx_venta_local` (`local_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `detalle` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `idventa` INT NOT NULL,
  `item` INT NOT NULL DEFAULT 1,
  `idproducto` INT NOT NULL,
  `cantidad` DECIMAL(11,2) NOT NULL,
  `valor_unitario` DECIMAL(11,4) NOT NULL DEFAULT 0.0000,
  `precio_unitario` DECIMAL(11,2) NOT NULL DEFAULT 0.00,
  `igv` DECIMAL(11,2) NOT NULL DEFAULT 0.00,
  `porcentaje_igv` DECIMAL(11,2) NOT NULL DEFAULT 18.00,
  `valor_total` DECIMAL(11,2) NOT NULL DEFAULT 0.00,
  `importe_total` DECIMAL(11,2) NOT NULL DEFAULT 0.00,
  `unidad` CHAR(3) NOT NULL DEFAULT 'NIU',
  `factor_unidad` DECIMAL(11,2) NOT NULL DEFAULT 1.00,
  `cantidad_base` DECIMAL(11,2) NOT NULL DEFAULT 1.00 COMMENT 'cantidad * factor_unidad descontada del stock',
  PRIMARY KEY (`id`),
  KEY `idx_detalle_venta` (`idventa`),
  KEY `idx_detalle_producto` (`idproducto`),
  CONSTRAINT `fk_detalle_venta` FOREIGN KEY (`idventa`) REFERENCES `venta` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `venta_formas_pago` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `venta_id` INT NOT NULL,
  `forma` VARCHAR(40) NOT NULL COMMENT 'Efectivo, Yape, Plin, Visa, Tarjeta Crédito',
  `monto` DECIMAL(11,2) NOT NULL DEFAULT 0.00,
  `nro_operacion` VARCHAR(60) DEFAULT NULL,
  `archivo` VARCHAR(255) DEFAULT NULL,
  `archivo_nombre` VARCHAR(255) DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_vfp_venta` (`venta_id`),
  CONSTRAINT `fk_vfp_venta` FOREIGN KEY (`venta_id`) REFERENCES `venta` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `venta_detalle_series` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `venta_detalle_id` INT NOT NULL,
  `numero_serie` VARCHAR(50) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_vds_detalle` (`venta_detalle_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `credito` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `id_venta` INT NOT NULL,
  `fecha_credito` DATE NOT NULL,
  `monto_total` DECIMAL(11,2) NOT NULL,
  `cuota_inicial` DECIMAL(11,2) NOT NULL DEFAULT 0.00,
  `saldo_pendiente` DECIMAL(11,2) NOT NULL,
  `moneda` CHAR(3) NOT NULL DEFAULT 'PEN',
  `frecuencia` ENUM('semanal','quincenal','mensual') NOT NULL DEFAULT 'mensual',
  `num_cuotas` INT NOT NULL DEFAULT 1,
  `estado` ENUM('activo','pagado','anulado') NOT NULL DEFAULT 'activo',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_credito_venta` (`id_venta`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `cuota_credito` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `id_credito` INT NOT NULL,
  `numero` INT NOT NULL,
  `fecha_vencimiento` DATE NOT NULL,
  `monto` DECIMAL(11,2) NOT NULL,
  `saldo_restante` DECIMAL(11,2) NOT NULL,
  `estado` ENUM('pendiente','pagada','amortizada','anulada') NOT NULL DEFAULT 'pendiente',
  PRIMARY KEY (`id`),
  KEY `idx_cc_credito` (`id_credito`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `pagos` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `id_venta` INT DEFAULT NULL,
  `id_credito` INT DEFAULT NULL,
  `id_cuota_credito` INT DEFAULT NULL,
  `fecha_pago` DATE NOT NULL,
  `monto` DECIMAL(11,2) NOT NULL,
  `tipo_pago` ENUM('contado','cuota_inicial','amortizacion','cuota_completa') NOT NULL,
  `comprobante` VARCHAR(50) DEFAULT NULL,
  `cliente_nombre` VARCHAR(255) DEFAULT NULL,
  `cliente_doc` VARCHAR(20) DEFAULT NULL,
  `moneda` CHAR(3) NOT NULL DEFAULT 'PEN',
  `observacion` MEDIUMTEXT,
  `estado` ENUM('activo','eliminado','anulado') NOT NULL DEFAULT 'activo',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_pagos_venta` (`id_venta`),
  KEY `idx_pagos_credito` (`id_credito`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `pagos_recibidos` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `id_venta` INT DEFAULT NULL,
  `fecha_pago` DATE NOT NULL,
  `monto` DECIMAL(11,2) NOT NULL,
  `tipo_pago` ENUM('contado','cuota','adelanto') NOT NULL DEFAULT 'contado',
  `metodo_pago` VARCHAR(40) DEFAULT 'Efectivo',
  `comprobante` VARCHAR(50) DEFAULT NULL,
  `cliente_nombre` VARCHAR(255) DEFAULT NULL,
  `cliente_doc` VARCHAR(20) DEFAULT NULL,
  `moneda` CHAR(3) NOT NULL DEFAULT 'PEN',
  `observacion` TEXT,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_pr_venta` (`id_venta`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- ============================================================================
-- 5. COMPRAS, KARDEX, TRASLADOS, GUÍAS DE REMISIÓN Y NOTAS DE CRÉDITO/DÉBITO
-- ============================================================================

CREATE TABLE IF NOT EXISTS `compra` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `tipo_documento` VARCHAR(20) NOT NULL,
  `serie` VARCHAR(10) DEFAULT NULL,
  `numero` VARCHAR(20) DEFAULT NULL,
  `fecha_emision` DATE NOT NULL,
  `proveedor_id` INT DEFAULT NULL,
  `proveedor_nombre` VARCHAR(255) DEFAULT NULL,
  `proveedor_doc` VARCHAR(20) DEFAULT NULL,
  `moneda` CHAR(3) NOT NULL DEFAULT 'PEN',
  `total_gravadas` DECIMAL(11,2) NOT NULL DEFAULT 0.00,
  `total_exoneradas` DECIMAL(11,2) NOT NULL DEFAULT 0.00,
  `total_inafectas` DECIMAL(11,2) NOT NULL DEFAULT 0.00,
  `igv` DECIMAL(11,2) NOT NULL DEFAULT 0.00,
  `total` DECIMAL(11,2) NOT NULL DEFAULT 0.00,
  `observaciones` TEXT,
  `local_id` INT DEFAULT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_compra_local` (`local_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `compra_detalle` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `compra_id` INT NOT NULL,
  `producto_id` INT NOT NULL,
  `cantidad` DECIMAL(11,2) NOT NULL,
  `precio_unitario` DECIMAL(11,2) NOT NULL,
  `precio_con_igv` DECIMAL(11,2) NOT NULL,
  `igv` DECIMAL(11,2) NOT NULL,
  `total` DECIMAL(11,2) NOT NULL,
  `requiere_serie` TINYINT(1) NOT NULL DEFAULT 0,
  `unidad` CHAR(3) NOT NULL DEFAULT 'NIU',
  `factor_unidad` DECIMAL(11,2) NOT NULL DEFAULT 1.00,
  `cantidad_base` DECIMAL(11,2) NOT NULL DEFAULT 1.00,
  PRIMARY KEY (`id`),
  KEY `idx_cd_compra` (`compra_id`),
  KEY `idx_cd_producto` (`producto_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `kardex_movimientos` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `product_id` INT NOT NULL,
  `local_id` INT DEFAULT 1,
  `tipo_movimiento` ENUM('ENTRADA','SALIDA') NOT NULL,
  `origen` VARCHAR(40) NOT NULL,
  `documento_ref` VARCHAR(60) DEFAULT NULL,
  `detalle` VARCHAR(255) DEFAULT NULL,
  `cantidad` DECIMAL(11,2) NOT NULL,
  `costo_unitario` DECIMAL(11,2) NOT NULL DEFAULT 0.00,
  `saldo_posterior` DECIMAL(11,2) NOT NULL DEFAULT 0.00,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_kardex_prod` (`product_id`),
  KEY `idx_kardex_local` (`local_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `traslado` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `fecha` DATE NOT NULL,
  `local_origen_id` INT NOT NULL,
  `local_destino_id` INT NOT NULL,
  `observacion` VARCHAR(255) DEFAULT NULL,
  `usuario_id` INT DEFAULT NULL,
  `estado` ENUM('ACTIVO','ANULADO') NOT NULL DEFAULT 'ACTIVO',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `anulado_at` DATETIME DEFAULT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_traslado_origen` FOREIGN KEY (`local_origen_id`) REFERENCES `locales` (`id`),
  CONSTRAINT `fk_traslado_destino` FOREIGN KEY (`local_destino_id`) REFERENCES `locales` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `traslado_detalle` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `traslado_id` INT NOT NULL,
  `producto_id` INT NOT NULL,
  `cantidad` DECIMAL(11,2) NOT NULL,
  `unidad` CHAR(3) DEFAULT 'NIU',
  `cantidad_unidad` DECIMAL(11,2) DEFAULT NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_trdet_traslado` FOREIGN KEY (`traslado_id`) REFERENCES `traslado` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_trdet_producto` FOREIGN KEY (`producto_id`) REFERENCES `producto` (`codigo`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `guia_remision` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `idemisor` INT NOT NULL DEFAULT 1,
  `serie` CHAR(4) NOT NULL,
  `correlativo` INT NOT NULL,
  `fecha_emision` DATE NOT NULL,
  `hora_emision` TIME DEFAULT NULL,
  `codmotivo` VARCHAR(5) NOT NULL,
  `descripcion_motivo` VARCHAR(255) DEFAULT NULL,
  `modalidad_transporte` ENUM('PRIVADO','PUBLICO') NOT NULL,
  `fecha_traslado` DATE NOT NULL,
  `peso_total` DECIMAL(10,2) NOT NULL,
  `unidad_peso` CHAR(3) NOT NULL DEFAULT 'KGM',
  `num_bultos` INT DEFAULT NULL,
  `ruc_remitente` CHAR(11) NOT NULL,
  `razon_social_remitente` VARCHAR(255) NOT NULL,
  `tipodoc_destinatario` CHAR(1) DEFAULT '6',
  `ruc_destinatario` VARCHAR(15) NOT NULL,
  `razon_social_destinatario` VARCHAR(255) NOT NULL,
  `ubigeo_partida` CHAR(6) NOT NULL,
  `direccion_partida` VARCHAR(255) NOT NULL,
  `ubigeo_llegada` CHAR(6) NOT NULL,
  `direccion_llegada` VARCHAR(255) NOT NULL,
  `doc_referencia_tipo` CHAR(2) DEFAULT NULL,
  `doc_referencia_serie` VARCHAR(4) DEFAULT NULL,
  `doc_referencia_numero` INT DEFAULT NULL,
  `transportista_ruc` CHAR(11) DEFAULT NULL,
  `transportista_razon_social` VARCHAR(255) DEFAULT NULL,
  `vehiculo_placa` VARCHAR(10) DEFAULT NULL,
  `conductor_tipo_doc` CHAR(1) DEFAULT NULL,
  `conductor_nro_doc` VARCHAR(15) DEFAULT NULL,
  `conductor_nombre` VARCHAR(255) DEFAULT NULL,
  `conductor_licencia` VARCHAR(20) DEFAULT NULL,
  `feestado` CHAR(1) DEFAULT NULL,
  `fecodigoerror` VARCHAR(255) DEFAULT NULL,
  `femensajesunat` TEXT,
  `nombrexml` VARCHAR(100) DEFAULT NULL,
  `xmlbase64` MEDIUMTEXT,
  `cdrbase64` MEDIUMTEXT,
  `estado_sunat` VARCHAR(20) NOT NULL DEFAULT 'pendiente',
  `local_id` INT DEFAULT NULL,
  `descuenta_stock` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `guia_remision_detalle` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `guia_id` INT NOT NULL,
  `item` INT NOT NULL,
  `codigo_producto` VARCHAR(30) NOT NULL,
  `descripcion` VARCHAR(255) NOT NULL,
  `cantidad` DECIMAL(11,2) NOT NULL,
  `unidad` CHAR(3) NOT NULL DEFAULT 'NIU',
  PRIMARY KEY (`id`),
  KEY `idx_grd_guia` (`guia_id`),
  CONSTRAINT `fk_grd_guia` FOREIGN KEY (`guia_id`) REFERENCES `guia_remision` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `nota_credito` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `idemisor` INT DEFAULT 1,
  `tipocomp` CHAR(2) NOT NULL DEFAULT '07',
  `idserie` INT DEFAULT NULL,
  `serie` CHAR(4) NOT NULL,
  `correlativo` INT NOT NULL,
  `fecha_emision` DATE NOT NULL,
  `codmoneda` CHAR(3) NOT NULL DEFAULT 'PEN',
  `op_gravadas` DECIMAL(11,2) NOT NULL DEFAULT 0.00,
  `op_exoneradas` DECIMAL(11,2) NOT NULL DEFAULT 0.00,
  `op_inafectas` DECIMAL(11,2) NOT NULL DEFAULT 0.00,
  `igv` DECIMAL(11,2) NOT NULL DEFAULT 0.00,
  `total` DECIMAL(11,2) NOT NULL DEFAULT 0.00,
  `codcliente` INT DEFAULT NULL,
  `tipocomp_ref` CHAR(2) NOT NULL,
  `serie_ref` CHAR(4) NOT NULL,
  `correlativo_ref` INT NOT NULL,
  `codmotivo` VARCHAR(5) NOT NULL,
  `feestado` CHAR(1) DEFAULT NULL,
  `fecodigoerror` VARCHAR(10) DEFAULT NULL,
  `femensajesunat` MEDIUMTEXT,
  `nombrexml` VARCHAR(100) DEFAULT NULL,
  `usuario_id` INT DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `nota_credito_detalle` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `idnc` INT NOT NULL,
  `item` INT NOT NULL,
  `idproducto` INT NOT NULL,
  `cantidad` DECIMAL(11,2) NOT NULL,
  `valor_unitario` DECIMAL(11,2) NOT NULL,
  `precio_unitario` DECIMAL(11,2) NOT NULL,
  `igv` DECIMAL(11,2) NOT NULL,
  `porcentaje_igv` DECIMAL(11,2) NOT NULL DEFAULT 18.00,
  `valor_total` DECIMAL(11,2) NOT NULL,
  `importe_total` DECIMAL(11,2) NOT NULL,
  `unidad` CHAR(3) NOT NULL DEFAULT 'NIU',
  PRIMARY KEY (`id`),
  KEY `idx_ncd_nc` (`idnc`),
  CONSTRAINT `fk_ncd_nc` FOREIGN KEY (`idnc`) REFERENCES `nota_credito` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `nota_debito` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `idemisor` INT DEFAULT 1,
  `tipocomp` CHAR(2) NOT NULL DEFAULT '08',
  `idserie` INT DEFAULT NULL,
  `serie` CHAR(4) NOT NULL,
  `correlativo` INT NOT NULL,
  `fecha_emision` DATE NOT NULL,
  `codmoneda` CHAR(3) NOT NULL DEFAULT 'PEN',
  `op_gravadas` DECIMAL(11,2) NOT NULL DEFAULT 0.00,
  `op_exoneradas` DECIMAL(11,2) NOT NULL DEFAULT 0.00,
  `op_inafectas` DECIMAL(11,2) NOT NULL DEFAULT 0.00,
  `igv` DECIMAL(11,2) NOT NULL DEFAULT 0.00,
  `total` DECIMAL(11,2) NOT NULL DEFAULT 0.00,
  `codcliente` INT DEFAULT NULL,
  `tipocomp_ref` CHAR(2) NOT NULL,
  `serie_ref` CHAR(4) NOT NULL,
  `correlativo_ref` INT NOT NULL,
  `codmotivo` VARCHAR(5) NOT NULL,
  `feestado` CHAR(1) DEFAULT NULL,
  `fecodigoerror` VARCHAR(10) DEFAULT NULL,
  `femensajesunat` MEDIUMTEXT,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- ============================================================================
-- 6. EXTENSIÓN TIENDA VIRTUAL Y TRACKING EN VIVO
-- ============================================================================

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
  CONSTRAINT `fk_tpm_producto` FOREIGN KEY (`producto_codigo`) REFERENCES `producto` (`codigo`) ON DELETE CASCADE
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
  `payment_method` VARCHAR(30) NOT NULL DEFAULT 'contra_entrega',
  `payment_details` VARCHAR(255) NOT NULL DEFAULT '',
  `shipping_cost` DECIMAL(11,2) NOT NULL DEFAULT 0.00,
  `paid_upfront` DECIMAL(11,2) NOT NULL DEFAULT 0.00,
  `balance_due` DECIMAL(11,2) NOT NULL DEFAULT 0.00,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_tt_venta` (`venta_id`),
  UNIQUE KEY `uk_tt_tracking` (`tracking_code`),
  CONSTRAINT `fk_tt_venta` FOREIGN KEY (`venta_id`) REFERENCES `venta` (`id`) ON DELETE CASCADE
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
  CONSTRAINT `fk_tte_venta` FOREIGN KEY (`venta_id`) REFERENCES `venta` (`id`) ON DELETE CASCADE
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

-- ============================================================================
-- 7. DATOS INICIALES INDISPENSABLES (UNIDADES, SERIES, MONEDA, LOCAL BASE)
-- ============================================================================

INSERT IGNORE INTO `unidad` (`codigo`, `descripcion`, `factor_base`) VALUES
  ('NIU', 'UNIDADES', 1),
  ('DEC', 'DECENAS', 10),
  ('DZN', 'DOCENAS', 12),
  ('CEN', 'CIENTOS', 100),
  ('BX',  'CAJAS', 1);

INSERT IGNORE INTO `moneda` (`codigo`, `descripcion`) VALUES
  ('PEN', 'SOLES'),
  ('USD', 'DÓLARES AMERICANOS');

INSERT IGNORE INTO `tipo_documento` (`codigo`, `descripcion`) VALUES
  ('1', 'DNI'),
  ('4', 'CARNET DE EXTRANJERÍA'),
  ('6', 'RUC');

INSERT IGNORE INTO `tipo_comprobante` (`codigo`, `descripcion`) VALUES
  ('01', 'FACTURA ELECTRÓNICA'),
  ('03', 'BOLETA DE VENTA ELECTRÓNICA'),
  ('07', 'NOTA DE CRÉDITO ELECTRÓNICA'),
  ('08', 'NOTA DE DÉBITO ELECTRÓNICA'),
  ('09', 'GUÍA DE REMISIÓN REMITENTE'),
  ('10', 'PROFORMA / NOTA DE VENTA');

INSERT IGNORE INTO `tipo_afectacion` (`codigo`, `descripcion`, `codigo_afectacion`, `nombre_afectacion`, `tipo_afectacion`) VALUES
  ('10', 'Gravado - Operación Onerosa', '1000', 'IGV', 'VAT'),
  ('20', 'Exonerado - Operación Onerosa', '9997', 'EXO', 'VAT'),
  ('30', 'Inafecto - Operación Onerosa', '9998', 'INA', 'FRE');

INSERT IGNORE INTO `locales` (`id`, `nombre`, `tipo`, `tipo_establecimiento`, `codigo_sunat`, `numero_serie`, `direccion`, `telefono`, `estado`) VALUES
  (1, 'Almacén Central Lima', 'ALMACEN', 'DOMICILIO', '0000', 1, 'Av. Javier Prado Este 4200, Santiago de Surco, Lima', '01-5550100', 1),
  (2, 'Tienda Miraflores', 'TIENDA', 'ANEXO', '0001', 2, 'Av. Larco 745, Miraflores, Lima', '01-5550200', 1);

INSERT IGNORE INTO `serie` (`id`, `tipocomp`, `serie`, `correlativo`, `local_id`) VALUES
  (1, '10', 'P001', 0, 1),
  (2, '01', 'F001', 0, 1),
  (3, '03', 'B001', 0, 1),
  (4, '09', 'T001', 0, 1),
  (5, '07', 'FC01', 0, 1),
  (6, '07', 'BC01', 0, 1);

INSERT IGNORE INTO `emisor` (`id`, `tipodoc`, `ruc`, `razon_social`, `nombre_comercial`, `direccion`, `pais`, `departamento`, `provincia`, `distrito`, `ubigeo`, `telefono`) VALUES
  (1, '6', '20601234567', 'MERCOVA COMERCIAL S.A.C.', 'MERCOVA', 'Av. Javier Prado Este 4200, Surco, Lima', 'PE', 'LIMA', 'LIMA', 'SANTIAGO DE SURCO', '150140', '01-5550100');

SET SQL_MODE = @OLD_SQL_MODE;
SET FOREIGN_KEY_CHECKS = @OLD_FOREIGN_KEY_CHECKS;
