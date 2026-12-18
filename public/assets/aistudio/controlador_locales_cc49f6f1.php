<?php
// Acciones para locales (solo administrador)
require_once __DIR__ . '/../ado/clsLocal.php';

header('Content-Type: application/json; charset=utf-8');

// Crear, editar y suspender locales: solo administrador. Consultar el stock: cualquier usuario con sesión.
if ($accion === 'OBTENER_STOCK_LOCAL') {
    if (empty($_SESSION['usuario_id'])) {
        echo json_encode(['success' => false, 'error' => 'Sesión no válida. Vuelva a iniciar sesión.']);
        exit;
    }
} elseif (($_SESSION['rol'] ?? '') !== 'admin') {
    echo json_encode(['success' => false, 'error' => 'Solo el administrador puede gestionar los locales.']);
    exit;
}

$objLocal = new clsLocal();

try {
    switch ($accion) {
        case 'GUARDAR_LOCAL':
        case 'ACTUALIZAR_LOCAL':
            $nombre = trim($_POST['nombre'] ?? '');
            $tipo   = $_POST['tipo'] ?? '';
            if ($nombre === '') {
                throw new Exception('El nombre es obligatorio.');
            }
            if (!in_array($tipo, ['ALMACEN', 'TIENDA'], true)) {
                throw new Exception('Seleccione el tipo de local (Almacén o Tienda).');
            }
            $direccion = trim($_POST['direccion'] ?? '');
            $telefono  = trim($_POST['telefono'] ?? '');
            $datos = [
                'nombre'    => mb_substr($nombre, 0, 100),
                'tipo'      => $tipo,
                'direccion' => $direccion === '' ? null : mb_substr($direccion, 0, 255),
                'telefono'  => $telefono === '' ? null : mb_substr($telefono, 0, 30),
                'tipo_establecimiento' => $_POST['tipo_establecimiento'] ?? '',
                'codigo_sunat'         => trim($_POST['codigo_sunat'] ?? ''),
                'numero_serie'         => trim($_POST['numero_serie'] ?? ''),
            ];

            if ($accion === 'GUARDAR_LOCAL') {
                $id = $objLocal->insertar($datos);
            } else {
                $id = (int)($_POST['id'] ?? 0);
                $objLocal->actualizar($id, $datos);
            }
            echo json_encode(['success' => true, 'id' => $id]);
            break;

        case 'CAMBIAR_ESTADO_LOCAL':
            $objLocal->cambiarEstado((int)($_POST['id'] ?? 0), (int)($_POST['estado'] ?? 0));
            echo json_encode(['success' => true]);
            break;

        case 'OBTENER_STOCK_LOCAL':
            $id = (int)($_POST['id'] ?? 0);
            $local = $objLocal->obtener($id);
            if (!$local) {
                throw new Exception('El local no existe.');
            }
            echo json_encode([
                'success' => true,
                'local'   => $local['nombre'],
                'items'   => $objLocal->stockDeLocal($id, !empty($_POST['solo_positivo']))
            ]);
            break;

        default:
            echo json_encode(['success' => false, 'error' => 'Acción no válida en locales']);
    }
} catch (Exception $e) {
    echo json_encode(['success' => false, 'error' => $e->getMessage()]);
}
