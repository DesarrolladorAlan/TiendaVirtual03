<?php
// controlador_creditos.php
// Acciones para el módulo de créditos

require_once __DIR__ . '/../ado/clsCompartido.php';
require_once __DIR__ . '/../ado/clsVenta.php';
require_once __DIR__ . '/../ado/clsCliente.php';
require_once __DIR__ . '/../ado/clsCredito.php';

$objComp = new clsCompartido();
$db = $objComp->getConexion();
$accion = $_POST['accion'];

switch ($accion) {
    
case 'BUSCAR_VENTA_CREDITO':
    try {
        if (isset($_POST['serie']) && isset($_POST['numero'])) {
            $serie = trim($_POST['serie']);
            $numero = trim($_POST['numero']);
            // No usamos $tipo, se omite
            $numeroInt = intval($numero);

            $sql = "SELECT v.id, v.serie, v.correlativo, v.fecha_emision, v.total, v.codmoneda AS moneda,
                           v.codcliente, 
                           c.razon_social AS cliente_nombre, 
                           c.nrodoc AS cliente_doc,
                           c.direccion, c.telefono
                    FROM venta v
                    LEFT JOIN cliente c ON v.codcliente = c.id
                    WHERE v.serie = :serie AND v.correlativo = :numero
                    AND NOT EXISTS (SELECT 1 FROM credito cr WHERE cr.id_venta = v.id AND cr.estado != 'anulado')";

            $stmt = $db->prepare($sql);
            $stmt->bindParam(':serie', $serie);
            $stmt->bindParam(':numero', $numeroInt, PDO::PARAM_INT);
            $stmt->execute();
            $venta = $stmt->fetch(PDO::FETCH_ASSOC);

            if (!$venta) {
                echo json_encode(['error' => 'No se encontró la venta o ya tiene un crédito asociado']);
                break;
            }

            // Obtener detalle de la venta (productos)
            $sql_detalle = "SELECT d.idproducto AS codigo, p.nombre, d.cantidad, d.precio_unitario, d.importe_total
                            FROM detalle d
                            LEFT JOIN producto p ON d.idproducto = p.codigo
                            WHERE d.idventa = :id_venta";
            $stmt_det = $db->prepare($sql_detalle);
            $stmt_det->execute([':id_venta' => $venta['id']]);
            $detalle = $stmt_det->fetchAll(PDO::FETCH_ASSOC);

            // Obtener series para cada producto (si las hay)
            foreach ($detalle as &$item) {
                $sql_serie = "SELECT s.numero_serie
                              FROM venta_detalle_series s
                              INNER JOIN detalle d ON s.venta_detalle_id = d.id
                              WHERE d.idventa = :id_venta AND d.idproducto = :codigo";
                $stmt_ser = $db->prepare($sql_serie);
                $stmt_ser->execute([':id_venta' => $venta['id'], ':codigo' => $item['codigo']]);
                $series = $stmt_ser->fetchAll(PDO::FETCH_COLUMN);
                $item['serie'] = implode(', ', $series);
            }

            $venta['detalle'] = $detalle;
            $venta['id_venta'] = $venta['id'];
            echo json_encode(['data' => $venta]);
        } else {
            // Búsqueda por texto (filtro) – mantiene compatibilidad
            $filtro = $_POST['filtro'] ?? '';
            $sql = "SELECT v.id, v.serie, v.correlativo, v.total, v.codmoneda AS moneda,
                           c.razon_social AS cliente_nombre, 
                           c.nrodoc AS cliente_doc
                    FROM venta v
                    LEFT JOIN cliente c ON v.codcliente = c.id
                    LEFT JOIN credito cr ON cr.id_venta = v.id AND cr.estado != 'anulado'
                    WHERE (v.serie LIKE :filtro OR v.correlativo LIKE :filtro OR c.razon_social LIKE :filtro OR c.nrodoc LIKE :filtro)
                      AND cr.id IS NULL
                    LIMIT 1";
            $stmt = $db->prepare($sql);
            $filtro_param = "%$filtro%";
            $stmt->bindParam(':filtro', $filtro_param);
            $stmt->execute();
            $venta = $stmt->fetch(PDO::FETCH_ASSOC);
            if ($venta) {
                echo json_encode(['data' => [
                    'id_venta' => $venta['id'],
                    'serie' => $venta['serie'],
                    'correlativo' => $venta['correlativo'],
                    'total' => $venta['total'],
                    'moneda' => $venta['moneda'],
                    'cliente_nombre' => $venta['cliente_nombre'],
                    'cliente_doc' => $venta['cliente_doc']
                ]]);
            } else {
                echo json_encode(['error' => 'No se encontró venta sin crédito asociado']);
            }
        }
    } catch (Exception $e) {
        echo json_encode(['error' => 'Error interno: ' . $e->getMessage()]);
    }
    break;

    case 'GENERAR_CREDITO':
    $id_venta = $_POST['id_venta'] ?? 0;
    $cuota_inicial = floatval($_POST['cuota_inicial'] ?? 0);
    $num_cuotas = intval($_POST['num_cuotas'] ?? 0);
    $frecuencia = $_POST['frecuencia'] ?? '';
    $cuotas_json = $_POST['cuotas'] ?? '[]';
    $cuotas = json_decode($cuotas_json, true);

    error_log("=== GENERAR_CREDITO ===");
    error_log("ID Venta: $id_venta, Cuota inicial: $cuota_inicial, Num cuotas: $num_cuotas, Frecuencia: $frecuencia");

    if (!$id_venta || $num_cuotas <= 0 || !in_array($frecuencia, ['semanal', 'quincenal', 'mensual'])) {
        echo json_encode(['error' => 'Datos incompletos o inválidos']);
        break;
    }

    try {
        $db->beginTransaction();

        // Obtener datos de la venta
        $sql = "SELECT v.total, v.codmoneda FROM venta v WHERE v.id = ?";
        $stmt = $db->prepare($sql);
        $stmt->execute([$id_venta]);
        $venta = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$venta) {
            throw new Exception('Venta no encontrada');
        }

        $monto_total = floatval($venta['total']);
        error_log("Monto total: $monto_total");

        // Verificar que la venta no tenga ya un crédito activo
        $sql = "SELECT id FROM credito WHERE id_venta = ? AND estado != 'anulado'";
        $stmt = $db->prepare($sql);
        $stmt->execute([$id_venta]);
        if ($stmt->fetch()) {
            throw new Exception('Esta venta ya tiene un crédito registrado');
        }

        // Calcular la suma de todas las cuotas
        $suma_cuotas = 0;
        foreach ($cuotas as $cuota) {
            if (!isset($cuota['monto'])) {
                throw new Exception('Datos de cuota incompletos: falta monto');
            }
            $suma_cuotas += floatval($cuota['monto']);
        }
        $saldo_pendiente = $suma_cuotas;
        error_log("Suma cuotas: $suma_cuotas, Saldo pendiente: $saldo_pendiente");

        // Insertar crédito
        $sql = "INSERT INTO credito (id_venta, fecha_credito, monto_total, cuota_inicial, saldo_pendiente, moneda, frecuencia, num_cuotas, estado)
                VALUES (:id_venta, CURDATE(), :monto_total, :cuota_inicial, :saldo_pendiente, :moneda, :frecuencia, :num_cuotas, 'activo')";
        $stmt = $db->prepare($sql);
        $stmt->execute([
            ':id_venta' => $id_venta,
            ':monto_total' => $monto_total,
            ':cuota_inicial' => $cuota_inicial,
            ':saldo_pendiente' => $saldo_pendiente,
            ':moneda' => $venta['codmoneda'],
            ':frecuencia' => $frecuencia,
            ':num_cuotas' => $num_cuotas
        ]);
        $id_credito = $db->lastInsertId();
        error_log("Crédito insertado con ID: $id_credito");

        // Insertar cuotas
        $stmt_cuota = $db->prepare("INSERT INTO cuota_credito (id_credito, numero, fecha_vencimiento, monto, saldo_restante, estado) VALUES (?, ?, ?, ?, 0, 'pendiente')");
        foreach ($cuotas as $cuota) {
            $stmt_cuota->execute([
                $id_credito,
                $cuota['numero'],
                $cuota['fecha_vencimiento'],
                $cuota['monto']
            ]);
            error_log("Cuota {$cuota['numero']} insertada con monto {$cuota['monto']}");
        }

        // ========== INSERTAR PAGO DE CUOTA INICIAL EN TABLA UNIFICADA `pagos` ==========
        $id_pago_cuota_inicial = null;
        if ($cuota_inicial > 0) {
            error_log("Insertando cuota inicial en pagos: $cuota_inicial");
            // Obtener datos de la venta y cliente
            $sqlV = "SELECT v.serie, v.correlativo, c.razon_social, c.nrodoc, v.codmoneda 
                     FROM venta v 
                     JOIN cliente c ON v.codcliente = c.id 
                     WHERE v.id = ?";
            $stmtV = $db->prepare($sqlV);
            $stmtV->execute([$id_venta]);
            $ventaData = $stmtV->fetch(PDO::FETCH_ASSOC);

            if ($ventaData) {
                $comprobante = $ventaData['serie'] . '-' . $ventaData['correlativo'];
                $sqlPago = "INSERT INTO pagos 
                            (id_venta, id_credito, fecha_pago, monto, tipo_pago, comprobante, 
                             cliente_nombre, cliente_doc, moneda, observacion, estado)
                            VALUES (?, ?, CURDATE(), ?, 'cuota_inicial', ?, ?, ?, ?, 'Pago cuota inicial', 'activo')";
                $stmtPago = $db->prepare($sqlPago);
                $stmtPago->execute([
                    $id_venta,
                    $id_credito,
                    $cuota_inicial,
                    $comprobante,
                    $ventaData['razon_social'],
                    $ventaData['nrodoc'],
                    $ventaData['codmoneda']
                ]);
                $id_pago_cuota_inicial = $db->lastInsertId();
                error_log("Pago cuota inicial insertado en pagos con ID: $id_pago_cuota_inicial");
            } else {
                error_log("No se pudieron obtener datos de la venta para el pago inicial");
            }
        } else {
            error_log("Cuota inicial es cero, no se inserta pago");
        }

        $db->commit();
        echo json_encode([
            'success' => true,
            'id_credito' => $id_credito,
            'id_pago_cuota_inicial' => $id_pago_cuota_inicial
        ]);
    } catch (Exception $e) {
        $db->rollBack();
        error_log("Error en GENERAR_CREDITO: " . $e->getMessage());
        echo json_encode(['error' => 'Error interno: ' . $e->getMessage()]);
    }
    break;

    case 'LISTAR_CREDITOS':
    try {
        $filtros = [];
        $sql = "SELECT 
                    c.id, 
                    c.fecha_credito, 
                    c.monto_total, 
                    c.cuota_inicial, 
                    c.saldo_pendiente, 
                    c.num_cuotas,
                    c.estado,
                    cl.razon_social AS cliente_nombre, 
                    cl.nrodoc AS cliente_doc,
                    (SELECT COUNT(*) FROM cuota_credito WHERE id_credito = c.id AND estado = 'pagada') AS cuotas_pagadas
                FROM credito c
                LEFT JOIN venta v ON c.id_venta = v.id
                LEFT JOIN cliente cl ON v.codcliente = cl.id
                WHERE 1=1";

        if (isset($_POST['solo_activos']) && $_POST['solo_activos']) {
            $sql .= " AND c.estado = 'activo'";
        }
        if (isset($_POST['estado']) && !empty($_POST['estado'])) {
            $sql .= " AND c.estado = :estado";
            $filtros[':estado'] = $_POST['estado'];
        }
        if (isset($_POST['documento_cliente']) && !empty($_POST['documento_cliente'])) {
            $sql .= " AND cl.nrodoc LIKE :doc";
            $filtros[':doc'] = '%' . $_POST['documento_cliente'] . '%';
        }
        if (isset($_POST['fecha_desde']) && isset($_POST['fecha_hasta']) && !empty($_POST['fecha_desde']) && !empty($_POST['fecha_hasta'])) {
            $sql .= " AND c.fecha_credito BETWEEN :desde AND :hasta";
            $filtros[':desde'] = $_POST['fecha_desde'];
            $filtros[':hasta'] = $_POST['fecha_hasta'];
        }
        $sql .= " ORDER BY c.fecha_credito DESC";

        $stmt = $db->prepare($sql);
        foreach ($filtros as $key => $val) {
            $stmt->bindValue($key, $val);
        }
        $stmt->execute();
        $resultados = $stmt->fetchAll(PDO::FETCH_ASSOC);
        echo json_encode(['data' => $resultados]);
    } catch (Exception $e) {
        echo json_encode(['error' => $e->getMessage(), 'data' => []]);
    }
    break;

    case 'OBTENER_DETALLE_CREDITO':
    $id_credito = $_POST['id_credito'] ?? 0;
    if (!$id_credito) {
        echo json_encode(['error' => 'ID de crédito no proporcionado']);
        break;
    }

    try {
        // Obtener datos del crédito y cliente
        $sql = "SELECT c.*, cl.razon_social AS cliente_nombre, cl.nrodoc AS cliente_doc
                FROM credito c
                LEFT JOIN venta v ON c.id_venta = v.id
                LEFT JOIN cliente cl ON v.codcliente = cl.id
                WHERE c.id = :id";
        $stmt = $db->prepare($sql);
        $stmt->execute([':id' => $id_credito]);
        $credito = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$credito) {
            echo json_encode(['error' => 'Crédito no encontrado']);
            break;
        }

        // Obtener cuotas pendientes
        $sql = "SELECT id, numero, fecha_vencimiento, monto, estado 
                FROM cuota_credito 
                WHERE id_credito = :id AND estado IN ('pendiente','amortizada') 
                ORDER BY numero";
        $stmt = $db->prepare($sql);
        $stmt->execute([':id' => $id_credito]);
        $cuotas = $stmt->fetchAll(PDO::FETCH_ASSOC);

        // Contar cuotas pagadas
        $sql = "SELECT COUNT(*) as pagadas FROM cuota_credito WHERE id_credito = :id AND estado = 'pagada'";
        $stmt = $db->prepare($sql);
        $stmt->execute([':id' => $id_credito]);
        $pagadas = $stmt->fetch(PDO::FETCH_ASSOC)['pagadas'];

        $credito['cuotas_pagadas'] = $pagadas;
        $credito['cuotas_pendientes'] = $cuotas;
        echo json_encode(['data' => $credito]);
    } catch (Exception $e) {
        echo json_encode(['error' => $e->getMessage()]);
    }
    break;

    case 'REGISTRAR_PAGO_CREDITO':
    $id_credito = $_POST['id_credito'] ?? 0;
    $tipo = $_POST['tipo'] ?? '';          // 'cuota' o 'amortizacion'
    $monto = floatval($_POST['monto'] ?? 0);
    $id_cuota = isset($_POST['id_cuota']) ? intval($_POST['id_cuota']) : null;
    $comprobante = $_POST['comprobante'] ?? null;
    $observacion = $_POST['observacion'] ?? null;

    if (!$id_credito || !in_array($tipo, ['cuota', 'amortizacion']) || $monto <= 0) {
        echo json_encode(['error' => 'Datos inválidos']);
        break;
    }

    try {
        $db->beginTransaction();

        // Obtener crédito y datos de la venta asociada (corregido: v.id AS id_venta)
        $sql = "SELECT c.*, v.id AS id_venta, v.serie, v.correlativo, cl.razon_social as cliente_nombre, cl.nrodoc as cliente_doc, v.codmoneda
                FROM credito c
                INNER JOIN venta v ON c.id_venta = v.id
                INNER JOIN cliente cl ON v.codcliente = cl.id
                WHERE c.id = ? AND c.estado = 'activo' FOR UPDATE";
        $stmt = $db->prepare($sql);
        $stmt->execute([$id_credito]);
        $credito = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$credito) {
            throw new Exception('Crédito no válido o ya cancelado');
        }
        if ($monto > $credito['saldo_pendiente']) {
            throw new Exception('El monto excede el saldo pendiente');
        }

        // Para pago de cuota completa, validar la cuota específica
        if ($tipo === 'cuota') {
            if (!$id_cuota) {
                throw new Exception('Debe seleccionar una cuota');
            }
            $sql = "SELECT id, monto, estado FROM cuota_credito WHERE id = ? AND id_credito = ? FOR UPDATE";
            $stmt = $db->prepare($sql);
            $stmt->execute([$id_cuota, $id_credito]);
            $cuota = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$cuota || $cuota['estado'] != 'pendiente') {
                throw new Exception('Cuota no encontrada o ya pagada');
            }
            if (abs($monto - $cuota['monto']) > 0.01) {
                throw new Exception('El monto debe ser igual al de la cuota');
            }
            // Marcar cuota como pagada
            $sql = "UPDATE cuota_credito SET estado = 'pagada' WHERE id = ?";
            $stmt = $db->prepare($sql);
            $stmt->execute([$id_cuota]);
        }

        // Determinar el tipo_pago correcto para la tabla pagos
        $tipo_pago = ($tipo === 'cuota') ? 'cuota_completa' : 'amortizacion';

        // Insertar el pago en la tabla unificada `pagos`
        $sqlPago = "INSERT INTO pagos 
                    (id_venta, id_credito, id_cuota_credito, fecha_pago, monto, tipo_pago, comprobante, 
                     cliente_nombre, cliente_doc, moneda, observacion, estado)
                    VALUES (?, ?, ?, CURDATE(), ?, ?, ?, ?, ?, ?, ?, 'activo')";
        $stmtPago = $db->prepare($sqlPago);
        $stmtPago->execute([
            $credito['id_venta'],
            $id_credito,
            ($tipo === 'cuota' ? $id_cuota : null),
            $monto,
            $tipo_pago,
            $comprobante,
            $credito['cliente_nombre'],
            $credito['cliente_doc'],
            $credito['codmoneda'],
            $observacion
        ]);
        $id_pago = $db->lastInsertId();

        // Actualizar saldo pendiente del crédito
        $nuevo_saldo = $credito['saldo_pendiente'] - $monto;
        $sql = "UPDATE credito SET saldo_pendiente = ? WHERE id = ?";
        $stmt = $db->prepare($sql);
        $stmt->execute([$nuevo_saldo, $id_credito]);

        // Si el saldo queda 0, cambiar estado a pagado y marcar cuotas restantes como pagadas
        if ($nuevo_saldo <= 0) {
            $sql = "UPDATE credito SET estado = 'pagado' WHERE id = ?";
            $stmt = $db->prepare($sql);
            $stmt->execute([$id_credito]);

            $sql = "UPDATE cuota_credito SET estado = 'pagada' WHERE id_credito = ? AND estado = 'pendiente'";
            $stmt = $db->prepare($sql);
            $stmt->execute([$id_credito]);
        }

        $db->commit();
        echo json_encode(['success' => true, 'id_pago' => $id_pago]);
    } catch (Exception $e) {
        $db->rollBack();
        echo json_encode(['error' => $e->getMessage()]);
    }
    break;
    
    case 'ANULAR_CREDITO':
    $id_credito = $_POST['id_credito'] ?? 0;
    if (!$id_credito) {
        echo json_encode(['error' => 'ID de crédito no proporcionado']);
        break;
    }

    try {
        // Verificar que el crédito exista y no esté ya anulado
        $sql = "SELECT estado FROM credito WHERE id = ?";
        $stmt = $db->prepare($sql);
        $stmt->execute([$id_credito]);
        $credito = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$credito) {
            echo json_encode(['error' => 'Crédito no encontrado']);
            break;
        }
        if ($credito['estado'] === 'anulado') {
            echo json_encode(['error' => 'El crédito ya está anulado']);
            break;
        }

        // Actualizar estado del crédito a 'anulado'
        $sql = "UPDATE credito SET estado = 'anulado' WHERE id = ?";
        $stmt = $db->prepare($sql);
        $stmt->execute([$id_credito]);

        // Opcional: también puedes anular todas las cuotas pendientes
        $sql = "UPDATE cuota_credito SET estado = 'anulada' WHERE id_credito = ? AND estado != 'pagada'";
        $stmt = $db->prepare($sql);
        $stmt->execute([$id_credito]);

        echo json_encode(['success' => true]);
    } catch (Exception $e) {
        echo json_encode(['error' => 'Error interno: ' . $e->getMessage()]);
    }
    break;

    case 'OBTENER_PAGOS_CREDITO':
    $id_credito = $_POST['id_credito'] ?? 0;
    if (!$id_credito) {
        echo json_encode(['error' => 'ID de crédito no proporcionado']);
        break;
    }

    try {
        $sql = "SELECT id, fecha_pago, tipo, monto, comprobante, observacion
                FROM pago_credito
                WHERE id_credito = :id_credito
                ORDER BY fecha_pago ASC, id ASC";
        $stmt = $db->prepare($sql);
        $stmt->execute([':id_credito' => $id_credito]);
        $pagos = $stmt->fetchAll(PDO::FETCH_ASSOC);
        echo json_encode(['data' => $pagos]);
    } catch (Exception $e) {
        echo json_encode(['error' => 'Error interno: ' . $e->getMessage()]);
    }
    break;

    case 'OBTENER_CREDITO_COMPLETO':
    $id_credito = $_POST['id_credito'] ?? 0;
    if (!$id_credito) {
        echo json_encode(['error' => 'ID de crédito no proporcionado']);
        break;
    }

    try {
        // 1. Datos del crédito + cliente
        $sql = "SELECT c.*, cl.razon_social AS cliente_nombre, cl.nrodoc AS cliente_doc, cl.direccion, cl.telefono,
                       v.serie, v.correlativo, v.fecha_emision AS fecha_venta
                FROM credito c
                LEFT JOIN venta v ON c.id_venta = v.id
                LEFT JOIN cliente cl ON v.codcliente = cl.id
                WHERE c.id = :id";
        $stmt = $db->prepare($sql);
        $stmt->execute([':id' => $id_credito]);
        $credito = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$credito) {
            echo json_encode(['error' => 'Crédito no encontrado']);
            break;
        }

        // 2. Todas las cuotas (no solo pendientes)
        $sql = "SELECT numero, fecha_vencimiento, monto, estado FROM cuota_credito WHERE id_credito = :id ORDER BY numero";
        $stmt = $db->prepare($sql);
        $stmt->execute([':id' => $id_credito]);
        $cuotas = $stmt->fetchAll(PDO::FETCH_ASSOC);

        // 3. Todos los pagos
        $sql = "SELECT fecha_pago, tipo, monto, comprobante, observacion FROM pago_credito WHERE id_credito = :id ORDER BY fecha_pago, id";
        $stmt = $db->prepare($sql);
        $stmt->execute([':id' => $id_credito]);
        $pagos = $stmt->fetchAll(PDO::FETCH_ASSOC);

        echo json_encode([
            'data' => [
                'credito' => $credito,
                'cuotas' => $cuotas,
                'pagos' => $pagos
            ]
        ]);
    } catch (Exception $e) {
        echo json_encode(['error' => 'Error interno: ' . $e->getMessage()]);
    }
    break;

    case 'ANULAR_PAGO_CREDITO':
    // Solo administradores
    if (!isset($_SESSION['rol']) || $_SESSION['rol'] !== 'admin') {
        echo json_encode(['error' => 'No tiene permisos para eliminar pagos']);
        break;
    }

    $id_pago = $_POST['id_pago'] ?? 0;
    if (!$id_pago) {
        echo json_encode(['error' => 'ID de pago no proporcionado']);
        break;
    }

    try {
        $db->beginTransaction();

        // Obtener información del pago
        $sql = "SELECT id_credito, id_cuota_credito, monto, tipo FROM pago_credito WHERE id = ?";
        $stmt = $db->prepare($sql);
        $stmt->execute([$id_pago]);
        $pago = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$pago) {
            throw new Exception('Pago no encontrado');
        }

        $id_credito = $pago['id_credito'];
        $id_cuota = $pago['id_cuota_credito'];
        $monto = $pago['monto'];

        // Restaurar saldo del crédito
        $sql = "UPDATE credito SET saldo_pendiente = saldo_pendiente + ? WHERE id = ?";
        $stmt = $db->prepare($sql);
        $stmt->execute([$monto, $id_credito]);

        // Si el pago era de una cuota, marcar la cuota como pendiente nuevamente
        if ($id_cuota) {
            $sql = "UPDATE cuota_credito SET estado = 'pendiente' WHERE id = ?";
            $stmt = $db->prepare($sql);
            $stmt->execute([$id_cuota]);
        }

        // Cambiar estado del crédito a 'activo' si estaba 'pagado' y ahora tiene saldo
        $sql = "UPDATE credito SET estado = 'activo' WHERE id = ? AND saldo_pendiente > 0 AND estado = 'pagado'";
        $stmt = $db->prepare($sql);
        $stmt->execute([$id_credito]);

        // Eliminar el pago
        $sql = "DELETE FROM pago_credito WHERE id = ?";
        $stmt = $db->prepare($sql);
        $stmt->execute([$id_pago]);

        $db->commit();
        echo json_encode(['success' => true]);
    } catch (Exception $e) {
        $db->rollBack();
        echo json_encode(['error' => 'Error interno: ' . $e->getMessage()]);
    }
    break;

    default:
        echo json_encode(['error' => 'Acción no válida']);
}