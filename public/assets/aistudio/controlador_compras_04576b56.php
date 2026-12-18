<?php
// controlador_compras.php - Acciones para compras y proveedores
require_once __DIR__ . '/../ado/clsLocal.php';
$objCompartido = new clsCompartido();
$objCompra = new clsCompra();
$objProveedor = new clsProveedor();
$objProducto = new clsProducto();

$accion = $_POST['accion'] ?? $_GET['accion'] ?? '';

// El local donde aumenta el stock lo elige el usuario en el formulario de compra
$localCompra = null;
$localElegido = null;
if (in_array($accion, ['GUARDAR_COMPRA', 'ACTUALIZAR_COMPRA'])) {
    $localCompra = (int)($_POST['local_id'] ?? 0);
    $localElegido = $localCompra > 0 ? (new clsLocal())->obtener($localCompra) : null;
    if (!$localElegido) {
        echo "error: Seleccione el local donde debe aumentar el stock.";
        return;
    }
    if ($accion === 'GUARDAR_COMPRA' && (int)$localElegido['estado'] !== 1) {
        echo "error: El local seleccionado está suspendido.";
        return;
    }
}

switch ($accion) {
    case 'BUSCAR_PROVEEDOR':
        $filtro = $_POST['filtro'];
        $proveedores = $objProveedor->buscarProveedor($filtro);
        echo json_encode($proveedores);
        break;

        case 'BUSCAR_PRODUCTO_COMPRA':
        try {
            $filtro = $_POST['filtro'] ?? '';
            $db = $objCompartido->getConexion();

            // Verificamos si la conexión existe
            if (!$db) {
                throw new Exception("No se pudo conectar a la base de datos.");
            }

            $sql = "SELECT p.* 
                    FROM producto p 
                    WHERE p.estado = 1 
                    AND (
                        p.nombre LIKE :filtro1 
                        OR p.codigo LIKE :filtro2 
                        OR p.codigointerno LIKE :filtro3
                    ) 
                    ORDER BY p.nombre ASC";

            $stmt = $db->prepare($sql);
            if (!$stmt) {
                throw new Exception("Error al preparar la consulta SQL.");
            }

            $like = "%$filtro%";
            $stmt->bindParam(':filtro1', $like);
            $stmt->bindParam(':filtro2', $like);
            $stmt->bindParam(':filtro3', $like);
            $stmt->execute();
            $productos = $stmt->fetchAll(PDO::FETCH_ASSOC);

            // Agregamos un array 'series' vacío para el frontend
            foreach ($productos as &$p) {
                $p['series'] = [];
            }

            echo json_encode($productos);
        } catch (Exception $e) {
            // 🔥 Si algo falla, devolvemos un JSON con el error real
            echo json_encode(['error' => $e->getMessage()]);
        }
        break;

    case 'BUSCAR_PRODUCTOS_ACTIVOS':
        $filtro = $_POST['filtro'] ?? '';
        $productos = $objProducto->listarActivos($filtro);
        echo json_encode($productos);
        break;

    case 'GUARDAR_COMPRA':
        if (!isset($_POST['producto_id']) || empty($_POST['producto_id'])) {
            echo "error: No se recibieron productos";
            break;
        }
        $db = $objCompartido->getConexion();
        $db->beginTransaction();
        try {
            $tipo_documento = $_POST['tipo_documento'];
            $serie = $_POST['serie'];
            $numero = $_POST['numero'];
            $fecha_emision = $_POST['fecha_emision'];
            $proveedor_id = $_POST['proveedor_id'] ?: null;
            $proveedor_nombre = $_POST['proveedor_nombre'];
            $proveedor_doc = $_POST['proveedor_doc'];
            $moneda = $_POST['moneda'];
            $observaciones = $_POST['observaciones'];

            $total_gravadas = 0;
            $total_exoneradas = 0;
            $total_inafectas = 0;
            $igv_total = 0;
            $total = 0;

            $producto_ids = $_POST['producto_id'];
            $cantidades = $_POST['cantidad'];
            $precios = $_POST['precio'];
            $incluye_igv = isset($_POST['incluye_igv']) ? $_POST['incluye_igv'] : [];
            $series_por_fila = isset($_POST['series']) ? $_POST['series'] : [];

            $detalle = [];

            foreach ($producto_ids as $i => $prod_id) {
                $cant = floatval($cantidades[$i]);
                $precio = floatval($precios[$i]);
                $incluye = isset($incluye_igv[$i]) ? true : false;

                $producto = $objCompartido->obtenerProducto($prod_id)->fetch(PDO::FETCH_NAMED);
                $afectacion = $producto['codigoafectacion'];

                // Unidad en que se compra (por defecto la propia del producto) y su equivalencia en unidades de 1
                $unidades_post = is_array($_POST['unidad'] ?? null) ? $_POST['unidad'] : [];
                $unidad_sel = !empty($unidades_post[$i]) ? $unidades_post[$i] : $producto['unidad'];
                $factor_unidad = $objProducto->factorUnidad($producto, $unidad_sel);
                if ($factor_unidad === null) {
                    throw new Exception("«{$producto['nombre']}» no se puede comprar en la unidad $unidad_sel.");
                }
                $cantidad_base = round($cant * $factor_unidad, 2);

                if ($incluye && $afectacion == '10') {
                    $neto_unitario = $precio / 1.18;
                    $igv_unitario = $neto_unitario * 0.18;
                } else {
                    $neto_unitario = $precio;
                    $igv_unitario = ($afectacion == '10') ? $neto_unitario * 0.18 : 0;
                }

                $total_linea = ($neto_unitario + $igv_unitario) * $cant;

                if ($afectacion == '10') {
                    $total_gravadas += $neto_unitario * $cant;
                } elseif ($afectacion == '20') {
                    $total_exoneradas += $neto_unitario * $cant;
                } elseif ($afectacion == '30') {
                    $total_inafectas += $neto_unitario * $cant;
                }
                $igv_total += $igv_unitario * $cant;
                $total += $total_linea;

                $detalle[] = [
                    'producto_id' => $prod_id,
                    'cantidad' => $cant,
                    'precio_unitario' => $neto_unitario,
                    'precio_con_igv' => $precio,
                    'igv' => $igv_unitario * $cant,
                    'total' => $total_linea,
                    'requiere_serie' => $producto['requiere_serie'] ? 1 : 0,
                    'unidad' => $unidad_sel,
                    'factor_unidad' => $factor_unidad,
                    'cantidad_base' => $cantidad_base,
                    'series' => isset($series_por_fila[$i]) ? json_decode($series_por_fila[$i], true) : []
                ];
            }

            $cabecera = [
                'tipo_documento' => $tipo_documento,
                'serie' => $serie,
                'numero' => $numero,
                'fecha_emision' => $fecha_emision,
                'proveedor_id' => $proveedor_id,
                'proveedor_nombre' => $proveedor_nombre,
                'proveedor_doc' => $proveedor_doc,
                'moneda' => $moneda,
                'total_gravadas' => $total_gravadas,
                'total_exoneradas' => $total_exoneradas,
                'total_inafectas' => $total_inafectas,
                'igv' => $igv_total,
                'total' => $total,
                'observaciones' => $observaciones,
                'local_id' => $localCompra
            ];

            $id_actual = isset($_POST['id']) ? intval($_POST['id']) : 0;
            foreach ($detalle as $item) {
                if ($item['requiere_serie'] && !empty($item['series'])) {
                    foreach ($item['series'] as $numSerie) {
                        $sqlCheck = "SELECT cd.compra_id 
                                     FROM compra_detalle_series cs
                                     INNER JOIN compra_detalle cd ON cs.compra_detalle_id = cd.id
                                     WHERE cd.producto_id = ? AND cs.numero_serie = ?";
                        $params = [$item['producto_id'], $numSerie];
                        if ($id_actual > 0) {
                            $sqlCheck .= " AND cd.compra_id != ?";
                            $params[] = $id_actual;
                        }
                        $stmtCheck = $db->prepare($sqlCheck);
                        $stmtCheck->execute($params);
                        if ($stmtCheck->fetch()) {
                            $db->rollBack();
                            echo "error: La serie '$numSerie' ya está registrada para este producto en otra compra.";
                            return;
                        }
                    }
                }
            }

            $compra_id = $objCompra->insertarCompra($cabecera);
            $detalle_ids = $objCompra->insertarDetalle($compra_id, $detalle);

            foreach ($detalle as $i => $item) {
                if ($item['requiere_serie'] && !empty($item['series'])) {
                    $objCompra->insertarSeries($detalle_ids[$i], $item['series'], $localCompra);
                }
                $objProducto->incrementarStock($item['producto_id'], $item['cantidad_base'], $localCompra);
            }

            $db->commit();
            echo "ok";
        } catch (Exception $e) {
            $db->rollBack();
            echo "error: " . $e->getMessage();
        }
        break;

    case 'ACTUALIZAR_COMPRA':
        $id = $_POST['id'];
        $db = $objCompartido->getConexion();
        $db->beginTransaction();
        try {
            // El stock de la compra anterior se descuenta de su local original;
            // el de la compra corregida se ingresa al local elegido (que puede ser otro)
            $compraAnterior = $objCompra->obtenerCompra($id);
            $localAnterior = !empty($compraAnterior['local_id']) ? (int)$compraAnterior['local_id'] : $localCompra;
            if ((int)$localElegido['estado'] !== 1 && $localCompra !== $localAnterior) {
                throw new Exception('El local seleccionado está suspendido.');
            }
            $detalle_anterior = $objCompra->obtenerDetalle($id);
            foreach ($detalle_anterior as $item) {
                $objProducto->decrementarStock($item['producto_id'], $item['cantidad_base'] ?? ($item['cantidad'] * $objProducto->factorPropio($item['producto_id'])), $localAnterior);
            }
            $objCompra->eliminarCompra($id);

            $tipo_documento = $_POST['tipo_documento'];
            $serie = $_POST['serie'];
            $numero = $_POST['numero'];
            $fecha_emision = $_POST['fecha_emision'];
            $proveedor_id = $_POST['proveedor_id'] ?: null;
            $proveedor_nombre = $_POST['proveedor_nombre'];
            $proveedor_doc = $_POST['proveedor_doc'];
            $moneda = $_POST['moneda'];
            $observaciones = $_POST['observaciones'];

            $total_gravadas = 0;
            $total_exoneradas = 0;
            $total_inafectas = 0;
            $igv_total = 0;
            $total = 0;

            $producto_ids = $_POST['producto_id'];
            $cantidades = $_POST['cantidad'];
            $precios = $_POST['precio'];
            $incluye_igv = isset($_POST['incluye_igv']) ? $_POST['incluye_igv'] : [];
            $series_por_fila = isset($_POST['series']) ? $_POST['series'] : [];

            $detalle = [];

            foreach ($producto_ids as $i => $prod_id) {
                $cant = floatval($cantidades[$i]);
                $precio = floatval($precios[$i]);
                $incluye = isset($incluye_igv[$i]) ? true : false;

                $producto = $objCompartido->obtenerProducto($prod_id)->fetch(PDO::FETCH_NAMED);
                $afectacion = $producto['codigoafectacion'];

                // Unidad en que se compra (por defecto la propia del producto) y su equivalencia en unidades de 1
                $unidades_post = is_array($_POST['unidad'] ?? null) ? $_POST['unidad'] : [];
                $unidad_sel = !empty($unidades_post[$i]) ? $unidades_post[$i] : $producto['unidad'];
                $factor_unidad = $objProducto->factorUnidad($producto, $unidad_sel);
                if ($factor_unidad === null) {
                    throw new Exception("«{$producto['nombre']}» no se puede comprar en la unidad $unidad_sel.");
                }
                $cantidad_base = round($cant * $factor_unidad, 2);

                if ($incluye && $afectacion == '10') {
                    $neto_unitario = $precio / 1.18;
                    $igv_unitario = $neto_unitario * 0.18;
                } else {
                    $neto_unitario = $precio;
                    $igv_unitario = ($afectacion == '10') ? $neto_unitario * 0.18 : 0;
                }

                $total_linea = ($neto_unitario + $igv_unitario) * $cant;

                if ($afectacion == '10') {
                    $total_gravadas += $neto_unitario * $cant;
                } elseif ($afectacion == '20') {
                    $total_exoneradas += $neto_unitario * $cant;
                } elseif ($afectacion == '30') {
                    $total_inafectas += $neto_unitario * $cant;
                }
                $igv_total += $igv_unitario * $cant;
                $total += $total_linea;

                $detalle[] = [
                    'producto_id' => $prod_id,
                    'cantidad' => $cant,
                    'precio_unitario' => $neto_unitario,
                    'precio_con_igv' => $precio,
                    'igv' => $igv_unitario * $cant,
                    'total' => $total_linea,
                    'requiere_serie' => $producto['requiere_serie'] ? 1 : 0,
                    'unidad' => $unidad_sel,
                    'factor_unidad' => $factor_unidad,
                    'cantidad_base' => $cantidad_base,
                    'series' => isset($series_por_fila[$i]) ? json_decode($series_por_fila[$i], true) : []
                ];
            }

            $cabecera = [
                'tipo_documento' => $tipo_documento,
                'serie' => $serie,
                'numero' => $numero,
                'fecha_emision' => $fecha_emision,
                'proveedor_id' => $proveedor_id,
                'proveedor_nombre' => $proveedor_nombre,
                'proveedor_doc' => $proveedor_doc,
                'moneda' => $moneda,
                'total_gravadas' => $total_gravadas,
                'total_exoneradas' => $total_exoneradas,
                'total_inafectas' => $total_inafectas,
                'igv' => $igv_total,
                'total' => $total,
                'observaciones' => $observaciones,
                'local_id' => $localCompra
            ];

            foreach ($detalle as $item) {
                if ($item['requiere_serie'] && !empty($item['series'])) {
                    foreach ($item['series'] as $numSerie) {
                        $sqlCheck = "SELECT cd.compra_id 
                                     FROM compra_detalle_series cs
                                     INNER JOIN compra_detalle cd ON cs.compra_detalle_id = cd.id
                                     WHERE cd.producto_id = ? AND cs.numero_serie = ?";
                        $params = [$item['producto_id'], $numSerie];
                        $stmtCheck = $db->prepare($sqlCheck);
                        $stmtCheck->execute($params);
                        if ($stmtCheck->fetch()) {
                            $db->rollBack();
                            echo "error: La serie '$numSerie' ya está registrada para este producto en otra compra.";
                            return;
                        }
                    }
                }
            }

            $compra_id = $objCompra->insertarCompra($cabecera);
            $detalle_ids = $objCompra->insertarDetalle($compra_id, $detalle);

            foreach ($detalle as $i => $item) {
                if ($item['requiere_serie'] && !empty($item['series'])) {
                    $objCompra->insertarSeries($detalle_ids[$i], $item['series'], $localCompra);
                }
                $objProducto->incrementarStock($item['producto_id'], $item['cantidad_base'], $localCompra);
            }

            $db->commit();
            echo "ok";
        } catch (Exception $e) {
            $db->rollBack();
            echo "error: " . $e->getMessage();
        }
        break;

    case 'ELIMINAR_COMPRA':
        $id = $_POST['id'];
        $db = $objCompartido->getConexion();
        $db->beginTransaction();
        try {
            $compraEliminar = $objCompra->obtenerCompra($id);
            $localEliminar = !empty($compraEliminar['local_id']) ? (int)$compraEliminar['local_id'] : null;
            $detalle = $objCompra->obtenerDetalle($id);
            foreach ($detalle as $item) {
                $objProducto->decrementarStock($item['producto_id'], $item['cantidad_base'] ?? ($item['cantidad'] * $objProducto->factorPropio($item['producto_id'])), $localEliminar);
            }
            $objCompra->eliminarCompra($id);
            $db->commit();
            echo "ok";
        } catch (Exception $e) {
            $db->rollBack();
            echo "error: " . $e->getMessage();
        }
        break;

    case 'BUSCAR_PROVEEDOR_LISTA':
        $filtro = $_POST['filtro'];
        $proveedores = $objProveedor->buscarProveedor($filtro);
        echo json_encode($proveedores);
        break;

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

    case 'OBTENER_CORRELATIVO_COMPRA':
        $tipo_documento = $_POST['tipo_documento'];
        $serie = $_POST['serie'] ?? '0001';
        $sql = "SELECT MAX(CAST(numero AS UNSIGNED)) as ultimo FROM compra WHERE tipo_documento = ? AND serie = ?";
        $stmt = $objCompartido->getConexion()->prepare($sql);
        $stmt->execute([$tipo_documento, $serie]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        $siguiente = ($row['ultimo'] ?? 0) + 1;
        echo str_pad($siguiente, 8, '0', STR_PAD_LEFT);
        break;

    case 'VERIFICAR_COMPRA_DUPLICADA':
        $tipo_documento = $_POST['tipo_documento'];
        $serie = $_POST['serie'];
        $numero = $_POST['numero'];
        $proveedor_doc = $_POST['proveedor_doc'];
        $id_excluir = isset($_POST['id']) ? intval($_POST['id']) : 0;

        $sql = "SELECT id FROM compra WHERE tipo_documento = ? AND serie = ? AND numero = ? AND proveedor_doc = ?";
        $params = [$tipo_documento, $serie, $numero, $proveedor_doc];
        if ($id_excluir > 0) {
            $sql .= " AND id != ?";
            $params[] = $id_excluir;
        }
        $stmt = $objCompartido->getConexion()->prepare($sql);
        $stmt->execute($params);
        $existe = $stmt->fetch() ? true : false;
        echo json_encode(['existe' => $existe]);
        break;

    case 'LISTAR_COMPRAS_FILTRADO':
        $fecha_desde = $_POST['fecha_desde'] ?? date('Y-m-01');
        $fecha_hasta = $_POST['fecha_hasta'] ?? date('Y-m-d');

        $db = $objCompartido->getConexion();
        $sql = "SELECT c.id, c.tipo_documento, c.serie, c.numero, c.fecha_emision, c.proveedor_nombre, c.total, l.nombre AS local_nombre
                FROM compra c
                LEFT JOIN locales l ON l.id = c.local_id
                WHERE c.fecha_emision BETWEEN :desde AND :hasta
                ORDER BY c.fecha_emision DESC, c.id DESC";
        $stmt = $db->prepare($sql);
        $stmt->execute([':desde' => $fecha_desde, ':hasta' => $fecha_hasta]);
        $compras = $stmt->fetchAll(PDO::FETCH_ASSOC);

        $temp = [];
        foreach ($compras as $c) {
            $id = $c['id'];
            if (!isset($temp[$id])) {
                $temp[$id] = [
                    'id' => $id,
                    'tipo_documento' => $c['tipo_documento'],
                    'serie_numero' => $c['serie'] . '-' . $c['numero'],
                    'fecha_emision' => $c['fecha_emision'],
                    'proveedor_nombre' => trim($c['proveedor_nombre']),
                    'local_nombre' => $c['local_nombre'] ?? '—',
                    'total' => (float)$c['total'],
                    'acciones_html' => '<button class="btn btn-info btn-sm" onclick="cargarFormCompra(' . $id . ')"><i class="fas fa-edit"></i></button>
                                        <button class="btn btn-danger btn-sm" onclick="eliminarCompra(' . $id . ')"><i class="fas fa-trash"></i></button>'
                ];
            }
        }
        $data = array_values($temp);
        echo json_encode(['data' => $data]);
        break;

    default:
        echo "Acción no válida en compras/proveedores";
}