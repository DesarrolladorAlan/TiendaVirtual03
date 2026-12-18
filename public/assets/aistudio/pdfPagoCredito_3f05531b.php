<?php
ob_clean();
if (ob_get_level()) ob_end_clean();
define('FPDF_FONTPATH', 'font/');
require_once("fpdf/fpdf.php");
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

// Obtener pago desde la tabla unificada 'pagos'
$sql = "SELECT * FROM pagos WHERE id = ? AND tipo_pago IN ('cuota_completa', 'amortizacion')";
$stmt = $db->prepare($sql);
$stmt->execute([$id_pago]);
$pago = $stmt->fetch(PDO::FETCH_ASSOC);
if (!$pago) die("Pago de crédito no encontrado.");

// Obtener crédito asociado
$sql_credito = "SELECT * FROM credito WHERE id = ?";
$stmt_credito = $db->prepare($sql_credito);
$stmt_credito->execute([$pago['id_credito']]);
$credito = $stmt_credito->fetch(PDO::FETCH_ASSOC);
if (!$credito) die("Crédito no encontrado.");

// Obtener datos del cliente desde la venta asociada
$sql_cliente = "SELECT c.razon_social, c.nrodoc, c.direccion
                FROM venta v
                INNER JOIN cliente c ON v.codcliente = c.id
                WHERE v.id = ?";
$stmt_cliente = $db->prepare($sql_cliente);
$stmt_cliente->execute([$credito['id_venta']]);
$cliente = $stmt_cliente->fetch(PDO::FETCH_ASSOC);
if (!$cliente) {
    $cliente = [
        'razon_social' => 'Cliente no registrado',
        'nrodoc' => 'S/D',
        'direccion' => ''
    ];
}

// Obtener información de cuota si aplica
$cuota_info = null;
if (!empty($pago['id_cuota_credito'])) {
    $sql_cuota = "SELECT numero, fecha_vencimiento, monto FROM cuota_credito WHERE id = ?";
    $stmt_cuota = $db->prepare($sql_cuota);
    $stmt_cuota->execute([$pago['id_cuota_credito']]);
    $cuota_info = $stmt_cuota->fetch(PDO::FETCH_ASSOC);
}

// Convertir fechas
$fecha_credito_formateada = date('d/m/Y', strtotime($credito['fecha_credito']));
$fecha_pago_formateada = date('d/m/Y', strtotime($pago['fecha_pago']));

// Reemplazar valores para usar en la función
$credito['fecha_credito'] = $fecha_credito_formateada;
$pago['fecha_pago'] = $fecha_pago_formateada;

// Crear PDF
$pdf = new FPDF('L', 'mm', 'A4');
$pdf->AddPage();
$pdf->SetAutoPageBreak(true, 10);
$pdf->SetFont('Helvetica', '', 10);

$logoPath = '';
if (file_exists(__DIR__ . '/logo.png')) $logoPath = __DIR__ . '/logo.png';
elseif (file_exists(__DIR__ . '/logo_empresa.jpg')) $logoPath = __DIR__ . '/logo_empresa.jpg';
elseif (file_exists(__DIR__ . '/logo.jpg')) $logoPath = __DIR__ . '/logo.jpg';

