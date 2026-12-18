<?php
// Acciones para traslados entre locales
require_once __DIR__ . '/../ado/clsTraslado.php';

header('Content-Type: application/json; charset=utf-8');

$objTraslado = new clsTraslado();

try {
    switch ($accion) {
        case 'BUSCAR_ITEMS_TRASLADO':
            $filtro = trim($_POST['filtro'] ?? '');
            $origen = (int)($_POST['local_origen'] ?? 0);
            $items = $objTraslado->buscarItems($filtro, $origen);
            $resp = ['success' => true, 'items' => $items];
            if (!$items && $filtro !== '') {
                // Ayuda: dónde sí hay stock de lo que se buscó
                $resp['otros'] = $objTraslado->ubicacionesDeStock($filtro, $origen);
            }
            echo json_encode($resp);
            break;

        case 'OBTENER_SERIES_TRASLADO':
            echo json_encode([
                'series' => $objTraslado->seriesDisponibles(
                    (int)($_POST['producto_id'] ?? 0),
                    (int)($_POST['local_origen'] ?? 0)
                )
            ]);
            break;

        case 'GUARDAR_TRASLADO':
            $items = json_decode($_POST['items'] ?? '[]', true);
            if (!is_array($items)) {
                $items = [];
            }
            $id = $objTraslado->crear([
                'fecha'       => $_POST['fecha'] ?? date('Y-m-d'),
                'origen'      => (int)($_POST['origen'] ?? 0),
                'destino'     => (int)($_POST['destino'] ?? 0),
                'observacion' => $_POST['observacion'] ?? '',
                'usuario_id'  => $_SESSION['usuario_id'] ?? null,
            ], $items);
            echo json_encode(['success' => true, 'id' => $id]);
            break;

        case 'OBTENER_TRASLADO':
            $r = $objTraslado->obtener((int)($_POST['id'] ?? 0));
            if (!$r) {
                throw new Exception('El traslado no existe.');
            }
            echo json_encode(['success' => true, 'traslado' => $r['traslado'], 'detalle' => $r['detalle']]);
            break;

        case 'ANULAR_TRASLADO':
            if (($_SESSION['rol'] ?? '') !== 'admin') {
                throw new Exception('Solo el administrador puede anular traslados.');
            }
            $objTraslado->anular((int)($_POST['id'] ?? 0));
            echo json_encode(['success' => true]);
            break;

        default:
            echo json_encode(['success' => false, 'error' => 'Acción no válida en traslados']);
    }
} catch (Exception $e) {
    echo json_encode(['success' => false, 'error' => $e->getMessage()]);
}
