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

// Obtener pago de la tabla unificada 'pagos'
$sql = "SELECT * FROM pagos WHERE id = ?";
$stmt = $db->prepare($sql);
$stmt->execute([$id_pago]);
$pago = $stmt->fetch(PDO::FETCH_ASSOC);
if (!$pago) die("Pago no encontrado.");

// Convertir fecha del pago a dd/mm/yyyy
if (!empty($pago['fecha_pago'])) {
    $pago['fecha_pago'] = date('d/m/Y', strtotime($pago['fecha_pago']));
}

// Obtener crédito
$sql_credito = "SELECT c.*, v.serie, v.correlativo
                FROM credito c
                INNER JOIN venta v ON c.id_venta = v.id
                WHERE c.id_venta = ?";
$stmt_credito = $db->prepare($sql_credito);
$stmt_credito->execute([$pago['id_venta']]);
$credito = $stmt_credito->fetch(PDO::FETCH_ASSOC);
if (!$credito) die("Crédito no encontrado.");

// Convertir fecha del crédito a dd/mm/yyyy
if (!empty($credito['fecha_credito'])) {
    $credito['fecha_credito'] = date('d/m/Y', strtotime($credito['fecha_credito']));
}

// Obtener cuotas
$sql_cuotas = "SELECT numero, fecha_vencimiento, monto, estado FROM cuota_credito WHERE id_credito = ? ORDER BY numero";
$stmt_cuotas = $db->prepare($sql_cuotas);
$stmt_cuotas->execute([$credito['id']]);
$cuotas = $stmt_cuotas->fetchAll(PDO::FETCH_ASSOC);

// Convertir fecha de vencimiento de cada cuota a dd/mm/yyyy
foreach ($cuotas as &$cuota) {
    if (!empty($cuota['fecha_vencimiento'])) {
        $cuota['fecha_vencimiento'] = date('d/m/Y', strtotime($cuota['fecha_vencimiento']));
    }
}
unset($cuota);

// Logo
$logoPath = '';
if (file_exists(__DIR__ . '/logo.png')) {
    $logoPath = __DIR__ . '/logo.png';
} elseif (file_exists(__DIR__ . '/logo_empresa.jpg')) {
    $logoPath = __DIR__ . '/logo_empresa.jpg';
} elseif (file_exists(__DIR__ . '/logo.jpg')) {
    $logoPath = __DIR__ . '/logo.jpg';
}

// Crear PDF en orientación horizontal
$pdf = new FPDF('L', 'mm', 'A4');
$pdf->AddPage();
$pdf->SetAutoPageBreak(true, 10);
$pdf->SetFont('Helvetica', '', 11);

