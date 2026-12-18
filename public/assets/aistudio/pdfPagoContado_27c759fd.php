<?php
ob_clean();
if (ob_get_level()) ob_end_clean();
define('FPDF_FONTPATH', 'font/');
require_once("fpdf/fpdf.php");
require_once("ado/clsVenta.php");
require_once("ado/clsCompartido.php");
require_once("cantidad_en_letras.php");

function convertir($texto) {
    if ($texto === null) return '';
    return mb_convert_encoding($texto, 'ISO-8859-1', 'UTF-8');
}

$id_pago = $_GET['id'] ?? 0;
if (!$id_pago) die("ID de pago no válido.");

$objComp = new clsCompartido();
$db = $objComp->getConexion();
$sql = "SELECT * FROM pagos WHERE id = ?";
$stmt = $db->prepare($sql);
$stmt->execute([$id_pago]);
$pago = $stmt->fetch(PDO::FETCH_ASSOC);
if (!$pago) die("Pago no encontrado.");

$objVenta = new clsVenta();
$venta = $objVenta->obtenerVentaPorId($pago['id_venta']);
if (!$venta) die("Venta no encontrada.");

$cliente_nombre = $pago['cliente_nombre'];
$cliente_doc = $pago['cliente_doc'];
$monto = $pago['monto'];
$fecha_pago = $pago['fecha_pago'];
// Convertir fecha de YYYY-MM-DD a DD/MM/YYYY
$fecha_pago_formateada = date('d/m/Y', strtotime($fecha_pago));
$comprobante = $pago['comprobante'];
$observacion = $pago['observacion'];

// Crear PDF en orientación horizontal
$pdf = new FPDF('L', 'mm', 'A4');
$pdf->AddPage();
$pdf->SetAutoPageBreak(true, 10);
$pdf->SetFont('Helvetica', '', 12); // Fuente base duplicada (6->12)

$logoPath = ''; // Opcional

