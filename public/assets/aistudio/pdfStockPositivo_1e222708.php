<?php
// pdfStockPositivo.php
// Genera PDF con el stock general de productos que tienen stock > 0
// Muestra todos los números de serie de cada producto, sin duplicar ni superponer.

if (ob_get_level()) ob_end_clean();
ob_start();

require_once("fpdf/fpdf.php");
require_once("ado/clsCompartido.php");

/**
 * Convierte texto UTF-8 a ISO-8859-1 para FPDF, evitando caracteres no soportados.
 * Si el texto está vacío o es null, devuelve cadena vacía.
 */
function convertir($texto) {
    if ($texto === null || $texto === '') return '';
    return mb_convert_encoding($texto, 'ISO-8859-1', 'UTF-8');
}

/**
 * Calcula la altura en mm que ocupará un texto dentro de una celda con ancho dado,
 * usando la fuente actual del PDF y una altura de línea especificada.
 * No dibuja nada, solo mide.
 */
function calcularAlturaTexto($pdf, $texto, $ancho_celda, $altura_linea) {
    if (empty($texto)) return $altura_linea;
    $texto = convertir($texto);
    $palabras = explode(' ', $texto);
    $lineas = [];
    $linea_actual = '';
    foreach ($palabras as $palabra) {
        $prueba = trim($linea_actual . ' ' . $palabra);
        if ($pdf->GetStringWidth($prueba) <= $ancho_celda - 2) { // margen interno de 2mm
            $linea_actual = $prueba;
        } else {
            if ($linea_actual !== '') $lineas[] = $linea_actual;
            $linea_actual = $palabra;
        }
    }
    if ($linea_actual !== '') $lineas[] = $linea_actual;
    $num_lineas = count($lineas);
    if ($num_lineas === 0) $num_lineas = 1;
    return max($num_lineas * $altura_linea, $altura_linea);
}

$filtro = $_POST['filtro'] ?? '';

$objCompartido = new clsCompartido();
$db = $objCompartido->getConexion();

// ✅ CORRECCIÓN AQUÍ: Reemplazamos cds.idventa IS NULL por NOT EXISTS con venta_detalle_series
$sql = "SELECT 
            p.codigo,
            p.nombre,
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
                        WHERE d.idproducto = p.codigo
                          AND vds.numero_serie = cds.numero_serie
                    )
                ), 0)
                ELSE COALESCE(p.stock_actual, 0)
            END AS stock_total,
            COALESCE(p.unidad, 'UNI') AS unidad,
            CASE WHEN p.requiere_serie = 1 THEN 'Con serie' ELSE 'Sin serie' END AS tipo,
            p.precio AS precio_venta,
            IF(p.requiere_serie = 1,
                (SELECT GROUP_CONCAT(cds.numero_serie SEPARATOR ', ')
                 FROM compra_detalle_series cds
                 INNER JOIN compra_detalle cd ON cds.compra_detalle_id = cd.id
                 WHERE cd.producto_id = p.codigo
                 AND NOT EXISTS (
                    SELECT 1 
                    FROM venta_detalle_series vds
                    INNER JOIN detalle d ON vds.venta_detalle_id = d.id
                    WHERE d.idproducto = p.codigo
                      AND vds.numero_serie = cds.numero_serie
                 )),
                ''
            ) AS series
        FROM producto p
        WHERE p.estado = 1";

if (!empty($filtro)) {
    $sql .= " AND (p.codigo LIKE :filtro OR p.nombre LIKE :filtro)";
}

$sql .= " ORDER BY p.nombre ASC";

$stmt = $db->prepare($sql);
if (!empty($filtro)) {
    $filtro_param = "%$filtro%";
    $stmt->bindParam(':filtro', $filtro_param);
}
$stmt->execute();
$productos = $stmt->fetchAll(PDO::FETCH_ASSOC);

// 🔥 FILTRAR: Solo productos con stock > 0
$productos = array_filter($productos, function($p) {
    return floatval($p['stock_total']) > 0;
});
$productos = array_values($productos); // Reindexar

