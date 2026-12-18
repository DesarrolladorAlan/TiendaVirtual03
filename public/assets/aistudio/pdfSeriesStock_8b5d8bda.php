<?php
// pdfSeriesStock.php
// Genera PDF con todas las series disponibles (Lógica corregida: NOT EXISTS)

// Limpiar cualquier salida previa
if (ob_get_level()) ob_end_clean();
ob_start();

require_once("fpdf/fpdf.php");
require_once("ado/clsCompartido.php");

// Función para convertir UTF-8 a ISO-8859-1
function convertir($texto) {
    if ($texto === null) return '';
    return mb_convert_encoding($texto, 'ISO-8859-1', 'UTF-8');
}

// Obtener datos de la base de datos
$objCompartido = new clsCompartido();
$db = $objCompartido->getConexion();

// ✅ CORRECCIÓN CRUCIAL: Usar NOT EXISTS en lugar de idventa IS NULL
$sql = "SELECT 
            c.fecha_emision AS fecha_compra,
            CONCAT(c.tipo_documento, ' ', c.serie, '-', c.numero) AS documento,
            p.codigo AS producto_codigo,
            p.nombre AS producto_descripcion,
            cds.numero_serie AS serie_articulo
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
          )
        ORDER BY p.nombre ASC";  // ← Orden alfabético por descripción

$stmt = $db->prepare($sql);
$stmt->execute();
$data = $stmt->fetchAll(PDO::FETCH_ASSOC);

// Crear PDF en orientación horizontal (landscape)
$pdf = new FPDF('L', 'mm', 'A4');
$pdf->AddPage();
$pdf->SetAutoPageBreak(true, 15);

// Título principal
$pdf->SetFont('Helvetica', 'B', 14);
$pdf->Cell(0, 10, convertir('Reporte de Series en Stock (Disponibles)'), 0, 1, 'C');
$pdf->SetFont('Helvetica', 'I', 9);
$pdf->Cell(0, 6, convertir('Generado el ' . date('d/m/Y H:i:s')), 0, 1, 'C');
$pdf->Ln(8);

// Cabecera de la tabla
$pdf->SetFont('Helvetica', 'B', 10);
$pdf->Cell(28, 9, convertir('Fecha Compra'), 1, 0, 'C');
$pdf->Cell(42, 9, convertir('Documento'), 1, 0, 'C');
$pdf->Cell(22, 9, convertir('Código'), 1, 0, 'C');
$pdf->Cell(110, 9, convertir('Descripción'), 1, 0, 'C');
$pdf->Cell(48, 9, convertir('Serie'), 1, 1, 'C');

// Datos
$pdf->SetFont('Helvetica', '', 8);
foreach ($data as $row) {
    $descripcion = substr($row['producto_descripcion'], 0, 80);
    
    $pdf->Cell(28, 7, convertir($row['fecha_compra']), 1, 0, 'C');
    $pdf->Cell(42, 7, convertir($row['documento']), 1, 0, 'C');
    $pdf->Cell(22, 7, convertir($row['producto_codigo']), 1, 0, 'C');
    $pdf->Cell(110, 7, convertir($descripcion), 1, 0, 'L');
    $pdf->Cell(48, 7, convertir($row['serie_articulo']), 1, 1, 'L');
}

$pdf->Ln(8);
$pdf->SetFont('Helvetica', 'I', 8);
$pdf->Cell(0, 6, convertir('Este reporte incluye solo series disponibles (comprobadas con salidas reales).'), 0, 1, 'C');

// Salida del PDF
ob_end_clean();
$pdf->Output('I', 'reporte_series_stock.pdf');
exit;
?>