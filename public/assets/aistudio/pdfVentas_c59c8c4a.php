<?php
// pdfVentas.php
// Genera PDF con el listado de ventas filtrado por rango de fechas

if (ob_get_level()) ob_end_clean();
ob_start();

require_once("fpdf/fpdf.php");
require_once("ado/clsCompartido.php");

function convertir($texto) {
    if ($texto === null) return '';
    return mb_convert_encoding($texto, 'ISO-8859-1', 'UTF-8');
}

$fecha_desde = $_POST['fecha_desde'] ?? date('Y-m-01');
$fecha_hasta = $_POST['fecha_hasta'] ?? date('Y-m-d');

$objCompartido = new clsCompartido();
$db = $objCompartido->getConexion();

$sql = "SELECT 
            v.id,
            v.tipocomp,
            CASE v.tipocomp
                WHEN '01' THEN 'FACTURA'
                WHEN '03' THEN 'BOLETA'
                WHEN '10' THEN 'PROFORMA'
                ELSE 'OTRO'
            END AS tipo_documento,
            CONCAT(v.serie, '-', v.correlativo) AS serie_numero,
            v.fecha_emision,
            c.razon_social AS cliente,
            v.total,
            v.codmoneda,
            v.estado_sunat
        FROM venta v
        INNER JOIN cliente c ON v.codcliente = c.id
        WHERE v.fecha_emision BETWEEN :desde AND :hasta
        ORDER BY v.fecha_emision DESC, v.id DESC";

$stmt = $db->prepare($sql);
$stmt->execute([':desde' => $fecha_desde, ':hasta' => $fecha_hasta]);
$ventas = $stmt->fetchAll(PDO::FETCH_ASSOC);

// Calcular suma total
$suma_total = 0;
foreach ($ventas as $v) {
    $suma_total += $v['total'];
}

// Crear PDF horizontal con márgenes reducidos
$pdf = new FPDF('L', 'mm', 'A4');
$pdf->SetLeftMargin(10);
$pdf->SetRightMargin(10);
$pdf->AddPage();
$pdf->SetAutoPageBreak(true, 15);

// Título
$pdf->SetFont('Helvetica', 'B', 14);
$pdf->Cell(0, 10, convertir('Reporte de Ventas'), 0, 1, 'C');
$pdf->SetFont('Helvetica', 'I', 9);
$pdf->Cell(0, 6, convertir("Periodo: $fecha_desde al $fecha_hasta"), 0, 1, 'C');
$pdf->Cell(0, 6, convertir('Generado el ' . date('d/m/Y H:i:s')), 0, 1, 'C');
$pdf->Ln(8);

// Cabecera de la tabla con nuevos anchos (Total reducido)
$pdf->SetFont('Helvetica', 'B', 9);
$pdf->Cell(18, 9, convertir('ID'), 1, 0, 'C');
$pdf->Cell(25, 9, convertir('Tipo'), 1, 0, 'C');
$pdf->Cell(35, 9, convertir('Serie-Número'), 1, 0, 'C');
$pdf->Cell(28, 9, convertir('Fecha'), 1, 0, 'C');
$pdf->Cell(70, 9, convertir('Cliente'), 1, 0, 'C');
$pdf->Cell(22, 9, convertir('Total'), 1, 0, 'C');
$pdf->Cell(20, 9, convertir('Moneda'), 1, 0, 'C');
$pdf->Cell(42, 9, convertir('Estado SUNAT'), 1, 1, 'C');

// Datos
$pdf->SetFont('Helvetica', '', 8);
foreach ($ventas as $v) {
    $pdf->Cell(18, 7, $v['id'], 1, 0, 'C');
    $pdf->Cell(25, 7, convertir($v['tipo_documento']), 1, 0, 'C');
    $pdf->Cell(35, 7, convertir($v['serie_numero']), 1, 0, 'C');
    $pdf->Cell(28, 7, convertir($v['fecha_emision']), 1, 0, 'C');
    $pdf->Cell(70, 7, convertir(substr($v['cliente'], 0, 40)), 1, 0, 'L');
    $pdf->Cell(22, 7, number_format($v['total'], 2), 1, 0, 'R');
    $pdf->Cell(20, 7, $v['codmoneda'] == 'PEN' ? 'SOLES' : 'USD', 1, 0, 'C');
    
    // CORRECCIÓN AQUÍ - Mostrar el estado correctamente
    $estado_sunat = $v['estado_sunat'];
    // Si es NULL o vacío, mostrar como PENDIENTE
    if ($estado_sunat === null || $estado_sunat === '') {
        $estado = 'PENDIENTE';
    } 
    // Si es 1, '1', true, 'ACEPTADO', 'ACEPTADA', etc.
    elseif ($estado_sunat == '1' || $estado_sunat == 1 || 
            strtoupper($estado_sunat) == 'ACEPTADO' || 
            strtoupper($estado_sunat) == 'ACEPTADA') {
        $estado = 'ACEPTADO';
    } 
    // Si es 0, '0', false, 'RECHAZADO', 'ANULADO', etc.
    elseif ($estado_sunat == '0' || $estado_sunat == 0 ||
            strtoupper($estado_sunat) == 'RECHAZADO' ||
            strtoupper($estado_sunat) == 'ANULADO') {
        $estado = 'RECHAZADO';
    }
    // Cualquier otro valor
    else {
        $estado = 'PENDIENTE';
    }
    
    $pdf->Cell(42, 7, convertir($estado), 1, 1, 'C');
}

// Línea de total
$pdf->SetFont('Helvetica', 'B', 9);
$pdf->Cell(176, 7, 'TOTAL GENERAL', 1, 0, 'R');
$pdf->Cell(22, 7, number_format($suma_total, 2), 1, 0, 'R');
$pdf->Cell(20, 7, '', 1, 0, 'C');
$pdf->Cell(42, 7, '', 1, 1, 'C');

$pdf->Ln(8);
$pdf->SetFont('Helvetica', 'I', 8);
$pdf->Cell(0, 6, convertir('Reporte generado automáticamente desde el sistema de facturación.'), 0, 1, 'C');

ob_end_clean();
$pdf->Output('I', 'reporte_ventas.pdf');
exit;
?>