// Crear PDF horizontal (Landscape) A4
$pdf = new FPDF('L', 'mm', 'A4');
$pdf->SetLeftMargin(10);
$pdf->SetRightMargin(10);
$pdf->AddPage();
$pdf->SetAutoPageBreak(true, 15);

// Título
$pdf->SetFont('Helvetica', 'B', 14);
$pdf->Cell(0, 10, convertir('Reporte de Stock General - SOLO PRODUCTOS CON STOCK > 0'), 0, 1, 'C');
$pdf->SetFont('Helvetica', 'I', 9);
if (!empty($filtro)) {
    $pdf->Cell(0, 6, convertir("Filtro: $filtro"), 0, 1, 'C');
}
$pdf->Cell(0, 6, convertir('Generado el ' . date('d/m/Y H:i:s')), 0, 1, 'C');
$pdf->Ln(8);

// Definir anchos de columnas (en mm)
$ancho_codigo    = 22;
$ancho_desc      = 85;
$ancho_stock     = 22;
$ancho_unidad    = 18;
$ancho_tipo      = 28;
$ancho_precio    = 25;
$ancho_series    = 60;  // total 22+85+22+18+28+25+60 = 260 mm (cabe en A4 landscape 297mm)

// Cabecera de la tabla
$pdf->SetFont('Helvetica', 'B', 9);
$pdf->Cell($ancho_codigo, 8, convertir('Código'), 1, 0, 'C');
$pdf->Cell($ancho_desc,   8, convertir('Descripción'), 1, 0, 'C');
$pdf->Cell($ancho_stock,  8, convertir('Stock'), 1, 0, 'C');
$pdf->Cell($ancho_unidad, 8, convertir('Unidad'), 1, 0, 'C');
$pdf->Cell($ancho_tipo,   8, convertir('Tipo'), 1, 0, 'C');
$pdf->Cell($ancho_precio, 8, convertir('Precio'), 1, 0, 'C');
$pdf->Cell($ancho_series, 8, convertir('Números de Serie'), 1, 1, 'C');

// Datos
$pdf->SetFont('Helvetica', '', 8);
$altura_linea = 5; // mm por línea de texto

foreach ($productos as $p) {
    $series_raw = $p['series'] ?: '';
    $series_texto = !empty($series_raw) ? $series_raw : '-';
    
    // Calcular altura necesaria para la celda de series
    $altura_necesaria = calcularAlturaTexto($pdf, $series_texto, $ancho_series, $altura_linea);
    $altura_fila = max($altura_necesaria, 8);
    
    $y_inicio = $pdf->GetY();
    
    // Dibujar las primeras 6 celdas con la altura calculada
    $pdf->Cell($ancho_codigo, $altura_fila, convertir($p['codigo']), 1, 0, 'C');
    $pdf->Cell($ancho_desc,   $altura_fila, convertir(substr($p['nombre'], 0, 70)), 1, 0, 'L');
    $pdf->Cell($ancho_stock,  $altura_fila, number_format($p['stock_total'], 2), 1, 0, 'R');
    $pdf->Cell($ancho_unidad, $altura_fila, convertir($p['unidad']), 1, 0, 'C');
    $pdf->Cell($ancho_tipo,   $altura_fila, convertir($p['tipo']), 1, 0, 'C');
    $pdf->Cell($ancho_precio, $altura_fila, number_format($p['precio_venta'], 2), 1, 0, 'R');
    
    $x_series = $pdf->GetX();
    $y_series = $pdf->GetY();
    
    // Dibujar la celda de series usando MultiCell con borde
    $pdf->SetXY($x_series, $y_series);
    $pdf->MultiCell($ancho_series, $altura_linea, convertir($series_texto), 1, 'L', 0);
    
    $y_final = $pdf->GetY();
    if ($y_final < $y_series + $altura_fila) {
        $pdf->SetY($y_series + $altura_fila);
    } else {
        $pdf->SetY($y_final);
    }
}

$pdf->Ln(8);
$pdf->SetFont('Helvetica', 'I', 8);
$pdf->Cell(0, 6, convertir('Stock actualizado al momento de la consulta. SOLO productos con stock > 0.'), 0, 1, 'C');

ob_end_clean();
$pdf->Output('I', 'reporte_stock_positivo.pdf');
exit;
?>