// Función para dibujar un recibo con letra grande
function dibujarReciboCreditoInicial($pdf, $tipo, $pago, $credito, $cuotas, $logoPath, $x_offset = 10) {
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

    $pdf->SetFont('Helvetica', 'B', 12);
    $pdf->SetX($x_offset);
    $pdf->Cell($ancho, 6, convertir("Pago Inicial Crédito ID: " . $pago['id']), 0, 1, 'C');
    $pdf->Ln(2);

    // Datos del cliente
    $pdf->SetFont('Helvetica', 'B', 11);
    $pdf->SetX($x_offset);
    $pdf->Cell(28, 6, convertir("Cliente:"), 0, 0);
    $pdf->SetFont('Helvetica', '', 11);
    $pdf->Cell($ancho - 28, 6, convertir(substr($pago['cliente_nombre'], 0, 32)), 0, 1);

    $pdf->SetX($x_offset);
    $pdf->SetFont('Helvetica', 'B', 11);
    $pdf->Cell(28, 6, convertir("Documento:"), 0, 0);
    $pdf->SetFont('Helvetica', '', 11);
    $pdf->Cell($ancho - 28, 6, $pago['cliente_doc'], 0, 1);
    $pdf->Ln(2);

    // Datos del crédito
    $pdf->SetX($x_offset);
    $pdf->SetFont('Helvetica', 'B', 11);
    $pdf->Cell(30, 6, convertir("Fecha Crédito:"), 0, 0);
    $pdf->SetFont('Helvetica', '', 11);
    $pdf->Cell($ancho - 30, 6, convertir($credito['fecha_credito']), 0, 1);

    $pdf->SetX($x_offset);
    $pdf->Cell(30, 6, convertir("Monto Total:"), 0, 0);
    $pdf->Cell($ancho - 30, 6, "S/ " . number_format($credito['monto_total'], 2), 0, 1);

    $pdf->SetX($x_offset);
    $pdf->Cell(30, 6, convertir("Cuota Inicial:"), 0, 0);
    $pdf->Cell($ancho - 30, 6, "S/ " . number_format($credito['cuota_inicial'], 2), 0, 1);

    $pdf->SetX($x_offset);
    $pdf->Cell(30, 6, convertir("Saldo Pendiente:"), 0, 0);
    $pdf->Cell($ancho - 30, 6, "S/ " . number_format($credito['saldo_pendiente'], 2), 0, 1);

    $pdf->SetX($x_offset);
    $pdf->Cell(30, 6, convertir("N° Cuotas:"), 0, 0);
    $pdf->Cell($ancho - 30, 6, $credito['num_cuotas'] . " (" . $credito['frecuencia'] . ")", 0, 1);
    $pdf->Ln(2);

    // Detalle del pago
    $pdf->SetX($x_offset);
    $pdf->SetFont('Helvetica', 'B', 12);
    $pdf->Cell($ancho, 6, convertir("Detalle del Pago Inicial"), 0, 1, 'C');
    $pdf->SetFont('Helvetica', '', 11);
    $pdf->SetX($x_offset);
    $pdf->Cell(30, 6, convertir("Fecha Pago:"), 0, 0);
    $pdf->Cell($ancho - 30, 6, convertir($pago['fecha_pago']), 0, 1);
    $pdf->SetX($x_offset);
    $pdf->Cell(30, 6, convertir("Monto Pagado:"), 0, 0);
    $pdf->Cell($ancho - 30, 6, "S/ " . number_format($pago['monto'], 2), 0, 1);

    if (!empty($pago['comprobante'])) {
        $pdf->SetX($x_offset);
        $pdf->Cell(30, 6, convertir("Comprobante:"), 0, 0);
        $pdf->Cell($ancho - 30, 6, convertir(substr($pago['comprobante'], 0, 20)), 0, 1);
    }
    if (!empty($pago['observacion'])) {
        $pdf->SetX($x_offset);
        $pdf->Cell(30, 6, convertir("Observación:"), 0, 0);
        $obs = convertir($pago['observacion']);
        if (strlen($obs) > 24) $obs = substr($obs, 0, 40) . '...';
        $pdf->Cell($ancho - 30, 6, $obs, 0, 1);
    }

    $pdf->Ln(2);

    // Cronograma de cuotas
    $pdf->SetX($x_offset);
    $pdf->SetFont('Helvetica', 'B', 11);
    $pdf->Cell($ancho, 6, convertir("Cronograma de Cuotas"), 0, 1, 'C');

    // Encabezados de tabla
    $pdf->SetFont('Helvetica', 'B', 9);
    $pdf->SetX($x_offset);
    $pdf->Cell(8, 5, "N°", 1, 0, 'C');
    $pdf->Cell(35, 5, convertir("Fecha Vencimiento"), 1, 0, 'C');
    $pdf->Cell(22, 5, convertir("Monto"), 1, 0, 'C');
    $pdf->Cell(25, 5, convertir("Estado"), 1, 1, 'C');

    $pdf->SetFont('Helvetica', '', 9);
    $max_cuotas = 5;
    $total_cuotas = count($cuotas);
    for ($i = 0; $i < min($max_cuotas, $total_cuotas); $i++) {
        $c = $cuotas[$i];
        $pdf->SetX($x_offset);
        $pdf->Cell(8, 5, $c['numero'], 1, 0, 'C');
        $pdf->Cell(35, 5, convertir($c['fecha_vencimiento']), 1, 0, 'C');
        $pdf->Cell(22, 5, "S/ " . number_format($c['monto'], 2), 1, 0, 'R');
        $estado = ($c['estado'] == 'pagada') ? 'PAGADA' : (($c['estado'] == 'anulada') ? 'ANULADA' : 'PENDIENTE');
        $pdf->Cell(25, 5, $estado, 1, 1, 'C');
    }
    if ($total_cuotas > $max_cuotas) {
        $pdf->SetX($x_offset);
        $pdf->SetFont('Helvetica', 'I', 8);
        $pdf->Cell($ancho, 5, "... y " . ($total_cuotas - $max_cuotas) . " cuotas más", 0, 1, 'R');
    }

    $pdf->Ln(2);
    $pdf->SetX($x_offset);
    $pdf->SetFont('Helvetica', 'I', 9);
    $total_letras = CantidadEnLetra(floatval($pago['monto']), 'SOLES');
    $pdf->Cell($ancho, 5, convertir("SON: " . substr($total_letras, 0, 40)), 0, 1, 'C');
    $pdf->Ln(1);
    $pdf->SetX($x_offset);
    $pdf->SetFont('Helvetica', 'B', 10);
    $pdf->Cell($ancho, 5, convertir("IMPORTANTE : NO EXISTE DEVOLUCIÓN DE DINERO"), 0, 1, 'C');
    $pdf->Ln(8);
    $pdf->SetX($x_offset);
    $pdf->SetDrawColor(0,0,0);
    $pdf->SetLineWidth(0.2);
    $pdf->Line($x_offset + 15, $pdf->GetY(), $x_offset + $ancho - 15, $pdf->GetY());
    $pdf->Ln(5);
    $pdf->SetX($x_offset);
    $pdf->SetFont('Helvetica', 'B', 13);
    $pdf->Cell($ancho, 6, convertir("CLIENTE"), 0, 1, 'C');
    $pdf->Ln(3);
    $pdf->SetX($x_offset);
    $pdf->SetFont('Helvetica', 'I', 11);
    $pdf->Cell($ancho, 5, convertir("Gracias por su pago."), 0, 1, 'C');
}

// Configurar tres columnas
$margen_izquierdo = 8;
$ancho_recibo = 92;
$separacion = 5;
for ($i = 0; $i < 3; $i++) {
    $tipo_copia = ($i == 0) ? "COPIA PARA LA EMPRESA" : (($i == 1) ? "COPIA PARA EL CLIENTE" : "COPIA ARCHIVO");
    $x_offset = $margen_izquierdo + $i * ($ancho_recibo + $separacion);
    dibujarReciboCreditoInicial($pdf, $tipo_copia, $pago, $credito, $cuotas, $logoPath, $x_offset);
    if ($i < 2) {
        $pdf->SetDrawColor(150,150,150);
        $pdf->SetLineWidth(0.2);
        $pdf->Line($x_offset + $ancho_recibo + $separacion/2, 12, $x_offset + $ancho_recibo + $separacion/2, $pdf->GetPageHeight() - 12);
    }
}

$nombreArchivo = "credito_inicial_" . $pago['id'] . ".pdf";
$pdf->Output('I', $nombreArchivo);
exit;
?>