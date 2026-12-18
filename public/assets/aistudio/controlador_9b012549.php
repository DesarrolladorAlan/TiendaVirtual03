<?php
session_start();

// Enrutador principal
file_put_contents(__DIR__ . '/debug.log', date('Y-m-d H:i:s') . " - Llegó al controlador\n", FILE_APPEND);
error_reporting(E_ALL);
ini_set('display_errors', 0);
ini_set('log_errors', 1);
ini_set('error_log', __DIR__ . '/debug.log');

require_once __DIR__ . "/../ado/clsCompartido.php";
require_once __DIR__ . "/../ado/clsEmisor.php";
require_once __DIR__ . "/../ado/clsVenta.php";
require_once __DIR__ . "/../ado/clsNotaCredito.php";
require_once __DIR__ . "/../ado/clsNotaDebito.php";
require_once __DIR__ . "/../ado/clsCliente.php";
require_once __DIR__ . "/../ado/clsCompra.php";
require_once __DIR__ . "/../ado/clsProveedor.php";
require_once __DIR__ . "/../ado/clsProducto.php";
require_once __DIR__ . "/../ado/clsTransportista.php";

require_once __DIR__ . "/../xml.php";
require_once __DIR__ . "/../cantidad_en_letras.php";
require_once __DIR__ . "/../ApiFacturacion.php";
require_once __DIR__ . '/../config.php';

file_put_contents(__DIR__ . '/debug.log', print_r($_POST, true), FILE_APPEND);
file_put_contents(__DIR__ . '/debug.log', print_r($_FILES, true), FILE_APPEND);

if (!isset($_POST['accion']) && !isset($_GET['accion'])) {
    die("Error: No se especificó acción.");
}

$accion = $_POST['accion'] ?? $_GET['accion'];

// Enrutamiento
if (in_array($accion, [
    'LISTAR_SERIES', 'OBTENER_CORRELATIVO', 'CONSULTA_RUC', 'CONSULTA_DNI',
    'ADD_PRODUCTO', 'CANCELAR_CARRITO', 'GUARDAR_VENTA', 'GUARDAR_NC',
    'GUARDAR_ND', 'ENVIO_RESUMEN', 'ENVIO_BAJAS', 'CONSULTAR_DOCUMENTO',
    'OBTENER_SERIES_DISPONIBLES', 'BUSCAR_PRODUCTOS_ACTIVOS',
    'BUSCAR_COMPROBANTE_REFERENCIA', 'REENVIAR_VENTA', 'LISTAR_VENTAS_FILTRADO',
    'REGISTRAR_PAGO_CONTADO', 'BUSCAR_VENTA_POR_ID', 'LISTAR_PAGOS_RECIBIDOS',
    'OBTENER_VENTA_COMPLETA', 'LISTAR_PAGOS_RECIBIDOS_TABLA_PAGOS_RECIBIDOS',
    'BUSCAR_VENTAS_PARA_PAGO', 'REGISTRAR_PAGO_CONTADO_MANUAL',
    'BUSCAR_PRODUCTOS_SUGERENCIAS', 'OBTENER_KARDEX_PRODUCTO', 'OBTENER_KARDEX_SERIE',
    'GUARDAR_PROFORMA', 'CONVERTIR_PROFORMA',
    'ELIMINAR_PROFORMA', 'OBTENER_TIPO_COMPROBANTE',
    'ELIMINAR_PAGO',
    'BUSCAR_PROFORMAS_PENDIENTES', 'OBTENER_PROFORMA_PARA_CONVERTIR', 'VERIFICAR_PAGO',
    'OBTENER_ENTREGA_VENTA', 'LISTAR_FORMAS_PAGO_VENTA', 'DESCARGAR_ARCHIVO_PAGO'
])) {
    require_once __DIR__ . '/controlador_ventas.php';
} elseif (in_array($accion, [
    'OBTENER_SERIES_STOCK',
    'OBTENER_STOCK_GENERAL',
    'STOCK_GENERAL_PRODUCTOS', // 🔥 AQUÍ ESTABA EL ERROR, FALTABA ESTA ACCIÓN
    'OBTENER_REPORTE_VENCIMIENTOS',
    'GENERAR_PDF_SERIES_STOCK',
    'GENERAR_PDF_VENTAS',
    'GENERAR_PDF_STOCK_GENERAL',
    'GENERAR_PDF_STOCK_POSITIVO'
])) {
    require_once __DIR__ . '/controlador_reportes.php';
} elseif (in_array($accion, [
    'BUSCAR_VENTA_CREDITO', 'GENERAR_CREDITO', 'LISTAR_CREDITOS',
    'OBTENER_DETALLE_CREDITO', 'REGISTRAR_PAGO_CREDITO', 'ANULAR_CREDITO', 'OBTENER_PAGOS_CREDITO', 'OBTENER_CREDITO_COMPLETO', 'ANULAR_PAGO_CREDITO'
])) {
    require_once __DIR__ . '/controlador_creditos.php';
} elseif (in_array($accion, [
    'LISTAR_USUARIOS', 'OBTENER_USUARIO', 'ACTUALIZAR_USUARIO', 'CAMBIAR_CLAVE'
])) {
    require_once __DIR__ . '/controlador_usuarios.php';
} elseif (strpos($accion, 'TRASLADO') !== false) {
    require_once __DIR__ . '/controlador_traslados.php';
} elseif (strpos($accion, 'LOCAL') !== false) {
    require_once __DIR__ . '/controlador_locales.php';
} elseif (strpos($accion, 'COMPRA') !== false) { 
    require_once __DIR__ . '/controlador_compras.php';
} elseif (strpos($accion, 'PRODUCTO') !== false) {
    require_once __DIR__ . '/controlador_productos.php';
} elseif (strpos($accion, 'PROVEEDOR') !== false) {
    require_once __DIR__ . '/controlador_proveedor.php';
} elseif (strpos($accion, 'CLIENTE') !== false) {
    require_once __DIR__ . '/controlador_cliente.php';
} elseif (strpos($accion, 'TRANSPORTISTA') !== false) {
    require_once __DIR__ . '/controlador_transportista.php';
} elseif (strpos($accion, 'CONDUCTOR') !== false) {
    require_once __DIR__ . '/controlador_conductores.php';
} elseif (in_array($accion, [
    'LISTAR_GUIAS', 'OBTENER_CORRELATIVO_GUIA', 'BUSCAR_COMPROBANTE_REFERENCIA_GUIA', 'GUARDAR_GUIA', 'BUSCAR_UBIGEO'
])) {
    require_once __DIR__ . '/controlador_guias.php';
} else {
    echo "Acción no válida: " . htmlspecialchars($accion);
}
?>