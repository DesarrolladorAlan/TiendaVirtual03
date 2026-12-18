<?php
// controlador_proveedor.php
// Acciones para proveedores

$objProveedor = new clsProveedor();

switch ($accion) {
    case 'GUARDAR_PROVEEDOR':
        $datos = [
            'tipo_documento' => $_POST['tipo_documento'],
            'documento' => $_POST['documento'],
            'nombre' => $_POST['nombre'],
            'direccion' => $_POST['direccion'] ?? null,
            'telefono' => $_POST['telefono'] ?? null,
            'email' => $_POST['email'] ?? null
        ];
        $id = $objProveedor->insertarProveedor($datos);
        echo $id ? "ok" : "error";
        break;

    case 'ACTUALIZAR_PROVEEDOR':
        $id = $_POST['id'];
        $datos = [
            'tipo_documento' => $_POST['tipo_documento'],
            'documento' => $_POST['documento'],
            'nombre' => $_POST['nombre'],
            'direccion' => $_POST['direccion'] ?? null,
            'telefono' => $_POST['telefono'] ?? null,
            'email' => $_POST['email'] ?? null
        ];
        $result = $objProveedor->actualizarProveedor($id, $datos);
        echo $result ? "ok" : "error";
        break;

    case 'ELIMINAR_PROVEEDOR':
        $id = $_POST['id'];
        $result = $objProveedor->eliminarProveedor($id);
        echo $result ? "ok" : "error";
        break;

    case 'BUSCAR_PROVEEDOR':
        $filtro = $_POST['filtro'];
        $proveedores = $objProveedor->buscarProveedor($filtro);
        echo json_encode($proveedores);
        break;

    default:
        echo "Acción no válida en proveedores";
}