-- --------------------------------------------------------
-- Host:                         127.0.0.1
-- Versión del servidor:         8.4.3 - MySQL Community Server - GPL
-- SO del servidor:              Win64
-- HeidiSQL Versión:             12.8.0.6908
-- --------------------------------------------------------

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET NAMES utf8 */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;


-- Volcando estructura de base de datos para u619026678_weallytumex
CREATE DATABASE IF NOT EXISTS `u619026678_weallytumex` /*!40100 DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci */ /*!80016 DEFAULT ENCRYPTION='N' */;
USE `u619026678_weallytumex`;

-- Volcando estructura para tabla u619026678_weallytumex.cliente
CREATE TABLE IF NOT EXISTS `cliente` (
  `id` int NOT NULL AUTO_INCREMENT,
  `tipodoc` char(1) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `nrodoc` varchar(15) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `razon_social` varchar(100) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `direccion` varchar(100) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `telefono` varchar(20) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `email` varchar(100) COLLATE utf8mb4_general_ci DEFAULT NULL,
  PRIMARY KEY (`id`) USING BTREE,
  KEY `fk_tipodoc` (`tipodoc`) USING BTREE
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci ROW_FORMAT=DYNAMIC;

-- La exportación de datos fue deseleccionada.

-- Volcando estructura para tabla u619026678_weallytumex.compra
CREATE TABLE IF NOT EXISTS `compra` (
  `id` int NOT NULL AUTO_INCREMENT,
  `tipo_documento` varchar(20) NOT NULL COMMENT 'Factura, Boleta, DUA, Guia, StockInicial, PendienteFactura',
  `serie` varchar(10) DEFAULT NULL,
  `numero` varchar(20) DEFAULT NULL,
  `fecha_emision` date NOT NULL,
  `proveedor_id` int DEFAULT NULL,
  `proveedor_nombre` varchar(255) DEFAULT NULL,
  `proveedor_doc` varchar(20) DEFAULT NULL,
  `moneda` char(3) DEFAULT 'PEN',
  `total_gravadas` decimal(11,2) DEFAULT '0.00',
  `total_exoneradas` decimal(11,2) DEFAULT '0.00',
  `total_inafectas` decimal(11,2) DEFAULT '0.00',
  `igv` decimal(11,2) DEFAULT '0.00',
  `total` decimal(11,2) DEFAULT '0.00',
  `observaciones` text,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
  `local_id` int DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_compra_local` (`local_id`)
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=latin1;

-- La exportación de datos fue deseleccionada.

-- Volcando estructura para tabla u619026678_weallytumex.compra_detalle
CREATE TABLE IF NOT EXISTS `compra_detalle` (
  `id` int NOT NULL AUTO_INCREMENT,
  `compra_id` int NOT NULL,
  `producto_id` int NOT NULL,
  `cantidad` decimal(11,2) NOT NULL,
  `precio_unitario` decimal(11,2) NOT NULL COMMENT 'Precio sin IGV',
  `precio_con_igv` decimal(11,2) NOT NULL COMMENT 'Precio con IGV',
  `igv` decimal(11,2) NOT NULL,
  `total` decimal(11,2) NOT NULL,
  `requiere_serie` tinyint(1) DEFAULT '0',
  `unidad` char(3) DEFAULT NULL,
  `factor_unidad` decimal(11,2) NOT NULL DEFAULT '1.00',
  `cantidad_base` decimal(11,2) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `compra_id` (`compra_id`),
  KEY `producto_id` (`producto_id`)
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=latin1;

-- La exportación de datos fue deseleccionada.

-- Volcando estructura para tabla u619026678_weallytumex.compra_detalle_series
CREATE TABLE IF NOT EXISTS `compra_detalle_series` (
  `id` int NOT NULL AUTO_INCREMENT,
  `compra_detalle_id` int NOT NULL,
  `numero_serie` varchar(50) NOT NULL,
  `idventa` int DEFAULT NULL,
  `local_id` int DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `compra_detalle_id` (`compra_detalle_id`),
  KEY `fk_series_venta` (`idventa`),
  KEY `idx_cds_local` (`local_id`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

-- La exportación de datos fue deseleccionada.

-- Volcando estructura para tabla u619026678_weallytumex.conductores
CREATE TABLE IF NOT EXISTS `conductores` (
  `id` int NOT NULL AUTO_INCREMENT,
  `tipo_doc` char(1) NOT NULL,
  `nro_doc` varchar(15) NOT NULL,
  `nombre` varchar(255) NOT NULL,
  `licencia` varchar(20) NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=latin1;

-- La exportación de datos fue deseleccionada.

-- Volcando estructura para tabla u619026678_weallytumex.control_correlativos
CREATE TABLE IF NOT EXISTS `control_correlativos` (
  `tipo_comprobante` varchar(2) COLLATE latin1_spanish_ci NOT NULL,
  `serie` varchar(4) COLLATE latin1_spanish_ci NOT NULL,
  `ultimo_correlativo` int NOT NULL DEFAULT '0',
  PRIMARY KEY (`tipo_comprobante`,`serie`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_spanish_ci;

-- La exportación de datos fue deseleccionada.

-- Volcando estructura para tabla u619026678_weallytumex.credito
CREATE TABLE IF NOT EXISTS `credito` (
  `id` int NOT NULL AUTO_INCREMENT,
  `id_venta` int NOT NULL,
  `fecha_credito` date NOT NULL,
  `monto_total` decimal(11,2) NOT NULL,
  `cuota_inicial` decimal(11,2) NOT NULL DEFAULT '0.00',
  `saldo_pendiente` decimal(11,2) NOT NULL,
  `moneda` char(3) COLLATE latin1_spanish_ci NOT NULL DEFAULT 'PEN',
  `frecuencia` enum('semanal','quincenal','mensual') COLLATE latin1_spanish_ci NOT NULL,
  `num_cuotas` int NOT NULL,
  `estado` enum('activo','pagado','anulado') COLLATE latin1_spanish_ci NOT NULL DEFAULT 'activo',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `id_venta` (`id_venta`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_spanish_ci;

-- La exportación de datos fue deseleccionada.

-- Volcando estructura para tabla u619026678_weallytumex.cuota
CREATE TABLE IF NOT EXISTS `cuota` (
  `idventa` int DEFAULT NULL,
  `cuota` varchar(20) COLLATE latin1_spanish_ci DEFAULT NULL,
  `monto` decimal(11,2) DEFAULT NULL,
  `fecha` date DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_spanish_ci;

-- La exportación de datos fue deseleccionada.

-- Volcando estructura para tabla u619026678_weallytumex.cuota_credito
CREATE TABLE IF NOT EXISTS `cuota_credito` (
  `id` int NOT NULL AUTO_INCREMENT,
  `id_credito` int NOT NULL,
  `numero` int NOT NULL,
  `fecha_vencimiento` date NOT NULL,
  `monto` decimal(11,2) NOT NULL,
  `saldo_restante` decimal(11,2) NOT NULL,
  `estado` enum('pendiente','pagada','amortizada','anulada') COLLATE latin1_spanish_ci NOT NULL DEFAULT 'pendiente',
  PRIMARY KEY (`id`),
  KEY `id_credito` (`id_credito`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_spanish_ci;

-- La exportación de datos fue deseleccionada.

-- Volcando estructura para tabla u619026678_weallytumex.detalle
CREATE TABLE IF NOT EXISTS `detalle` (
  `id` int NOT NULL AUTO_INCREMENT,
  `idventa` int DEFAULT NULL,
  `item` int DEFAULT NULL,
  `idproducto` int DEFAULT NULL,
  `cantidad` decimal(11,2) DEFAULT NULL,
  `valor_unitario` decimal(11,2) DEFAULT NULL,
  `precio_unitario` decimal(11,2) DEFAULT NULL,
  `igv` decimal(11,2) DEFAULT NULL,
  `porcentaje_igv` decimal(11,2) DEFAULT NULL,
  `valor_total` decimal(11,2) DEFAULT NULL,
  `importe_total` decimal(11,2) DEFAULT NULL,
  `unidad` char(3) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `factor_unidad` decimal(11,2) NOT NULL DEFAULT '1.00',
  `cantidad_base` decimal(11,2) DEFAULT NULL,
  PRIMARY KEY (`id`) USING BTREE,
  KEY `fk_venta` (`idventa`) USING BTREE,
  KEY `fk_producto` (`idproducto`) USING BTREE
) ENGINE=InnoDB AUTO_INCREMENT=24 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- La exportación de datos fue deseleccionada.

-- Volcando estructura para tabla u619026678_weallytumex.emisor
CREATE TABLE IF NOT EXISTS `emisor` (
  `id` int NOT NULL AUTO_INCREMENT,
  `tipodoc` char(1) DEFAULT NULL,
  `ruc` char(11) DEFAULT NULL,
  `razon_social` varchar(100) DEFAULT NULL,
  `nombre_comercial` varchar(100) DEFAULT NULL,
  `direccion` varchar(200) DEFAULT NULL,
  `pais` varchar(100) DEFAULT NULL,
  `departamento` varchar(100) DEFAULT NULL,
  `provincia` varchar(100) DEFAULT NULL,
  `distrito` varchar(100) DEFAULT NULL,
  `ubigeo` char(6) DEFAULT NULL,
  `usuario_secundario` varchar(20) DEFAULT NULL,
  `clave_usuario_secundario` varchar(20) DEFAULT NULL,
  `sunat_client_id` varchar(255) DEFAULT NULL,
  `sunat_client_secret` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`) USING BTREE
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=latin1 ROW_FORMAT=DYNAMIC;

-- La exportación de datos fue deseleccionada.

-- Volcando estructura para tabla u619026678_weallytumex.envio_resumen
CREATE TABLE IF NOT EXISTS `envio_resumen` (
  `idenvio` int NOT NULL AUTO_INCREMENT,
  `idemisor` int DEFAULT NULL,
  `fecha_envio` date DEFAULT NULL,
  `correlativo` int DEFAULT NULL,
  `resumen` smallint DEFAULT NULL,
  `baja` smallint DEFAULT NULL,
  `nombrexml` varchar(50) DEFAULT NULL,
  `feestado` char(1) DEFAULT NULL,
  `fecodigoerror` varchar(10) DEFAULT NULL,
  `femensajesunat` text,
  `ticket` varchar(50) DEFAULT NULL,
  PRIMARY KEY (`idenvio`) USING BTREE
) ENGINE=InnoDB DEFAULT CHARSET=latin1 ROW_FORMAT=DYNAMIC;

-- La exportación de datos fue deseleccionada.

-- Volcando estructura para tabla u619026678_weallytumex.envio_resumen_detalle
CREATE TABLE IF NOT EXISTS `envio_resumen_detalle` (
  `iddetalle` int NOT NULL AUTO_INCREMENT,
  `idenvio` int DEFAULT NULL,
  `idventa` int DEFAULT NULL,
  `condicion` smallint DEFAULT NULL COMMENT '1->Creacion, 2->Actualizacion, 3->Baja',
  PRIMARY KEY (`iddetalle`) USING BTREE,
  KEY `fk_ideenvio` (`idenvio`) USING BTREE,
  KEY `fk_idventa` (`idventa`) USING BTREE
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

-- La exportación de datos fue deseleccionada.

-- Volcando estructura para tabla u619026678_weallytumex.guia_remision
CREATE TABLE IF NOT EXISTS `guia_remision` (
  `id` int NOT NULL AUTO_INCREMENT,
  `idemisor` int NOT NULL,
  `serie` char(4) NOT NULL,
  `correlativo` int NOT NULL,
  `fecha_emision` date NOT NULL,
  `hora_emision` time DEFAULT NULL,
  `codmotivo` varchar(5) NOT NULL COMMENT 'Catálogo 20: Motivos de traslado',
  `descripcion_motivo` varchar(255) DEFAULT NULL,
  `modalidad_transporte` enum('PRIVADO','PUBLICO') NOT NULL,
  `fecha_traslado` date NOT NULL,
  `peso_total` decimal(10,2) NOT NULL,
  `unidad_peso` char(3) NOT NULL COMMENT 'KGM, TNE',
  `num_bultos` int DEFAULT NULL,
  `ruc_remitente` char(11) NOT NULL,
  `razon_social_remitente` varchar(255) NOT NULL,
  `ruc_destinatario` char(11) NOT NULL,
  `razon_social_destinatario` varchar(255) NOT NULL,
  `ubigeo_partida` char(6) NOT NULL,
  `direccion_partida` varchar(255) NOT NULL,
  `ubigeo_llegada` char(6) NOT NULL,
  `direccion_llegada` varchar(255) NOT NULL,
  `doc_referencia_tipo` char(2) DEFAULT NULL COMMENT '01, 03, etc.',
  `doc_referencia_serie` varchar(4) DEFAULT NULL,
  `doc_referencia_numero` int DEFAULT NULL,
  `transportista_ruc` char(11) DEFAULT NULL,
  `transportista_razon_social` varchar(255) DEFAULT NULL,
  `vehiculo_placa` varchar(7) DEFAULT NULL,
  `vehiculo_placa_secundaria` varchar(7) DEFAULT NULL,
  `conductor_tipo_doc` char(1) DEFAULT NULL,
  `conductor_nro_doc` varchar(15) DEFAULT NULL,
  `conductor_nombre` varchar(255) DEFAULT NULL,
  `conductor_licencia` varchar(20) DEFAULT NULL,
  `feestado` char(1) DEFAULT NULL,
  `fecodigoerror` varchar(255) DEFAULT NULL,
  `femensajesunat` text,
  `nombrexml` varchar(50) DEFAULT NULL,
  `xmlbase64` text,
  `cdrbase64` text,
  `estado_sunat` varchar(20) NOT NULL DEFAULT 'pendiente' COMMENT 'pendiente, aceptada, rechazada, no_recibida',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `tipodoc_destinatario` char(1) DEFAULT '6',
  `usuario_id` int DEFAULT NULL,
  `local_id` int DEFAULT NULL,
  `descuenta_stock` tinyint(1) NOT NULL DEFAULT '0',
  PRIMARY KEY (`id`),
  KEY `idemisor` (`idemisor`),
  KEY `idx_guia_local` (`local_id`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=latin1;

-- La exportación de datos fue deseleccionada.

-- Volcando estructura para tabla u619026678_weallytumex.guia_remision_detalle
CREATE TABLE IF NOT EXISTS `guia_remision_detalle` (
  `id` int NOT NULL AUTO_INCREMENT,
  `guia_id` int NOT NULL,
  `item` int NOT NULL,
  `codigo_producto` varchar(30) NOT NULL,
  `descripcion` varchar(255) NOT NULL,
  `cantidad` decimal(11,2) NOT NULL,
  `unidad` char(3) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `guia_id` (`guia_id`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=latin1;

-- La exportación de datos fue deseleccionada.

-- Volcando estructura para tabla u619026678_weallytumex.locales
CREATE TABLE IF NOT EXISTS `locales` (
  `id` int NOT NULL AUTO_INCREMENT,
  `nombre` varchar(100) COLLATE utf8mb4_general_ci NOT NULL,
  `tipo` enum('ALMACEN','TIENDA') COLLATE utf8mb4_general_ci NOT NULL,
  `tipo_establecimiento` enum('DOMICILIO','ANEXO') COLLATE utf8mb4_general_ci DEFAULT NULL,
  `codigo_sunat` char(4) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `numero_serie` smallint unsigned DEFAULT NULL,
  `direccion` varchar(255) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `telefono` varchar(30) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `estado` tinyint(1) NOT NULL DEFAULT '1' COMMENT '1=activo, 0=suspendido',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_locales_nombre` (`nombre`),
  UNIQUE KEY `uk_locales_codigo_sunat` (`codigo_sunat`),
  UNIQUE KEY `uk_locales_numero_serie` (`numero_serie`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- La exportación de datos fue deseleccionada.

-- Volcando estructura para tabla u619026678_weallytumex.login_intentos
CREATE TABLE IF NOT EXISTS `login_intentos` (
  `id` int NOT NULL AUTO_INCREMENT,
  `ip` varchar(45) COLLATE utf8mb4_general_ci NOT NULL,
  `username` varchar(100) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `intentos` int DEFAULT '1',
  `ultimo_intento` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `bloqueado_hasta` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `ip` (`ip`,`username`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- La exportación de datos fue deseleccionada.

-- Volcando estructura para tabla u619026678_weallytumex.moneda
CREATE TABLE IF NOT EXISTS `moneda` (
  `codigo` char(3) NOT NULL,
  `descripcion` varchar(50) DEFAULT NULL,
  PRIMARY KEY (`codigo`) USING BTREE
) ENGINE=InnoDB DEFAULT CHARSET=latin1 ROW_FORMAT=DYNAMIC;

-- La exportación de datos fue deseleccionada.

-- Volcando estructura para tabla u619026678_weallytumex.nota_credito
CREATE TABLE IF NOT EXISTS `nota_credito` (
  `id` int NOT NULL AUTO_INCREMENT,
  `idemisor` int DEFAULT NULL,
  `tipocomp` char(2) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `idserie` int DEFAULT NULL,
  `serie` char(4) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `correlativo` int DEFAULT NULL,
  `fecha_emision` date DEFAULT NULL,
  `codmoneda` char(3) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `op_gravadas` decimal(11,2) DEFAULT NULL,
  `op_exoneradas` decimal(11,2) DEFAULT NULL,
  `op_inafectas` decimal(11,2) DEFAULT NULL,
  `igv` decimal(11,2) DEFAULT NULL,
  `total` decimal(11,2) DEFAULT NULL,
  `codcliente` int DEFAULT NULL,
  `tipocomp_ref` char(2) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `serie_ref` char(4) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `correlativo_ref` int DEFAULT NULL,
  `codmotivo` varchar(5) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `feestado` char(1) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `fecodigoerror` varchar(10) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `femensajesunat` mediumtext COLLATE utf8mb4_general_ci,
  `usuario_id` int DEFAULT NULL,
  PRIMARY KEY (`id`) USING BTREE,
  KEY `fk_tipcomp` (`tipocomp`) USING BTREE,
  KEY `fk_moneda` (`codmoneda`) USING BTREE,
  KEY `fk_cliente` (`codcliente`) USING BTREE,
  KEY `fk_serie` (`idserie`) USING BTREE,
  KEY `fk_emisor` (`idemisor`) USING BTREE,
  KEY `usuario_id` (`usuario_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci ROW_FORMAT=DYNAMIC;

-- La exportación de datos fue deseleccionada.

-- Volcando estructura para tabla u619026678_weallytumex.nota_credito_detalle
CREATE TABLE IF NOT EXISTS `nota_credito_detalle` (
  `id` int NOT NULL AUTO_INCREMENT,
  `idnc` int DEFAULT NULL,
  `item` int DEFAULT NULL,
  `idproducto` int DEFAULT NULL,
  `cantidad` decimal(11,2) DEFAULT NULL,
  `valor_unitario` decimal(11,2) DEFAULT NULL,
  `precio_unitario` decimal(11,2) DEFAULT NULL,
  `igv` decimal(11,2) DEFAULT NULL,
  `porcentaje_igv` decimal(11,2) DEFAULT NULL,
  `valor_total` decimal(11,2) DEFAULT NULL,
  `importe_total` decimal(11,2) DEFAULT NULL,
  PRIMARY KEY (`id`) USING BTREE,
  KEY `fk_venta` (`idnc`) USING BTREE,
  KEY `fk_producto` (`idproducto`) USING BTREE
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

-- La exportación de datos fue deseleccionada.

-- Volcando estructura para tabla u619026678_weallytumex.nota_credito_detalle_series
CREATE TABLE IF NOT EXISTS `nota_credito_detalle_series` (
  `id` int NOT NULL AUTO_INCREMENT,
  `nota_credito_detalle_id` int NOT NULL,
  `numero_serie` varchar(50) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `nota_credito_detalle_id` (`nota_credito_detalle_id`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

-- La exportación de datos fue deseleccionada.

-- Volcando estructura para tabla u619026678_weallytumex.nota_debito
CREATE TABLE IF NOT EXISTS `nota_debito` (
  `id` int NOT NULL AUTO_INCREMENT,
  `idemisor` int DEFAULT NULL,
  `tipocomp` char(2) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `idserie` int DEFAULT NULL,
  `serie` char(4) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `correlativo` int DEFAULT NULL,
  `fecha_emision` date DEFAULT NULL,
  `codmoneda` char(3) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `op_gravadas` decimal(11,2) DEFAULT NULL,
  `op_exoneradas` decimal(11,2) DEFAULT NULL,
  `op_inafectas` decimal(11,2) DEFAULT NULL,
  `igv` decimal(11,2) DEFAULT NULL,
  `total` decimal(11,2) DEFAULT NULL,
  `codcliente` int DEFAULT NULL,
  `tipocomp_ref` char(2) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `serie_ref` char(4) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `correlativo_ref` int DEFAULT NULL,
  `codmotivo` varchar(5) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `feestado` char(1) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `fecodigoerror` varchar(10) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `femensajesunat` mediumtext COLLATE utf8mb4_general_ci,
  PRIMARY KEY (`id`) USING BTREE,
  KEY `fk_tipcomp` (`tipocomp`) USING BTREE,
  KEY `fk_moneda` (`codmoneda`) USING BTREE,
  KEY `fk_cliente` (`codcliente`) USING BTREE,
  KEY `fk_serie` (`idserie`) USING BTREE,
  KEY `fk_emisor` (`idemisor`) USING BTREE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci ROW_FORMAT=DYNAMIC;

-- La exportación de datos fue deseleccionada.

-- Volcando estructura para tabla u619026678_weallytumex.pagos
CREATE TABLE IF NOT EXISTS `pagos` (
  `id` int NOT NULL AUTO_INCREMENT,
  `id_venta` int DEFAULT NULL COMMENT 'Venta asociada (pago al contado o cuota inicial de crédito)',
  `id_credito` int DEFAULT NULL COMMENT 'Crédito asociado (si es pago de amortización o cuota)',
  `id_cuota_credito` int DEFAULT NULL COMMENT 'Cuota específica (si aplica)',
  `fecha_pago` date NOT NULL,
  `monto` decimal(11,2) NOT NULL,
  `tipo_pago` enum('contado','cuota_inicial','amortizacion','cuota_completa') COLLATE utf8mb4_general_ci NOT NULL,
  `comprobante` varchar(50) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `cliente_nombre` varchar(255) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `cliente_doc` varchar(20) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `moneda` char(3) COLLATE utf8mb4_general_ci DEFAULT 'PEN',
  `observacion` mediumtext COLLATE utf8mb4_general_ci,
  `estado` enum('activo','eliminado','anulado') COLLATE utf8mb4_general_ci DEFAULT 'activo' COMMENT 'para soft delete',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `id_venta` (`id_venta`),
  KEY `id_credito` (`id_credito`),
  KEY `id_cuota_credito` (`id_cuota_credito`),
  KEY `estado` (`estado`)
) ENGINE=InnoDB AUTO_INCREMENT=14 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- La exportación de datos fue deseleccionada.

-- Volcando estructura para tabla u619026678_weallytumex.pagos_recibidos
CREATE TABLE IF NOT EXISTS `pagos_recibidos` (
  `id` int NOT NULL AUTO_INCREMENT,
  `id_venta` int DEFAULT NULL,
  `fecha_pago` date NOT NULL,
  `monto` decimal(11,2) NOT NULL,
  `tipo_pago` enum('contado','cuota') COLLATE utf8mb4_unicode_ci NOT NULL,
  `comprobante` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `cliente_nombre` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `cliente_doc` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `moneda` char(3) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `observacion` text COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `id_venta` (`id_venta`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- La exportación de datos fue deseleccionada.

-- Volcando estructura para tabla u619026678_weallytumex.pago_credito
CREATE TABLE IF NOT EXISTS `pago_credito` (
  `id` int NOT NULL AUTO_INCREMENT,
  `id_credito` int NOT NULL,
  `id_cuota_credito` int DEFAULT NULL COMMENT 'si es pago de cuota completa',
  `fecha_pago` date NOT NULL,
  `monto` decimal(11,2) NOT NULL,
  `tipo` enum('cuota','amortizacion') COLLATE latin1_spanish_ci NOT NULL,
  `comprobante` varchar(50) COLLATE latin1_spanish_ci DEFAULT NULL,
  `observacion` text COLLATE latin1_spanish_ci,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `id_credito` (`id_credito`),
  KEY `id_cuota_credito` (`id_cuota_credito`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1 COLLATE=latin1_spanish_ci;

-- La exportación de datos fue deseleccionada.

-- Volcando estructura para tabla u619026678_weallytumex.producto
CREATE TABLE IF NOT EXISTS `producto` (
  `codigo` int NOT NULL AUTO_INCREMENT,
  `codigointerno` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci DEFAULT NULL,
  `nombre` varchar(255) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `precio` decimal(11,2) DEFAULT NULL,
  `tipo_precio` char(2) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `precio_incluye_igv` tinyint(1) NOT NULL DEFAULT '1',
  `codigoafectacion` char(2) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `unidad` char(3) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `cantidad_presentacion` int NOT NULL DEFAULT '1',
  `requiere_serie` tinyint(1) NOT NULL DEFAULT '0',
  `stock_actual` decimal(11,2) NOT NULL DEFAULT '0.00',
  `precio_compra` decimal(11,2) DEFAULT NULL,
  `descripcion` mediumtext COLLATE utf8mb4_general_ci,
  `categoria` varchar(100) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `stock_minimo` int DEFAULT '0',
  `imagen` varchar(255) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `estado` tinyint(1) NOT NULL DEFAULT '1' COMMENT '1=activo, 0=suspendido',
  PRIMARY KEY (`codigo`) USING BTREE,
  UNIQUE KEY `uk_codigointerno` (`codigointerno`) USING BTREE,
  KEY `fk_codigoafectacion` (`codigoafectacion`) USING BTREE,
  KEY `fk_unidad` (`unidad`) USING BTREE
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci ROW_FORMAT=DYNAMIC;

-- La exportación de datos fue deseleccionada.

-- Volcando estructura para tabla u619026678_weallytumex.proveedor
CREATE TABLE IF NOT EXISTS `proveedor` (
  `id` int NOT NULL AUTO_INCREMENT,
  `tipo_documento` char(1) DEFAULT NULL,
  `documento` varchar(15) DEFAULT NULL,
  `nombre` varchar(255) DEFAULT NULL,
  `direccion` varchar(255) DEFAULT NULL,
  `telefono` varchar(20) DEFAULT NULL,
  `email` varchar(100) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=12 DEFAULT CHARSET=latin1;

-- La exportación de datos fue deseleccionada.

-- Volcando estructura para tabla u619026678_weallytumex.serie
CREATE TABLE IF NOT EXISTS `serie` (
  `id` int NOT NULL AUTO_INCREMENT,
  `tipocomp` char(2) DEFAULT NULL,
  `serie` varchar(8) DEFAULT NULL,
  `correlativo` int DEFAULT NULL,
  `local_id` int DEFAULT NULL,
  PRIMARY KEY (`id`) USING BTREE,
  KEY `idx_serie_local` (`local_id`)
) ENGINE=InnoDB AUTO_INCREMENT=27 DEFAULT CHARSET=latin1;

-- La exportación de datos fue deseleccionada.

-- Volcando estructura para tabla u619026678_weallytumex.stock_local
CREATE TABLE IF NOT EXISTS `stock_local` (
  `producto_id` int NOT NULL,
  `local_id` int NOT NULL,
  `stock` decimal(11,2) NOT NULL DEFAULT '0.00',
  PRIMARY KEY (`producto_id`,`local_id`),
  KEY `idx_stock_local_local` (`local_id`),
  CONSTRAINT `fk_stock_local_local` FOREIGN KEY (`local_id`) REFERENCES `locales` (`id`),
  CONSTRAINT `fk_stock_local_producto` FOREIGN KEY (`producto_id`) REFERENCES `producto` (`codigo`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- La exportación de datos fue deseleccionada.

-- Volcando estructura para tabla u619026678_weallytumex.tabla_parametrica
CREATE TABLE IF NOT EXISTS `tabla_parametrica` (
  `codigo` varchar(5) NOT NULL,
  `tipo` char(1) NOT NULL,
  `descripcion` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`codigo`,`tipo`) USING BTREE
) ENGINE=InnoDB DEFAULT CHARSET=latin1 ROW_FORMAT=DYNAMIC;

-- La exportación de datos fue deseleccionada.

-- Volcando estructura para tabla u619026678_weallytumex.tipo_afectacion
CREATE TABLE IF NOT EXISTS `tipo_afectacion` (
  `codigo` char(2) NOT NULL,
  `descripcion` varchar(50) DEFAULT NULL,
  `codigo_afectacion` char(4) DEFAULT NULL,
  `nombre_afectacion` char(3) DEFAULT NULL,
  `tipo_afectacion` char(3) DEFAULT NULL,
  PRIMARY KEY (`codigo`) USING BTREE
) ENGINE=InnoDB DEFAULT CHARSET=latin1 ROW_FORMAT=DYNAMIC;

-- La exportación de datos fue deseleccionada.

-- Volcando estructura para tabla u619026678_weallytumex.tipo_comprobante
CREATE TABLE IF NOT EXISTS `tipo_comprobante` (
  `codigo` char(2) NOT NULL,
  `descripcion` varchar(100) DEFAULT NULL,
  PRIMARY KEY (`codigo`) USING BTREE
) ENGINE=InnoDB DEFAULT CHARSET=latin1 ROW_FORMAT=DYNAMIC;

-- La exportación de datos fue deseleccionada.

-- Volcando estructura para tabla u619026678_weallytumex.tipo_documento
CREATE TABLE IF NOT EXISTS `tipo_documento` (
  `codigo` char(1) NOT NULL,
  `descripcion` varchar(50) DEFAULT NULL,
  PRIMARY KEY (`codigo`) USING BTREE
) ENGINE=InnoDB DEFAULT CHARSET=latin1 ROW_FORMAT=DYNAMIC;

-- La exportación de datos fue deseleccionada.

-- Volcando estructura para tabla u619026678_weallytumex.transportista
CREATE TABLE IF NOT EXISTS `transportista` (
  `id` int NOT NULL AUTO_INCREMENT,
  `ruc` char(11) COLLATE utf8mb4_unicode_ci NOT NULL,
  `razon_social` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `direccion` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ubigeo` char(6) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `registro_mtc` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Registro MTC (opcional)',
  `estado` tinyint(1) DEFAULT '1',
  `fecha_creacion` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_ruc` (`ruc`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- La exportación de datos fue deseleccionada.

-- Volcando estructura para tabla u619026678_weallytumex.traslado
CREATE TABLE IF NOT EXISTS `traslado` (
  `id` int NOT NULL AUTO_INCREMENT,
  `fecha` date NOT NULL,
  `local_origen_id` int NOT NULL,
  `local_destino_id` int NOT NULL,
  `observacion` varchar(255) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `usuario_id` int DEFAULT NULL,
  `estado` enum('ACTIVO','ANULADO') COLLATE utf8mb4_general_ci NOT NULL DEFAULT 'ACTIVO',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `anulado_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_traslado_origen` (`local_origen_id`),
  KEY `idx_traslado_destino` (`local_destino_id`),
  CONSTRAINT `fk_traslado_destino` FOREIGN KEY (`local_destino_id`) REFERENCES `locales` (`id`),
  CONSTRAINT `fk_traslado_origen` FOREIGN KEY (`local_origen_id`) REFERENCES `locales` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- La exportación de datos fue deseleccionada.

-- Volcando estructura para tabla u619026678_weallytumex.traslado_detalle
CREATE TABLE IF NOT EXISTS `traslado_detalle` (
  `id` int NOT NULL AUTO_INCREMENT,
  `traslado_id` int NOT NULL,
  `producto_id` int NOT NULL,
  `cantidad` decimal(11,2) NOT NULL,
  `unidad` char(3) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `cantidad_unidad` decimal(11,2) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_trdet_traslado` (`traslado_id`),
  KEY `idx_trdet_producto` (`producto_id`),
  CONSTRAINT `fk_trdet_producto` FOREIGN KEY (`producto_id`) REFERENCES `producto` (`codigo`),
  CONSTRAINT `fk_trdet_traslado` FOREIGN KEY (`traslado_id`) REFERENCES `traslado` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- La exportación de datos fue deseleccionada.

-- Volcando estructura para tabla u619026678_weallytumex.traslado_detalle_series
CREATE TABLE IF NOT EXISTS `traslado_detalle_series` (
  `id` int NOT NULL AUTO_INCREMENT,
  `traslado_detalle_id` int NOT NULL,
  `serie_id` int NOT NULL COMMENT 'compra_detalle_series.id',
  PRIMARY KEY (`id`),
  KEY `idx_trds_detalle` (`traslado_detalle_id`),
  KEY `idx_trds_serie` (`serie_id`),
  CONSTRAINT `fk_trds_detalle` FOREIGN KEY (`traslado_detalle_id`) REFERENCES `traslado_detalle` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- La exportación de datos fue deseleccionada.

-- Volcando estructura para tabla u619026678_weallytumex.ubigeo
CREATE TABLE IF NOT EXISTS `ubigeo` (
  `ubigeo` char(6) COLLATE utf8mb4_general_ci NOT NULL,
  `departamento` varchar(50) COLLATE utf8mb4_general_ci NOT NULL,
  `provincia` varchar(50) COLLATE utf8mb4_general_ci NOT NULL,
  `distrito` varchar(50) COLLATE utf8mb4_general_ci NOT NULL,
  PRIMARY KEY (`ubigeo`),
  KEY `idx_distrito` (`distrito`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- La exportación de datos fue deseleccionada.

-- Volcando estructura para tabla u619026678_weallytumex.unidad
CREATE TABLE IF NOT EXISTS `unidad` (
  `codigo` char(3) NOT NULL,
  `descripcion` varchar(50) DEFAULT NULL,
  PRIMARY KEY (`codigo`) USING BTREE
) ENGINE=InnoDB DEFAULT CHARSET=latin1 ROW_FORMAT=DYNAMIC;

-- La exportación de datos fue deseleccionada.

-- Volcando estructura para tabla u619026678_weallytumex.usuarios
CREATE TABLE IF NOT EXISTS `usuarios` (
  `id` int NOT NULL AUTO_INCREMENT,
  `username` varchar(50) COLLATE utf8mb4_general_ci NOT NULL,
  `password_hash` varchar(255) COLLATE utf8mb4_general_ci NOT NULL,
  `nombre` varchar(100) COLLATE utf8mb4_general_ci NOT NULL,
  `email` varchar(100) COLLATE utf8mb4_general_ci NOT NULL,
  `rol` enum('admin','vendedor') COLLATE utf8mb4_general_ci NOT NULL DEFAULT 'vendedor',
  `local_id` int DEFAULT NULL,
  `estado` tinyint(1) NOT NULL DEFAULT '1' COMMENT '1=activo, 0=inactivo',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `username` (`username`),
  UNIQUE KEY `email` (`email`),
  KEY `idx_usuarios_local` (`local_id`),
  CONSTRAINT `fk_usuarios_local` FOREIGN KEY (`local_id`) REFERENCES `locales` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=11 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- La exportación de datos fue deseleccionada.

-- Volcando estructura para tabla u619026678_weallytumex.vehiculos
CREATE TABLE IF NOT EXISTS `vehiculos` (
  `id` int NOT NULL AUTO_INCREMENT,
  `placa` varchar(7) NOT NULL,
  `placa_secundaria` varchar(7) DEFAULT NULL,
  `marca` varchar(50) DEFAULT NULL,
  `modelo` varchar(50) DEFAULT NULL,
  `config_vehicular` varchar(20) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `placa` (`placa`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

-- La exportación de datos fue deseleccionada.

-- Volcando estructura para tabla u619026678_weallytumex.venta
CREATE TABLE IF NOT EXISTS `venta` (
  `id` int NOT NULL AUTO_INCREMENT,
  `idemisor` int DEFAULT NULL,
  `tipocomp` char(2) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `idserie` int DEFAULT NULL,
  `serie` char(4) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `correlativo` int DEFAULT NULL,
  `fecha_emision` date DEFAULT NULL,
  `codmoneda` char(3) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `op_gravadas` decimal(11,2) DEFAULT NULL,
  `op_exoneradas` decimal(11,2) DEFAULT NULL,
  `op_inafectas` decimal(11,2) DEFAULT NULL,
  `igv` decimal(11,2) DEFAULT NULL,
  `total` decimal(11,2) DEFAULT NULL,
  `codcliente` int DEFAULT NULL,
  `feestado` char(1) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `fecodigoerror` varchar(255) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `femensajesunat` mediumtext COLLATE utf8mb4_general_ci,
  `nombrexml` varchar(50) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `xmlbase64` mediumtext COLLATE utf8mb4_general_ci,
  `cdrbase64` mediumtext COLLATE utf8mb4_general_ci,
  `forma_pago` varchar(50) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `monto_pendiente` decimal(11,2) DEFAULT NULL,
  `estado_sunat` varchar(20) COLLATE utf8mb4_general_ci NOT NULL DEFAULT 'pendiente' COMMENT 'pendiente, aceptada, rechazada, no_recibida',
  `usuario_id` int DEFAULT NULL,
  `es_proforma` tinyint(1) NOT NULL DEFAULT '0' COMMENT '1 = es una proforma',
  `tipo_destino` char(2) COLLATE utf8mb4_general_ci DEFAULT NULL COMMENT '01=Factura, 03=Boleta (solo para proformas)',
  `venta_convertida_id` int DEFAULT NULL COMMENT 'ID de la venta real generada a partir de esta proforma',
  `eliminado` tinyint(1) NOT NULL DEFAULT '0' COMMENT '1 = eliminado',
  `local_id` int DEFAULT NULL,
  `entrega_tipo` enum('LOCAL','DELIVERY') COLLATE utf8mb4_general_ci DEFAULT NULL,
  `entrega_local_id` int DEFAULT NULL,
  `entrega_detalle` varchar(255) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `pago_verificado` tinyint(1) NOT NULL DEFAULT '0',
  `pago_verificado_por` int DEFAULT NULL,
  `pago_verificado_at` datetime DEFAULT NULL,
  `proforma_origen_id` int DEFAULT NULL COMMENT 'proforma de la que nació este comprobante',
  PRIMARY KEY (`id`) USING BTREE,
  KEY `fk_tipcomp` (`tipocomp`) USING BTREE,
  KEY `fk_moneda` (`codmoneda`) USING BTREE,
  KEY `fk_cliente` (`codcliente`) USING BTREE,
  KEY `fk_serie` (`idserie`) USING BTREE,
  KEY `fk_emisor` (`idemisor`) USING BTREE,
  KEY `usuario_id` (`usuario_id`),
  KEY `idx_proforma` (`es_proforma`,`venta_convertida_id`),
  KEY `idx_venta_local` (`local_id`),
  KEY `idx_venta_proforma_origen` (`proforma_origen_id`)
) ENGINE=InnoDB AUTO_INCREMENT=23 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci ROW_FORMAT=DYNAMIC;

-- La exportación de datos fue deseleccionada.

-- Volcando estructura para tabla u619026678_weallytumex.venta_detalle_series
CREATE TABLE IF NOT EXISTS `venta_detalle_series` (
  `id` int NOT NULL AUTO_INCREMENT,
  `venta_detalle_id` int NOT NULL,
  `numero_serie` varchar(50) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `venta_detalle_id` (`venta_detalle_id`)
) ENGINE=InnoDB DEFAULT CHARSET=latin1;

-- La exportación de datos fue deseleccionada.

-- Volcando estructura para tabla u619026678_weallytumex.venta_formas_pago
CREATE TABLE IF NOT EXISTS `venta_formas_pago` (
  `id` int NOT NULL AUTO_INCREMENT,
  `venta_id` int NOT NULL,
  `forma` varchar(40) COLLATE utf8mb4_general_ci NOT NULL,
  `monto` decimal(11,2) NOT NULL DEFAULT '0.00',
  `nro_operacion` varchar(60) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `archivo` varchar(255) COLLATE utf8mb4_general_ci DEFAULT NULL COMMENT 'nombre guardado en uploads/pagos/',
  `archivo_nombre` varchar(255) COLLATE utf8mb4_general_ci DEFAULT NULL COMMENT 'nombre original del archivo',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_vfp_venta` (`venta_id`)
) ENGINE=InnoDB AUTO_INCREMENT=19 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- La exportación de datos fue deseleccionada.

/*!40103 SET TIME_ZONE=IFNULL(@OLD_TIME_ZONE, 'system') */;
/*!40101 SET SQL_MODE=IFNULL(@OLD_SQL_MODE, '') */;
/*!40014 SET FOREIGN_KEY_CHECKS=IFNULL(@OLD_FOREIGN_KEY_CHECKS, 1) */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40111 SET SQL_NOTES=IFNULL(@OLD_SQL_NOTES, 1) */;
