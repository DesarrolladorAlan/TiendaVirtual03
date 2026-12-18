<?php
error_reporting(E_ALL);
ini_set('display_errors', 0);
ob_clean();
if (ob_get_level()) ob_end_clean();

define('FPDF_FONTPATH', 'font/');
require_once("fpdf/fpdf.php");
require_once("phpqrcode/qrlib.php");
require_once("ado/clsGuiaRemision.php");
require_once("ado/clsEmisor.php");

$id = $_GET['id'] ?? 0;
if (!$id) die("ID de guía no proporcionado.");

$objGuia = new clsGuiaRemision();
$objEmisor = new clsEmisor();

$guia = $objGuia->obtenerGuiaPorId($id);
if (!$guia) die("Guía no encontrada.");
$detalle = $objGuia->obtenerDetalle($id);
$emisor = $objEmisor->obtenerEmisor($guia['idemisor'])->fetch(PDO::FETCH_ASSOC);

function convertir($texto) {
    if ($texto === null) return '';
    return mb_convert_encoding($texto, 'ISO-8859-1', 'UTF-8');
}

$pdf = new FPDF('P', 'mm', 'A4');
$pdf->AddPage();
$pdf->SetAutoPageBreak(true, 10);
$pdf->SetFont('Arial', '', 10);

// --- CABECERA CON LOGO Y TEXTO ---
// Logo ALLMEX en dist/img (si no está, se usa el logo_empresa.jpg anterior)
$logoPath = '';
foreach (['LOGO.jpeg', 'LOGO.jpg', 'logo.jpeg', 'logo.jpg', 'LOGO.png', 'logo.png'] as $nombreLogo) {
    if (file_exists(__DIR__ . '/../dist/img/' . $nombreLogo)) {
        $logoPath = __DIR__ . '/../dist/img/' . $nombreLogo;
        break;
    }
}
if ($logoPath === '') {
    $logoPath = 'logo_empresa.jpg';
}
$logoWidth = 24;
$logoX = 10;
$logoY = 10;

if (file_exists($logoPath)) {
    $pdf->Image($logoPath, $logoX, $logoY, $logoWidth);
    $textX = $logoX + $logoWidth + 5;
} else {
    $textX = 10;
}
$textWidth = $pdf->GetPageWidth() - $textX - 10;

// Título
$pdf->SetY($logoY);
$pdf->SetX($textX);
$pdf->SetFont('Arial', 'B', 14);
$pdf->Cell($textWidth, 8, convertir('GUÍA DE REMISIÓN ELECTRÓNICA REMITENTE'), 0, 1, 'C');

// Razón social (fuente reducida)
$pdf->SetX($textX);
$pdf->SetFont('Arial', 'B', 8);
$pdf->Cell($textWidth, 5, convertir($emisor['razon_social']), 0, 1, 'C');

// RUC en línea separada
$pdf->SetX($textX);
$pdf->SetFont('Arial', '', 9);
$pdf->Cell($textWidth, 5, convertir('RUC N° ' . $emisor['ruc']), 0, 1, 'C');

// Número de guía
$pdf->SetX($textX);
$pdf->SetFont('Arial', 'B', 12);
$pdf->Cell($textWidth, 6, convertir('Nro. ' . $guia['serie'] . ' - ' . str_pad($guia['correlativo'], 8, '0', STR_PAD_LEFT)), 0, 1, 'C');

$pdf->Ln(4);

// --- RESTO DEL CONTENIDO ---
// Fecha y hora de emisión
$pdf->SetFont('Arial', 'B', 9);
$pdf->Cell(45, 6, convertir('Fecha y hora de emisión:'), 0, 0);
$pdf->SetFont('Arial', '', 9);
$fecha_hora = date('d/m/Y H:i:s', strtotime($guia['fecha_emision'] . ' ' . ($guia['hora_emision'] ?? '00:00:00')));
$pdf->Cell(0, 6, convertir($fecha_hora), 0, 1);

$pdf->SetFont('Arial', 'B', 9);
$pdf->Cell(45, 6, convertir('Fecha de inicio de traslado:'), 0, 0);
$pdf->SetFont('Arial', '', 9);
$pdf->Cell(0, 6, date('d/m/Y', strtotime($guia['fecha_traslado'])), 0, 1);

if (!empty($guia['fecha_entrega'])) {
    $pdf->SetFont('Arial', 'B', 9);
    $pdf->Cell(45, 6, convertir('Fecha de entrega al transportista:'), 0, 0);
    $pdf->SetFont('Arial', '', 9);
    $pdf->Cell(0, 6, date('d/m/Y', strtotime($guia['fecha_entrega'])), 0, 1);
}

$pdf->SetFont('Arial', 'B', 9);
$pdf->Cell(45, 6, convertir('Punto de partida:'), 0, 0);
$pdf->SetFont('Arial', '', 9);
$pdf->Cell(0, 6, convertir($guia['direccion_partida'] . ' - ' . $guia['ubigeo_partida']), 0, 1);