function dibujarRecibo($pdf, $tipo, $cliente, $credito, $pago, $cuota_info, $logoPath, $x_offset = 10) {
    $pdf->SetY(8);
    $pdf->SetX($x_offset);
    $ancho = 92;

    if (!empty($logoPath)) {
        $pdf->Image($logoPath, $x_offset + 2, 10, 12);
    }
    $pdf->SetY(14);
    $pdf->SetX($x_offset);
    $pdf->SetFont('Helvetica', 'B', 14);
    $pdf->Cell($ancho, 6, convertir($tipo), 0, 1, 'C');
    $pdf->SetFont('Helvetica', 'B', 11);
    $pdf->SetX($x_offset);
    $pdf->Cell($ancho, 5, convertir("Pago Crédito ID: " . $pago['id']), 0, 1, 'C');
    $pdf->Ln(1);

    // Cliente
    $pdf->SetFont('Helvetica', 'B', 11);
    $pdf->SetX($x_offset);
    $pdf->Cell(28, 5, convertir("Cliente:"), 0, 0);
    $pdf->SetFont('Helvetica', '', 11);
    $pdf->Cell($ancho - 28, 5, convertir(substr($cliente['razon_social'], 0, 35)), 0, 1);
    
    $pdf->SetX($x_offset);
    $pdf->SetFont('Helvetica', 'B', 11);
    $pdf->Cell(28, 5, convertir("Documento:"), 0, 0);
    $pdf->SetFont('Helvetica', '', 11);
    $pdf->Cell($ancho - 28, 5, $cliente['nrodoc'], 0, 1);
    
    $pdf->SetX($x_offset);
    $pdf->SetFont('Helvetica', 'B', 11);
    $pdf->Cell(28, 5, convertir("Dirección:"), 0, 0);
    $pdf->SetFont('Helvetica', '', 11);
    $dir = convertir($cliente['direccion']);
    if (strlen($dir) > 38) $dir = substr($dir, 0, 35) . '...';
    $pdf->Cell($ancho - 28, 5, $dir, 0, 1);
    $pdf->Ln(1);

    // Crédito
    $pdf->SetX($x_offset);
    $pdf->SetFont('Helvetica', 'B', 11);
    $pdf->Cell(28, 5, convertir("Fecha Crédito:"), 0, 0);
    $pdf->SetFont('Helvetica', '', 11);
    $pdf->Cell($ancho - 28, 5, convertir($credito['fecha_credito']), 0, 1);
    
    $pdf->SetX($x_offset);
    $pdf->Cell(28, 5, convertir("Monto Total:"), 0, 0);
    $pdf->Cell($ancho - 28, 5, "S/ " . number_format($credito['monto_total'], 2), 0, 1);
    
    $saldo_anterior = $credito['saldo_pendiente'] + $pago['monto'];
    $pdf->SetX($x_offset);
    $pdf->Cell(28, 5, convertir("Saldo Anterior:"), 0, 0);
    $pdf->Cell($ancho - 28, 5, "S/ " . number_format($saldo_anterior, 2), 0, 1);
    $pdf->Ln(1);

    // Detalle pago
    $pdf->SetX($x_offset);
    $pdf->SetFont('Helvetica', 'B', 12);
    $pdf->Cell($ancho, 6, convertir("Detalle del Pago"), 0, 1, 'C');
    $pdf->SetFont('Helvetica', '', 11);
    
    $pdf->SetX($x_offset);
    $pdf->Cell(28, 5, convertir("Fecha Pago:"), 0, 0);
    $pdf->Cell($ancho - 28, 5, convertir($pago['fecha_pago']), 0, 1);
    
    $pdf->SetX($x_offset);
    $pdf->Cell(28, 5, convertir("Monto Pagado:"), 0, 0);
    $pdf->Cell($ancho - 28, 5, "S/ " . number_format($pago['monto'], 2), 0, 1);
    
    if ($cuota_info && $pago['tipo_pago'] == 'cuota_completa') {
        $pdf->SetX($x_offset);
        $pdf->Cell(28, 5, convertir("Cuota N°:"), 0, 0);
        $pdf->Cell($ancho - 28, 5, $cuota_info['numero'], 0, 1);
    }
    
    $pdf->SetX($x_offset);
    $pdf->Cell(28, 5, convertir("Tipo:"), 0, 0);
    $tipo_texto = ($pago['tipo_pago'] == 'cuota_completa') ? 'Pago de Cuota' : 'Amortización';
    $pdf->Cell($ancho - 28, 5, $tipo_texto, 0, 1);
    
    if (!empty($pago['comprobante'])) {
        $pdf->SetX($x_offset);
        $pdf->Cell(28, 5, convertir("Comprobante:"), 0, 0);
        $pdf->Cell($ancho - 28, 5, convertir(substr($pago['comprobante'], 0, 22)), 0, 1);
    }
    if (!empty($pago['observacion'])) {
        $pdf->SetX($x_offset);
        $pdf->Cell(28, 5, convertir("Observación:"), 0, 0);
        $obs = convertir($pago['observacion']);
        if (strlen($obs) > 28) $obs = substr($obs, 0, 40) . '...';
        $pdf->Cell($ancho - 28, 5, $obs, 0, 1);
    }
    
    $pdf->Ln(1);
    $pdf->SetX($x_offset);
    $pdf->SetFont('Helvetica', 'B', 11);
    $pdf->Cell(28, 5, convertir("Nuevo Saldo:"), 0, 0);
    $pdf->SetFont('Helvetica', '', 11);
    $pdf->Cell($ancho - 28, 5, "S/ " . number_format($credito['saldo_pendiente'], 2), 0, 1);
    
    $pdf->Ln(1);
    $pdf->SetX($x_offset);
    $pdf->SetFont('Helvetica', 'I', 9);
    $total_letras = CantidadEnLetra(floatval($pago['monto']), 'SOLES');
    $pdf->Cell($ancho, 5, convertir("SON: " . substr($total_letras, 0, 40)), 0, 1, 'C');
    $pdf->Ln(1);
    $pdf->SetX($x_offset);
    $pdf->SetFont('Helvetica', 'I', 11);
    $pdf->Cell($ancho, 5, convertir("Gracias por su pago."), 0, 1, 'C');
    $pdf->Ln(6);
    $pdf->SetX($x_offset);
    $pdf->SetDrawColor(0,0,0);
    $pdf->SetLineWidth(0.2);
    $pdf->Line($x_offset + 15, $pdf->GetY(), $x_offset + $ancho - 15, $pdf->GetY());
    $pdf->Ln(4);
    $pdf->SetX($x_offset);
    $pdf->SetFont('Helvetica', 'B', 13);
    $pdf->Cell($ancho, 6, convertir("CLIENTE"), 0, 1, 'C');
    $pdf->Ln(3);
    $pdf->SetX($x_offset);
    $pdf->SetFont('Helvetica', 'I', 11);
    $pdf->Cell($ancho, 5, convertir("Gracias por su confianza!"), 0, 1, 'C');
}

$margen_izquierdo = 8;
$ancho_recibo = 92;
$separacion = 5;
for ($i = 0; $i < 3; $i++) {
    $tipo_copia = ($i == 0) ? "COPIA PARA LA EMPRESA" : (($i == 1) ? "COPIA PARA EL CLIENTE" : "COPIA ARCHIVO");
    $x_offset = $margen_izquierdo + $i * ($ancho_recibo + $separacion);
    dibujarRecibo($pdf, $tipo_copia, $cliente, $credito, $pago, $cuota_info, $logoPath, $x_offset);
    if ($i < 2) {
        $pdf->SetDrawColor(150,150,150);
        $pdf->SetLineWidth(0.2);
        $pdf->Line($x_offset + $ancho_recibo + $separacion/2, 12, $x_offset + $ancho_recibo + $separacion/2, $pdf->GetPageHeight() - 12);
    }
}

$pdf->Output('I', "pago_credito_" . $pago['id'] . ".pdf");
exit;
?>