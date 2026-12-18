<?php
// controlador_cliente.php
$objCliente = new clsCliente();

switch ($accion) {
    case 'BUSCAR_CLIENTE':
        $filtro = $_POST['filtro'];
        $clientes = $objCliente->buscarCliente($filtro);
        echo json_encode($clientes);
        break;

    // NUEVA ACCIÓN: Buscar cliente completo por número de documento
    case 'BUSCAR_CLIENTE_COMPLETO':
    $nrodoc = $_POST['nrodoc'] ?? '';
    $tipodoc = $_POST['tipodoc'] ?? null;
    if (empty($nrodoc)) {
        echo json_encode(['existe' => false, 'error' => 'Nro documento vacío']);
        break;
    }
    $cliente = $objCliente->consultarClienteCompleto($nrodoc, $tipodoc);
    // LOG temporal
    error_log("=== consultarClienteCompleto resultado ===");
    error_log(print_r($cliente, true));
    if ($cliente) {
        echo json_encode([
            'existe' => true,
            'id' => $cliente['id'],
            'tipodoc' => $cliente['tipodoc'],
            'nrodoc' => $cliente['nrodoc'],
            'razon_social' => $cliente['razon_social'],
            'direccion' => $cliente['direccion'] ?? '',
            'telefono' => $cliente['telefono'] ?? '',
            'email' => $cliente['email'] ?? ''
        ]);
    } else {
        echo json_encode(['existe' => false]);
    }
    break;

    case 'GUARDAR_CLIENTE':
        $tipodoc = $_POST['tipodoc'];
        $nrodoc = $_POST['nrodoc'];
        if ($objCliente->existeCliente($tipodoc, $nrodoc)) {
            echo "error: Ya existe un cliente con el mismo tipo y número de documento.";
            break;
        }
        $datos = [
            'tipodoc' => $tipodoc,
            'nrodoc' => $nrodoc,
            'razon_social' => $_POST['razon_social'],
            'direccion' => $_POST['direccion'] ?? null,
            'telefono' => $_POST['telefono'] ?? null,
            'email' => $_POST['email'] ?? null
        ];
        $id = $objCliente->insertarCliente($datos);
        echo $id ? "ok" : "error";
        break;

    case 'ACTUALIZAR_CLIENTE':
        $id = $_POST['id'];
        $tipodoc = $_POST['tipodoc'];
        $nrodoc = $_POST['nrodoc'];
        if ($objCliente->existeCliente($tipodoc, $nrodoc, $id)) {
            echo "error: Ya existe otro cliente con el mismo tipo y número de documento.";
            break;
        }
        $datos = [
            'tipodoc' => $tipodoc,
            'nrodoc' => $nrodoc,
            'razon_social' => $_POST['razon_social'],
            'direccion' => $_POST['direccion'] ?? null,
            'telefono' => $_POST['telefono'] ?? null,
            'email' => $_POST['email'] ?? null
        ];
        $result = $objCliente->actualizarCliente($id, $datos);
        echo $result ? "ok" : "error";
        break;

    case 'ELIMINAR_CLIENTE':
        $id = $_POST['id'];
        $result = $objCliente->eliminarCliente($id);
        echo $result ? "ok" : "error";
        break;

    default:
        echo "Acción no válida en clientes";
}