$pdf->SetFont('Arial', 'B', 9);
$pdf->Cell(45, 6, convertir('Motivo de traslado:'), 0, 0);
$pdf->SetFont('Arial', '', 9);
$pdf->Cell(0, 6, convertir($guia['descripcion_motivo']), 0, 1);

$pdf->SetFont('Arial', 'B', 9);
$pdf->Cell(45, 6, convertir('Punto de llegada:'), 0, 0);
$pdf->SetFont('Arial', '', 9);
$pdf->Cell(0, 6, convertir($guia['direccion_llegada'] . ' - ' . $guia['ubigeo_llegada']), 0, 1);

$pdf->SetFont('Arial', 'B', 9);
$pdf->Cell(45, 6, convertir('Destinatario:'), 0, 0);
$pdf->SetFont('Arial', '', 9);
$pdf->Cell(0, 6, convertir($guia['razon_social_destinatario'] . ' - RUC N° ' . $guia['ruc_destinatario']), 0, 1);

// Documentos relacionados
if (!empty($guia['doc_referencia_serie'])) {
    $pdf->SetFont('Arial', 'B', 9);
    $pdf->Cell(45, 6, convertir('Documentos relacionados:'), 0, 0);
    $pdf->SetFont('Arial', '', 9);
    $tipo_doc = '';
    if ($guia['doc_referencia_tipo'] == '01') $tipo_doc = 'Factura';
    elseif ($guia['doc_referencia_tipo'] == '03') $tipo_doc = 'Boleta';
    elseif ($guia['doc_referencia_tipo'] == '09') $tipo_doc = 'Guía de Remisión';
    $pdf->Cell(0, 6, convertir($tipo_doc . ' Nro. ' . $guia['doc_referencia_serie'] . ' - ' . $guia['doc_referencia_numero'] . ' - RUC N° ' . $emisor['ruc']), 0, 1);
}

$pdf->Ln(4);

// Tabla de bienes
$pdf->SetFont('Arial', 'B', 8);
$pdf->SetFillColor(220, 220, 220);
$pdf->Cell(12, 8, convertir('Nro.'), 1, 0, 'C', true);
$pdf->Cell(35, 8, convertir('Código'), 1, 0, 'C', true);
$pdf->Cell(80, 8, convertir('Descripción'), 1, 0, 'C', true);
$pdf->Cell(30, 8, convertir('Unidad'), 1, 0, 'C', true);
$pdf->Cell(28, 8, convertir('Cantidad'), 1, 1, 'C', true);

$pdf->SetFont('Arial', '', 7);
$itemNum = 1;
foreach ($detalle as $item) {
    $pdf->Cell(12, 6, $itemNum++, 1, 0, 'C');
    $pdf->Cell(35, 6, convertir($item['codigo_producto']), 1, 0, 'L');
    $pdf->Cell(80, 6, convertir(substr($item['descripcion'], 0, 45)), 1, 0, 'L');
    $pdf->Cell(30, 6, convertir($item['unidad']), 1, 0, 'C');
    $pdf->Cell(28, 6, number_format($item['cantidad'], 2), 1, 1, 'R');
}

$pdf->Ln(4);

// Peso y modalidad
$pdf->SetFont('Arial', 'B', 9);
$pdf->Cell(55, 6, convertir('Peso bruto total:'), 0, 0);
$pdf->SetFont('Arial', '', 9);
$pdf->Cell(0, 6, $guia['peso_total'] . ' ' . $guia['unidad_peso'], 0, 1);

$pdf->SetFont('Arial', 'B', 9);
$pdf->Cell(55, 6, convertir('Modalidad de traslado:'), 0, 0);
$pdf->SetFont('Arial', '', 9);
$modalidad_texto = ($guia['modalidad_transporte'] == '01') ? 'Público' : 'Privado';
$pdf->Cell(0, 6, convertir($modalidad_texto), 0, 1);

// Datos del transporte
if ($guia['modalidad_transporte'] == '01') {
    if (!empty($guia['transportista_ruc'])) {
        $pdf->SetFont('Arial', 'B', 9);
        $pdf->Cell(55, 6, convertir('Transportista RUC:'), 0, 0);
        $pdf->SetFont('Arial', '', 9);
        $pdf->Cell(0, 6, convertir($guia['transportista_ruc']), 0, 1);
        $pdf->SetFont('Arial', 'B', 9);
        $pdf->Cell(55, 6, convertir('Razón Social:'), 0, 0);
        $pdf->SetFont('Arial', '', 9);
        $pdf->Cell(0, 6, convertir($guia['transportista_razon_social']), 0, 1);
        if (!empty($guia['transportista_registro_mtc'])) {
            $pdf->SetFont('Arial', 'B', 9);
            $pdf->Cell(55, 6, convertir('Registro MTC:'), 0, 0);
            $pdf->SetFont('Arial', '', 9);
            $pdf->Cell(0, 6, convertir($guia['transportista_registro_mtc']), 0, 1);
        }
    }
} else {
    $pdf->SetFont('Arial', 'I', 8);
    $pdf->Cell(0, 5, convertir('Transporte privado (datos del vehículo y conductor)'), 0, 1);
}

