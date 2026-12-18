<?php
require_once __DIR__ . '/../ado/clsTransportista.php';

$objTransportista = new clsTransportista();
$accion = $_POST['accion'] ?? $_GET['accion'] ?? '';

switch ($accion) {
    case 'LISTAR_TRANSPORTISTA':
        $filtro = $_POST['filtro'] ?? '';
        $data = $objTransportista->listar($filtro);
        echo json_encode(["data" => $data]);
        break;

    case 'OBTENER_TRANSPORTISTA':
        $id = $_POST['id'] ?? 0;
        $data = $objTransportista->obtenerPorId($id);
        echo json_encode($data);
        break;

    case 'OBTENER_TRANSPORTISTA_POR_RUC':
        $ruc = $_POST['ruc'] ?? '';
        $data = $objTransportista->obtenerPorRuc($ruc);
        echo json_encode($data);
        break;

    case 'GUARDAR_TRANSPORTISTA':
        $id = $_POST['id'] ?? 0;
        $datos = [
            'ruc' => $_POST['ruc'],
            'razon_social' => $_POST['razon_social'],
            'direccion' => $_POST['direccion'] ?? null,
            'ubigeo' => $_POST['ubigeo'] ?? null,
            'registro_mtc' => $_POST['registro_mtc'] ?? null
        ];
        if ($id > 0) {
            $resultado = $objTransportista->actualizar($id, $datos);
        } else {
            $resultado = $objTransportista->insertar($datos);
        }
        echo json_encode(['success' => $resultado > 0, 'id' => $resultado]);
        break;

    case 'ELIMINAR_TRANSPORTISTA':
        $id = $_POST['id'] ?? 0;
        $resultado = $objTransportista->eliminar($id);
        echo json_encode(['success' => $resultado > 0]);
        break;

    default:
        echo json_encode(['error' => 'Acción no válida en transportistas']);
}
?>