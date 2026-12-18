<?php
// controlador_reportes.php
// Acciones para reportes

require_once __DIR__ . '/../ado/clsCompartido.php';
require_once __DIR__ . '/../ado/clsProducto.php';

$objCompartido = new clsCompartido();
$accion = $_POST['accion'] ?? '';

switch ($accion) {
    
    case 'OBTENER_SERIES_STOCK':
    $db = $objCompartido->getConexion();
    $codigoProducto = isset($_POST['codigo_producto']) ? $_POST['codigo_producto'] : '';

    $sql = "SELECT 
                c.fecha_emision AS fecha_compra,
                CONCAT(c.tipo_documento, ' ', c.serie, '-', c.numero) AS documento,
                p.codigo AS producto_codigo,
                p.nombre AS producto_descripcion,
                cds.numero_serie AS serie_articulo,
                cd.precio_unitario AS costo,
                p.precio AS precio_venta
            FROM compra_detalle_series cds
            INNER JOIN compra_detalle cd ON cds.compra_detalle_id = cd.id
            INNER JOIN compra c ON cd.compra_id = c.id
            INNER JOIN producto p ON cd.producto_id = p.codigo
            WHERE p.requiere_serie = 1
              AND NOT EXISTS (
                  SELECT 1 
                  FROM venta_detalle_series vds
                  INNER JOIN detalle d ON vds.venta_detalle_id = d.id
                  WHERE d.idproducto = p.codigo
                    AND vds.numero_serie = cds.numero_serie
              )";

    if (!empty($codigoProducto)) {
        $sql .= " AND p.codigo = :codigoProducto";
    }

    $sql .= " ORDER BY c.fecha_emision DESC";

    $stmt = $db->prepare($sql);
    if (!empty($codigoProducto)) {
        $stmt->bindParam(':codigoProducto', $codigoProducto);
    }
    $stmt->execute();
    $disponibles = $stmt->fetchAll(PDO::FETCH_ASSOC);

    echo json_encode(['data' => $disponibles]);
    break;

    case 'OBTENER_STOCK_GENERAL':
    $filtro = $_POST['filtro'] ?? '';
    $soloPositivo = $_POST['solo_stock_positivo'] ?? '0';
    $db = $objCompartido->getConexion();

    // 🔥 CÁLCULO MATEMÁTICO DEL STOCK GLOBAL (Compras - Ventas + NC)
    // Los traslados no se incluyen en el global porque el producto sigue en la empresa.
    $sql = "SELECT 
                p.codigo,
                p.nombre,
                p.estado,
                COALESCE(p.unidad, 'NIU') AS unidad,
                p.cantidad_presentacion,
                p.precio,
                CASE WHEN p.requiere_serie = 1 THEN 'Con serie' ELSE 'Sin serie' END AS tipo,
                CASE 
                    WHEN p.requiere_serie = 1 THEN COALESCE((
                        SELECT COUNT(*)
                        FROM compra_detalle_series cds
                        INNER JOIN compra_detalle cd ON cds.compra_detalle_id = cd.id
                        WHERE cd.producto_id = p.codigo
                        AND NOT EXISTS (
                            SELECT 1 
                            FROM venta_detalle_series vds
                            INNER JOIN detalle d ON vds.venta_detalle_id = d.id
                            WHERE d.idproducto = p.codigo AND vds.numero_serie = cds.numero_serie
                        )
                    ), 0)
                    ELSE 
                        -- CÁLCULO MATEMÁTICO
                        COALESCE((SELECT SUM(COALESCE(cd.cantidad_base, cd.cantidad * COALESCE(cd.factor_unidad, 1))) FROM compra_detalle cd INNER JOIN compra c ON cd.compra_id = c.id WHERE cd.producto_id = p.codigo), 0) 
                        - 
                        COALESCE((SELECT SUM(COALESCE(d.cantidad_base, d.cantidad * COALESCE(d.factor_unidad, 1))) FROM detalle d INNER JOIN venta v ON d.idventa = v.id WHERE d.idproducto = p.codigo AND v.tipocomp IN ('01', '03', '10') AND v.eliminado = 0 AND NOT (v.tipocomp = '10' AND COALESCE(v.venta_convertida_id, 0) > 0)), 0) 
                        +
                        COALESCE((SELECT SUM(ncd.cantidad) FROM nota_credito_detalle ncd INNER JOIN nota_credito nc ON ncd.idnc = nc.id WHERE ncd.idproducto = p.codigo), 0) 
                END AS stock_total,
                IF(p.requiere_serie = 1,
                    (SELECT GROUP_CONCAT(cds.numero_serie SEPARATOR ', ')
                     FROM compra_detalle_series cds
                     INNER JOIN compra_detalle cd ON cds.compra_detalle_id = cd.id
                     WHERE cd.producto_id = p.codigo
                     AND NOT EXISTS (
                        SELECT 1 
                        FROM venta_detalle_series vds
                        INNER JOIN detalle d ON vds.venta_detalle_id = d.id
                        WHERE d.idproducto = p.codigo AND vds.numero_serie = cds.numero_serie
                     )),
                    ''
                ) AS series
            FROM producto p
            WHERE p.estado IN (1, 0)"; 

    $params = [];
    if (!empty($filtro)) {
        $sql .= " AND (p.codigo LIKE :filtro OR p.nombre LIKE :filtro)";
        $params[':filtro'] = "%$filtro%";
    }

    $sql .= " ORDER BY p.codigo";

    $stmt = $db->prepare($sql);
    foreach ($params as $key => $val) {
        $stmt->bindValue($key, $val);
    }
    $stmt->execute();
    $resultados = $stmt->fetchAll(PDO::FETCH_ASSOC);

    if ($soloPositivo == '1') {
        $resultados = array_filter($resultados, function($row) {
            return floatval($row['stock_total']) > 0;
        });
        $resultados = array_values($resultados); 
    }

    foreach ($resultados as &$row) {
        $row['stock_total'] = (float)$row['stock_total'];
        $row['stock_actual'] = (float)$row['stock_total']; // Mapeo para el DataTable de stock_general.php
        $row['precio'] = (float)$row['precio']; // Mapeo de precio
        $row['series'] = $row['series'] ?? '';
    }

    echo json_encode(['data' => $resultados]);
    break;

    case 'OBTENER_REPORTE_VENCIMIENTOS':
        $tipo = $_POST['tipo'] ?? $_GET['tipo'] ?? 'vencidas';
        $dias_proximos = intval($_POST['dias_proximos'] ?? $_GET['dias_proximos'] ?? 7);
        $fecha_desde = $_POST['fecha_desde'] ?? $_GET['fecha_desde'] ?? '';
        $fecha_hasta = $_POST['fecha_hasta'] ?? $_GET['fecha_hasta'] ?? '';
        $exportar = isset($_POST['exportar']) || isset($_GET['exportar']);

        $db = $objCompartido->getConexion();

        $sql = "SELECT 
                    c.id AS credito_id,
                    cl.razon_social AS cliente_nombre,
                    cl.nrodoc AS cliente_doc,
                    cu.numero AS nro_cuota,
                    cu.fecha_vencimiento,
                    cu.monto AS monto_cuota,
                    cu.estado AS estado_cuota,
                    c.saldo_pendiente,
                    DATEDIFF(CURDATE(), cu.fecha_vencimiento) AS dias_atraso
                FROM cuota_credito cu
                INNER JOIN credito c ON cu.id_credito = c.id
                INNER JOIN venta v ON c.id_venta = v.id
                INNER JOIN cliente cl ON v.codcliente = cl.id
                WHERE cu.estado IN ('pendiente', 'amortizada')";

        $hoy = date('Y-m-d');
        $params = [];
        if ($tipo == 'vencidas') {
            $sql .= " AND cu.fecha_vencimiento < :hoy";
            $params[':hoy'] = $hoy;
        } elseif ($tipo == 'proximas') {
            if (!empty($fecha_desde) && !empty($fecha_hasta)) {
                $sql .= " AND cu.fecha_vencimiento BETWEEN :desde AND :hasta";
                $params[':desde'] = $fecha_desde;
                $params[':hasta'] = $fecha_hasta;
            } else {
                $limite = date('Y-m-d', strtotime("+$dias_proximos days"));
                $sql .= " AND cu.fecha_vencimiento BETWEEN :hoy AND :limite";
                $params[':hoy'] = $hoy;
                $params[':limite'] = $limite;
            }
        } elseif ($tipo == 'ambas') {
            if (!empty($fecha_desde) && !empty($fecha_hasta)) {
                $sql .= " AND cu.fecha_vencimiento BETWEEN :desde AND :hasta";
                $params[':desde'] = $fecha_desde;
                $params[':hasta'] = $fecha_hasta;
            }
        }

        $sql .= " ORDER BY cu.fecha_vencimiento ASC";

        $stmt = $db->prepare($sql);
        foreach ($params as $key => $val) {
            $stmt->bindValue($key, $val);
        }
        $stmt->execute();
        $data = $stmt->fetchAll(PDO::FETCH_ASSOC);

        if ($exportar) {
            $html = '<html><head><meta charset="UTF-8"><title>Reporte de Vencimientos</title>';
            $html .= '<style>
                body { font-family: Arial, sans-serif; margin: 20px; }
                table { width: 100%; border-collapse: collapse; }
                th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
                th { background-color: #f2f2f2; }
                .header { text-align: center; margin-bottom: 20px; }
            </style></head><body>';
            $html .= '<div class="header"><h2>Reporte de Vencimientos de Créditos</h2>';
            $html .= '<p>Generado: ' . date('d/m/Y H:i:s') . '</p>';
            if ($tipo == 'vencidas') $html .= '<p>Cuotas vencidas</p>';
            elseif ($tipo == 'proximas') $html .= '<p>Próximas a vencer (próximos ' . $dias_proximos . ' días)</p>';
            else $html .= '<p>Todas las cuotas pendientes</p>';
            $html .= '</div><table><thead><tr><th>ID Crédito</th><th>Cliente</th><th>Documento</th><th>N° Cuota</th><th>Vencimiento</th><th>Monto</th><th>Días atraso</th><th>Estado</th><th>Saldo</th></tr></thead><tbody>';
            foreach ($data as $row) {
                $html .= '<tr>';
                $html .= '<td>' . $row['credito_id'] . '</td>';
                $html .= '<td>' . htmlspecialchars($row['cliente_nombre']) . '</td>';
                $html .= '<td>' . $row['cliente_doc'] . '</td>';
                $html .= '<td>' . $row['nro_cuota'] . '</td>';
                $html .= '<td>' . $row['fecha_vencimiento'] . '</td>';
                $html .= '<td>' . number_format($row['monto_cuota'], 2) . '</td>';
                $html .= '<td>' . ($row['dias_atraso'] > 0 ? $row['dias_atraso'] : 0) . '</td>';
                $html .= '<td>' . $row['estado_cuota'] . '</td>';
                $html .= '<td>' . number_format($row['saldo_pendiente'], 2) . '</td>';
                $html .= '</tr>';
            }
            $html .= '</tbody></table></body></html>';
            echo $html;
            exit;
        } else {
            echo json_encode(['data' => $data]);
        }
        break;

    // ✅ GENERAR PDF - Series en Stock (disponibles)
    case 'GENERAR_PDF_SERIES_STOCK':
        require_once __DIR__ . '/../pdfSeriesStock.php';
        break;
    
    // ✅ GENERAR PDF - Ventas
    case 'GENERAR_PDF_VENTAS':
        require_once __DIR__ . '/../pdfVentas.php';
        break;

    // ✅ GENERAR PDF - Stock General (con filtro y stock > 0)
    case 'GENERAR_PDF_STOCK_GENERAL':
        require_once __DIR__ . '/../pdfStockGeneral.php';
        break;

    // ✅ NUEVA ACCIÓN: Generar PDF solo con productos que tienen stock > 0
    case 'GENERAR_PDF_STOCK_POSITIVO':
        require_once __DIR__ . '/../pdfStockPositivo.php';
        break;

    case 'STOCK_GENERAL_PRODUCTOS':
        $filtro = $_POST['filtro'] ?? '';
        $soloPositivo = $_POST['solo_stock_positivo'] ?? '0';
        $db = $objCompartido->getConexion();

        $sql = "SELECT 
                    p.codigo,
                    p.nombre,
                    p.estado,
                    COALESCE(p.unidad, 'NIU') AS unidad,
                    p.cantidad_presentacion,
                    p.precio,
                    
                    -- CÁLCULO MATEMÁTICO ESTRICTO (Compras - Proformas vigentes + NC)
                    (
                        COALESCE((SELECT SUM(COALESCE(cd.cantidad_base, cd.cantidad * COALESCE(cd.factor_unidad, 1))) FROM compra_detalle cd INNER JOIN compra c ON cd.compra_id = c.id WHERE cd.producto_id = p.codigo), 0) 
                        - 
                        COALESCE((SELECT SUM(COALESCE(d.cantidad_base, d.cantidad * COALESCE(d.factor_unidad, 1))) FROM detalle d INNER JOIN venta v ON d.idventa = v.id WHERE d.idproducto = p.codigo AND v.tipocomp = '10' AND v.eliminado = 0 AND COALESCE(v.venta_convertida_id, 0) = 0), 0) 
                        +
                        COALESCE((SELECT SUM(ncd.cantidad) FROM nota_credito_detalle ncd INNER JOIN nota_credito nc ON ncd.idnc = nc.id WHERE ncd.idproducto = p.codigo), 0) 
                    ) AS stock_actual,
                    
                    IF(p.requiere_serie = 1,
                        (SELECT GROUP_CONCAT(cds.numero_serie SEPARATOR ', ')
                         FROM compra_detalle_series cds
                         INNER JOIN compra_detalle cd ON cds.compra_detalle_id = cd.id
                         WHERE cd.producto_id = p.codigo
                         AND NOT EXISTS (
                            SELECT 1 
                            FROM venta_detalle_series vds
                            INNER JOIN detalle d ON vds.venta_detalle_id = d.id
                            WHERE d.idproducto = p.codigo AND vds.numero_serie = cds.numero_serie
                         )),
                        ''
                    ) AS series
                FROM producto p
                WHERE p.estado IN (1, 0)"; 

        $params = [];
        if (!empty($filtro)) {
            $sql .= " AND (p.codigo LIKE :filtro OR p.nombre LIKE :filtro)";
            $params[':filtro'] = "%$filtro%";
        }

        $sql .= " ORDER BY p.codigo";

        $stmt = $db->prepare($sql);
        foreach ($params as $key => $val) {
            $stmt->bindValue($key, $val);
        }
        $stmt->execute();
        $resultados = $stmt->fetchAll(PDO::FETCH_ASSOC);

        if ($soloPositivo == '1') {
            $resultados = array_filter($resultados, function($row) {
                return floatval($row['stock_actual']) > 0;
            });
            $resultados = array_values($resultados); 
        }

        foreach ($resultados as &$row) {
            $row['stock_actual'] = (float)$row['stock_actual'];
            $row['precio'] = (float)$row['precio']; 
            $row['series'] = $row['series'] ?? '';
        }

        echo json_encode(['data' => $resultados]);
        break;
        
    default:
        echo json_encode(['error' => 'Acción no válida']);
}
?>