// Vehículo y conductor
if (!empty($guia['vehiculo_placa'])) {
    $pdf->SetFont('Arial', 'B', 9);
    $pdf->Cell(55, 6, convertir('Placa del vehículo:'), 0, 0);
    $pdf->SetFont('Arial', '', 9);
    $pdf->Cell(0, 6, convertir($guia['vehiculo_placa']), 0, 1);
}
if (!empty($guia['vehiculo_placa_secundaria'])) {
    $pdf->SetFont('Arial', 'B', 9);
    $pdf->Cell(55, 6, convertir('Placa secundaria:'), 0, 0);
    $pdf->SetFont('Arial', '', 9);
    $pdf->Cell(0, 6, convertir($guia['vehiculo_placa_secundaria']), 0, 1);
}

if (!empty($guia['conductor_nro_doc'])) {
    $pdf->SetFont('Arial', 'B', 9);
    $pdf->Cell(55, 6, convertir('Conductor - Tipo Doc:'), 0, 0);
    $pdf->SetFont('Arial', '', 9);
    $tipoDoc = $guia['conductor_tipo_doc'] ?? '';
    $tipoDesc = '';
    if ($tipoDoc == '1') $tipoDesc = 'DNI';
    elseif ($tipoDoc == '4') $tipoDesc = 'C.E.';
    elseif ($tipoDoc == '6') $tipoDesc = 'RUC';
    $pdf->Cell(0, 6, convertir($tipoDesc . ' - ' . $guia['conductor_nro_doc']), 0, 1);
    $pdf->SetFont('Arial', 'B', 9);
    $pdf->Cell(55, 6, convertir('Nombre conductor:'), 0, 0);
    $pdf->SetFont('Arial', '', 9);
    $pdf->Cell(0, 6, convertir($guia['conductor_nombre']), 0, 1);
    if (!empty($guia['conductor_licencia'])) {
        $pdf->SetFont('Arial', 'B', 9);
        $pdf->Cell(55, 6, convertir('Licencia:'), 0, 0);
        $pdf->SetFont('Arial', '', 9);
        $pdf->Cell(0, 6, convertir($guia['conductor_licencia']), 0, 1);
    }
}

// Observaciones
if (!empty($guia['observaciones'])) {
    $pdf->Ln(2);
    $pdf->SetFont('Arial', 'B', 9);
    $pdf->Cell(0, 6, convertir('Observaciones:'), 0, 1);
    $pdf->SetFont('Arial', '', 9);
    $pdf->MultiCell(0, 5, convertir($guia['observaciones']));
}

// --- CÓDIGO QR CON MAYOR SEPARACIÓN ---
try {
    $texto_qr = $emisor['ruc'] . '|09|' . $guia['serie'] . '|' . str_pad($guia['correlativo'], 8, '0', STR_PAD_LEFT) . '|0.00|' . $guia['peso_total'] . '|' . $guia['fecha_emision'] . '|' . ($guia['tipodoc_destinatario'] ?? '6') . '|' . $guia['ruc_destinatario'] . '|';
    $nombre_qr = $emisor['ruc'] . '-09-' . $guia['serie'] . '-' . str_pad($guia['correlativo'], 8, '0', STR_PAD_LEFT) . '.PNG';
    QRcode::png($texto_qr, $nombre_qr, 'Q', 15, 0);
    
    $pdf->Ln(6); // separación previa
    $pdf->Image($nombre_qr, 80, $pdf->GetY(), 25, 25);
    $pdf->Ln(35); // ⬅ MUCHO MÁS ESPACIO para que el texto legal no se superponga
    
    if (file_exists($nombre_qr)) unlink($nombre_qr);
} catch (Exception $e) {
    $pdf->Ln(10);
    $pdf->SetFont('Arial', 'I', 8);
    $pdf->SetTextColor(255, 0, 0);
    $pdf->Cell(0, 5, convertir('Error al generar código QR: ' . $e->getMessage()), 0, 1, 'C');
    $pdf->SetTextColor(0, 0, 0);
}

// --- MENSAJE LEGAL (ahora con suficiente separación) ---
$pdf->SetFont('Arial', 'I', 8);
$pdf->Cell(0, 5, convertir('Esta es una representación impresa sin valor tributario de la Guía de Remisión Electrónica,'), 0, 1, 'C');
$pdf->Cell(0, 5, convertir('generada en el sistema de la SUNAT. Puede verificarla utilizando su clave SOL.'), 0, 1, 'C');
$pdf->Ln(6);

$nombreArchivo = $emisor['ruc'] . '-09-' . $guia['serie'] . '-' . str_pad($guia['correlativo'], 8, '0', STR_PAD_LEFT);
$pdf->Output('I', $nombreArchivo . '.PDF');
?>