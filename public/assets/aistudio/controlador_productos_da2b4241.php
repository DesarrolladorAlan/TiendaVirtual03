<?php
// Devuelve la cantidad por presentación según la unidad de medida,
// o false si el dato indicado no es válido.
function normalizarCantidadPresentacion($unidad, $cantidad)
{
    switch ($unidad) {
        case 'BX': // Caja: el usuario indica cuántas unidades trae
            $n = filter_var($cantidad, FILTER_VALIDATE_INT);
            return ($n !== false && $n >= 1) ? $n : false;
        case 'DZN': // Docena: siempre 12
            return 12;
        default: // NIU, KG, ZZ...: siempre 1
            return 1;
    }
}

// Acciones para productos
$objProducto = new clsProducto();
$objCompartido = new clsCompartido();

switch ($accion) {
    case 'BUSCAR_PRODUCTO':
        $productos = $objCompartido->listarProducto($_POST['filtro']);
        $productos = $productos->fetchAll(PDO::FETCH_NAMED);
        echo json_encode(["productos" => $productos]);
        break;

    case 'GUARDAR_PRODUCTO':
    $codigointerno = trim($_POST['codigointerno'] ?? '');
    if ($codigointerno === '') {
        echo "El código interno es obligatorio";
        break;
    }
    if ($objProducto->existeCodigoInterno($codigointerno)) {
        echo "El código interno ya está registrado";
        break;
    }

    $cantidad_presentacion = normalizarCantidadPresentacion($_POST['unidad'] ?? '', $_POST['cantidad_presentacion'] ?? 1);
    if ($cantidad_presentacion === false) {
        echo "Indique cuántas unidades trae la caja (número entero mayor a 0)";
        break;
    }
    $datos = [
        'codigointerno' => $codigointerno,           // ← NUEVO
        'nombre' => $_POST['nombre'],
        'descripcion' => $_POST['descripcion'] ?? null,
        'categoria' => $_POST['categoria'] ?? null,
        'precio' => $_POST['precio'],
        'precio_compra' => (isset($_POST['precio_compra']) && $_POST['precio_compra'] !== '') ? $_POST['precio_compra'] : null,
        'tipo_precio' => '01',
        'codigoafectacion' => $_POST['codigoafectacion'],
        'unidad' => $_POST['unidad'],
        'cantidad_presentacion' => $cantidad_presentacion,
        'requiere_serie' => isset($_POST['requiere_serie']) ? 1 : 0,
        'precio_incluye_igv' => isset($_POST['precio_incluye_igv']) ? 1 : 0,
        'stock_actual' => 0,
        'stock_minimo' => (isset($_POST['stock_minimo']) && $_POST['stock_minimo'] !== '') ? $_POST['stock_minimo'] : 0,
        'imagen' => ''
    ];
        if (isset($_FILES['imagen']) && $_FILES['imagen']['error'] == 0) {
            $nombre_imagen = time() . '_' . $_FILES['imagen']['name'];
            $ruta_destino = __DIR__ . '/../../uploads/' . $nombre_imagen;
            if (move_uploaded_file($_FILES['imagen']['tmp_name'], $ruta_destino)) {
                $datos['imagen'] = $nombre_imagen;
            }
        }
        $id = $objProducto->insertarProducto($datos);
        echo $id ? "ok" : "error";
        break;

    case 'ACTUALIZAR_PRODUCTO':
    $codigo = $_POST['codigo'];
    $producto_actual = $objProducto->obtenerProducto($codigo);
    if (!$producto_actual) {
        echo "error";
        break;
    }

    $codigointerno = trim($_POST['codigointerno'] ?? '');
    if ($codigointerno === '') {
        echo "El código interno es obligatorio";
        break;
    }
    if ($objProducto->existeCodigoInterno($codigointerno, $codigo)) {
        echo "El código interno ya está registrado en otro producto";
        break;
    }

    $cantidad_presentacion = normalizarCantidadPresentacion($_POST['unidad'] ?? '', $_POST['cantidad_presentacion'] ?? 1);
    if ($cantidad_presentacion === false) {
        echo "Indique cuántas unidades trae la caja (número entero mayor a 0)";
        break;
    }
    $datos = [
        'codigointerno' => $codigointerno,           // ← NUEVO
        'nombre' => $_POST['nombre'],
        'descripcion' => $_POST['descripcion'] ?? null,
        'categoria' => $_POST['categoria'] ?? null,
        'precio' => $_POST['precio'],
        'precio_compra' => (isset($_POST['precio_compra']) && $_POST['precio_compra'] !== '') ? $_POST['precio_compra'] : null,
        'tipo_precio' => $producto_actual['tipo_precio'] ?? '01',
        'codigoafectacion' => $_POST['codigoafectacion'],
        'unidad' => $_POST['unidad'],
        'cantidad_presentacion' => $cantidad_presentacion,
        'requiere_serie' => isset($_POST['requiere_serie']) ? 1 : 0,
        'precio_incluye_igv' => isset($_POST['precio_incluye_igv']) ? 1 : 0,
        'stock_actual' => $producto_actual['stock_actual'],
        'stock_minimo' => (isset($_POST['stock_minimo']) && $_POST['stock_minimo'] !== '') ? $_POST['stock_minimo'] : 0,
        'imagen' => $producto_actual['imagen']
    ];
        if (isset($_FILES['imagen']) && $_FILES['imagen']['error'] == 0) {
            $nombre_imagen = time() . '_' . $_FILES['imagen']['name'];
            $ruta_destino = __DIR__ . '/../../uploads/' . $nombre_imagen;
            if (move_uploaded_file($_FILES['imagen']['tmp_name'], $ruta_destino)) {
                if (!empty($producto_actual['imagen']) && file_exists(__DIR__ . '/../../uploads/' . $producto_actual['imagen'])) {
                    unlink(__DIR__ . '/../../uploads/' . $producto_actual['imagen']);
                }
                $datos['imagen'] = $nombre_imagen;
            }
        } elseif (isset($_POST['eliminar_imagen'])) {
            if (!empty($producto_actual['imagen']) && file_exists(__DIR__ . '/../../uploads/' . $producto_actual['imagen'])) {
                unlink(__DIR__ . '/../../uploads/' . $producto_actual['imagen']);
            }
            $datos['imagen'] = null;
        }
        $result = $objProducto->actualizarProducto($codigo, $datos);
        echo $result ? "ok" : "error";
        break;

    case 'ELIMINAR_PRODUCTO':
        $codigo = $_POST['codigo'];
        $producto = $objProducto->obtenerProducto($codigo);
        if ($producto && !empty($producto['imagen']) && file_exists(__DIR__ . '/../../uploads/' . $producto['imagen'])) {
            unlink(__DIR__ . '/../../uploads/' . $producto['imagen']);
        }
        $result = $objProducto->eliminarProducto($codigo);
        echo $result ? "ok" : "error";
        break;

    case 'CAMBIAR_ESTADO_PRODUCTO':
        $codigo = $_POST['codigo'];
        $estado = $_POST['estado'];
        $result = $objProducto->cambiarEstado($codigo, $estado);
        echo $result ? "ok" : "error";
        break;

    case 'BUSCAR_PRODUCTOS_ACTIVOS':
        file_put_contents(__DIR__ . '/debug.log', "BUSCAR_PRODUCTOS_ACTIVOS ejecutado con filtro: " . ($_POST['filtro'] ?? '') . "\n", FILE_APPEND);
        $filtro = $_POST['filtro'] ?? '';
        $productos = $objProducto->listarActivos($filtro);
        file_put_contents(__DIR__ . '/debug.log', "Productos encontrados: " . count($productos) . "\n", FILE_APPEND);
        echo json_encode($productos);
        break;

    case 'STOCK_GENERAL_PRODUCTOS':
        // Datos del reporte de stock: el stock está en unidades de 1; la pantalla lo expresa también en la unidad del producto
        header('Content-Type: application/json; charset=utf-8');
        try {
            $db = $objCompartido->getConexion();
            $soloPositivo = ($_POST['solo_stock_positivo'] ?? '0') === '1';
            $sql = "SELECT codigo, nombre, estado, unidad, cantidad_presentacion, stock_actual, precio
                    FROM producto"
                 . ($soloPositivo ? " WHERE stock_actual > 0" : "")
                 . " ORDER BY codigo";
            echo json_encode(['data' => $db->query($sql)->fetchAll(PDO::FETCH_ASSOC)]);
        } catch (Exception $e) {
            echo json_encode(['data' => [], 'error' => $e->getMessage()]);
        }
        break;

    case 'RECALCULAR_STOCK_PRODUCTOS':
        $db = $objCompartido->getConexion();
        $actualizados = 0;
        try {
            // 1. Actualizar stock para productos que requieren serie (basado en series disponibles)
            $sqlSeries = "UPDATE producto p
                          SET p.stock_actual = (
                              SELECT COUNT(*)
                              FROM compra_detalle_series cds
                              JOIN compra_detalle cd ON cds.compra_detalle_id = cd.id
                              WHERE cd.producto_id = p.codigo AND cds.idventa IS NULL
                          )
                          WHERE p.requiere_serie = 1 AND p.estado = 1";
            $stmtSeries = $db->prepare($sqlSeries);
            $stmtSeries->execute();
            $actualizados += $stmtSeries->rowCount();

            // 2. Actualizar stock para productos sin serie (cálculo tradicional: compras - ventas)
            // Nota: Las ventas consideran solo facturas/boletas ACEPTADAS por SUNAT y no eliminadas.
            // Si las proformas también descuentan stock en tu sistema, deberías incluir '10' en la lista de tipocomp.
            $sqlSinSerie = "UPDATE producto p
                            SET p.stock_actual = (
                                SELECT COALESCE(SUM(COALESCE(cd.cantidad_base, cd.cantidad * p.cantidad_presentacion)), 0)
                                FROM compra_detalle cd
                                INNER JOIN compra c ON cd.compra_id = c.id
                                WHERE cd.producto_id = p.codigo
                            ) - (
                                SELECT COALESCE(SUM(COALESCE(d.cantidad_base, d.cantidad)), 0)
                                FROM detalle d
                                INNER JOIN venta v ON d.idventa = v.id
                                WHERE d.idproducto = p.codigo
                                  AND v.eliminado = 0
                                  AND (
                                        (v.tipocomp IN ('01', '03') AND v.estado_sunat = 'aceptada')
                                     OR (v.tipocomp = '10' AND COALESCE(v.venta_convertida_id, 0) = 0)
                                  )
                            ) - (
                                SELECT COALESCE(SUM(gd.cantidad * (CASE gd.unidad WHEN 'NIU' THEN 1 WHEN 'DZN' THEN 12 ELSE p.cantidad_presentacion END)), 0)
                                FROM guia_remision_detalle gd
                                INNER JOIN guia_remision g ON g.id = gd.guia_id
                                WHERE gd.codigo_producto = p.codigo AND g.descuenta_stock = 1
                            )
                            WHERE p.requiere_serie = 0 AND p.estado = 1";
            $stmtSinSerie = $db->prepare($sqlSinSerie);
            $stmtSinSerie->execute();
            $actualizados += $stmtSinSerie->rowCount();

            // (Ya no se reactiva 'requiere_serie' automáticamente: lo define solo el formulario del producto.)

            // 4. Recalcular el stock POR LOCAL a partir de los documentos
            $db->beginTransaction();
            $db->exec("UPDATE stock_local sl INNER JOIN producto p ON p.codigo = sl.producto_id SET sl.stock = 0 WHERE p.estado = 1");
            $upsert = $db->prepare("INSERT INTO stock_local (producto_id, local_id, stock) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE stock = stock + ?");
            $aplicar = function ($sql) use ($db, $upsert) {
                foreach ($db->query($sql)->fetchAll(PDO::FETCH_NUM) as $r) {
                    $upsert->execute([$r[0], $r[1], $r[2], $r[2]]);
                }
            };
            // Productos SIN serie: compras (+)
            $aplicar("SELECT cd.producto_id, c.local_id, SUM(COALESCE(cd.cantidad_base, cd.cantidad * p.cantidad_presentacion))
                      FROM compra_detalle cd
                      INNER JOIN compra c ON c.id = cd.compra_id
                      INNER JOIN producto p ON p.codigo = cd.producto_id
                      WHERE p.requiere_serie = 0 AND p.estado = 1 AND c.local_id IS NOT NULL
                      GROUP BY cd.producto_id, c.local_id");
            // ventas aceptadas (-), mismo criterio del recálculo general
            $aplicar("SELECT d.idproducto, v.local_id, -SUM(COALESCE(d.cantidad_base, d.cantidad))
                      FROM detalle d
                      INNER JOIN venta v ON v.id = d.idventa
                      INNER JOIN producto p ON p.codigo = d.idproducto
                      WHERE p.requiere_serie = 0 AND p.estado = 1 AND v.local_id IS NOT NULL
                        AND v.eliminado = 0
                        AND ((v.tipocomp IN ('01', '03') AND v.estado_sunat = 'aceptada')
                             OR (v.tipocomp = '10' AND COALESCE(v.venta_convertida_id, 0) = 0))
                      GROUP BY d.idproducto, v.local_id");
            // traslados activos: salida (-) y entrada (+)
            $aplicar("SELECT td.producto_id, t.local_origen_id, -SUM(td.cantidad)
                      FROM traslado_detalle td
                      INNER JOIN traslado t ON t.id = td.traslado_id
                      INNER JOIN producto p ON p.codigo = td.producto_id
                      WHERE t.estado = 'ACTIVO' AND p.requiere_serie = 0 AND p.estado = 1
                      GROUP BY td.producto_id, t.local_origen_id");
            $aplicar("SELECT td.producto_id, t.local_destino_id, SUM(td.cantidad)
                      FROM traslado_detalle td
                      INNER JOIN traslado t ON t.id = td.traslado_id
                      INNER JOIN producto p ON p.codigo = td.producto_id
                      WHERE t.estado = 'ACTIVO' AND p.requiere_serie = 0 AND p.estado = 1
                      GROUP BY td.producto_id, t.local_destino_id");
            // guías de remisión que descuentan stock (-)
            $aplicar("SELECT p.codigo, g.local_id, -SUM(gd.cantidad * (CASE gd.unidad WHEN 'NIU' THEN 1 WHEN 'DZN' THEN 12 ELSE p.cantidad_presentacion END))
                      FROM guia_remision_detalle gd
                      INNER JOIN guia_remision g ON g.id = gd.guia_id
                      INNER JOIN producto p ON p.codigo = gd.codigo_producto
                      WHERE g.descuenta_stock = 1 AND g.local_id IS NOT NULL AND p.requiere_serie = 0 AND p.estado = 1
                      GROUP BY p.codigo, g.local_id");
            // Productos CON serie: series disponibles en cada local
            $aplicar("SELECT cd.producto_id, cds.local_id, COUNT(*)
                      FROM compra_detalle_series cds
                      INNER JOIN compra_detalle cd ON cd.id = cds.compra_detalle_id
                      INNER JOIN producto p ON p.codigo = cd.producto_id
                      WHERE p.requiere_serie = 1 AND p.estado = 1 AND cds.idventa IS NULL AND cds.local_id IS NOT NULL
                      GROUP BY cd.producto_id, cds.local_id");
            $db->commit();

            echo json_encode(['success' => true, 'actualizados' => $actualizados]);
        } catch (Exception $e) {
            if ($db->inTransaction()) { $db->rollBack(); }
            echo json_encode(['success' => false, 'error' => $e->getMessage()]);
        }
        break;

    default:
        echo "Acción no válida en productos";
}