function dibujarReciboContado($pdf, $tipo, $cliente_nombre, $cliente_doc, $monto, $fecha_pago, $comprobante, $observacion, $venta, $logoPath, $id_pago, $x_offset = 10) {
    $pdf->SetY(10);
    $pdf->SetX($x_offset);
    $ancho = 92;

    if (!empty($logoPath)) {
        $pdf->Image($logoPath, $x_offset + 2, 12, 12);
    }
    $pdf->SetY(16);
    $pdf->SetX($x_offset);
    $pdf->SetFont('Helvetica', 'B', 14);
    $pdf->Cell($ancho, 8, convertir($tipo), 0, 1, 'C');
    $pdf->SetFont('Helvetica', 'B', 12);
    $pdf->SetX($x_offset);
    $pdf->Cell($ancho, 8, convertir("Pago Contado ID: " . $id_pago), 0, 1, 'C');
    $pdf->Ln(2);

    // Cliente
    $pdf->SetFont('Helvetica', 'B', 11);
    $pdf->SetX($x_offset);
    $pdf->Cell(20, 8, convertir("Cliente:"), 0, 0);
    $pdf->SetFont('Helvetica', '', 10);
    $pdf->Cell($ancho - 20, 8, convertir(substr($cliente_nombre, 0, 40)), 0, 1);
    
    $pdf->SetX($x_offset);
    $pdf->SetFont('Helvetica', 'B', 11);
    $pdf->Cell(20, 8, convertir("Documento:"), 0, 0);
    $pdf->SetFont('Helvetica', '', 11);
    $pdf->Cell($ancho - 20, 8, '     ' . $cliente_doc, 0, 1);
    $pdf->Ln(2);

    // Venta
    $pdf->SetX($x_offset);
    $pdf->SetFont('Helvetica', 'B', 11);
    $pdf->Cell(20, 8, convertir("Comprobante Venta:"), 0, 0);
    $pdf->SetFont('Helvetica', '', 11);
    $comprobante_venta = $venta['serie'] . '-' . $venta['correlativo'];
    $pdf->Cell($ancho - 20, 8, '                 ' . convertir($comprobante_venta), 0, 1);
    
    $pdf->SetX($x_offset);
    $pdf->Cell(20, 8, convertir("Monto Total Venta:"), 0, 0);
    $pdf->Cell($ancho - 20, 8, '             ' . "S/ " . number_format($venta['total'], 2), 0, 1);
    $pdf->Ln(2);

    // Detalle pago
    $pdf->SetX($x_offset);
    $pdf->SetFont('Helvetica', 'B', 12);
    $pdf->Cell($ancho, 8, convertir("Detalle del Pago"), 0, 1, 'C');
    $pdf->SetFont('Helvetica', '', 11);
    
    $pdf->SetX($x_offset);
    $pdf->Cell(20, 8, convertir("Fecha:"), 0, 0);
    // Usar la fecha formateada
    $pdf->Cell($ancho - 20, 8, '' . convertir($fecha_pago), 0, 1);
    
    $pdf->SetX($x_offset);
    $pdf->Cell(20, 8, convertir("Monto Pagado:"), 0, 0);
    $pdf->Cell($ancho - 20, 8, '        ' . "S/ " . number_format($monto, 2), 0, 1);
    
    if (!empty($comprobante)) {
        $pdf->SetX($x_offset);
        $pdf->Cell(20, 8, convertir("Comprobante:"), 0, 0);
        $pdf->Cell($ancho - 20, 8, '     ' . convertir(substr($comprobante, 0, 14)), 0, 1);
    }
    if (!empty($observacion)) {
        $pdf->SetX($x_offset);
        $pdf->Cell(20, 8, convertir("Observación:"), 0, 0);
        $obs = convertir($observacion);
        if (strlen($obs) > 16) $obs = substr($obs, 0, 14) . '...';
        $pdf->Cell($ancho - 20, 8, '     ' . $obs, 0, 1);
    }

    $pdf->Ln(2);
    $pdf->SetX($x_offset);
    $pdf->SetFont('Helvetica', 'I', 8);
    $total_letras = CantidadEnLetra(floatval($monto), 'SOLES');
    $pdf->Cell($ancho, 5, convertir("SON: " . substr($total_letras, 0, 40)), 0, 1, 'C');
    $pdf->Ln(2);
    $pdf->SetX($x_offset);
    $pdf->SetFont('Helvetica', 'B', 10);
    $pdf->Cell($ancho, 6, convertir("IMPORTANTE: NO EXISTE DEVOLUCIÓN DE DINERO"), 0, 1, 'C');
    $pdf->Ln(10);
    $pdf->SetX($x_offset);
    $pdf->SetDrawColor(0,0,0);
    $pdf->SetLineWidth(0.2);
    $pdf->Line($x_offset + 15, $pdf->GetY(), $x_offset + $ancho - 15, $pdf->GetY());
    $pdf->Ln(6);
    $pdf->SetX($x_offset);
    $pdf->SetFont('Helvetica', 'B', 12);
    $pdf->Cell($ancho, 8, convertir("CLIENTE"), 0, 1, 'C');
    $pdf->Ln(4);
    $pdf->SetX($x_offset);
    $pdf->SetFont('Helvetica', 'I', 11);
    $pdf->Cell($ancho, 6, convertir("Gracias por su compra!"), 0, 1, 'C');
}

// Configurar tres columnas
$margen_izquierdo = 8;
$ancho_recibo = 92;
$separacion = 5;
for ($i = 0; $i < 3; $i++) {
    $tipo_copia = ($i == 0) ? "COPIA PARA LA EMPRESA" : (($i == 1) ? "COPIA PARA EL CLIENTE" : "COPIA ARCHIVO");
    $x_offset = $margen_izquierdo + $i * ($ancho_recibo + $separacion);
    dibujarReciboContado($pdf, $tipo_copia, $cliente_nombre, $cliente_doc, $monto, $fecha_pago_formateada, $comprobante, $observacion, $venta, $logoPath, $id_pago, $x_offset);
    if ($i < 2) {
        $pdf->SetDrawColor(150,150,150);
        $pdf->SetLineWidth(0.2);
        $pdf->Line($x_offset + $ancho_recibo + $separacion/2, 15, $x_offset + $ancho_recibo + $separacion/2, $pdf->GetPageHeight() - 15);
    }
}

$pdf->Output('I', "pago_contado_$id_pago.pdf");
exit;
?>