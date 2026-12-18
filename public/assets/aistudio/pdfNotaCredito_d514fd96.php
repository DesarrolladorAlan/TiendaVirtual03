<?php
// Limpiar cualquier salida previa
if (ob_get_level()) ob_end_clean();
ob_start();

// Librerías
require_once("fpdf/fpdf.php");
require_once("phpqrcode/qrlib.php");

// Clases de acceso a datos
require_once("ado/clsCliente.php");
require_once("ado/clsCompartido.php");
require_once("ado/clsNotaCredito.php");
require_once("ado/clsEmisor.php");
require_once("cantidad_en_letras.php");

// Función segura para convertir UTF-8 a ISO-8859-1 (elimina problemas de tildes)
function convertir($texto) {
    if ($texto === null) return '';
    return mb_convert_encoding($texto, 'ISO-8859-1', 'UTF-8');
}

// Obtener ID de la nota de crédito
$id = $_GET['id'] ?? 0;
if (!$id) die("ID no válido.");

$objNC = new clsNotaCredito();
$nota = $objNC->obtenerComprobanteId($id)->fetch(PDO::FETCH_NAMED);
if (!$nota) die("Nota de crédito no encontrada.");

$objCliente = new clsCliente();
$objCompartido = new clsCompartido();
$objEmisor = new clsEmisor();

$detalle = $objNC->obtenerDetalleNotaCredito($id);

$emisor = $objEmisor->obtenerEmisor($nota['idemisor'])->fetch(PDO::FETCH_NAMED);
$tipo_comprobante = $objCompartido->obtenerComprobante($nota['tipocomp'])->fetch(PDO::FETCH_NAMED);
$cliente = $objCliente->consultarClientePorCodigo($nota['codcliente'])->fetch(PDO::FETCH_NAMED);
$motivoRow = $objCompartido->getRegistroTablaParametrica('C', $nota['codmotivo'])->fetch(PDO::FETCH_NAMED);
$motivo = $motivoRow ? $motivoRow['descripcion'] : '';

// Crear PDF
$pdf = new FPDF('P', 'mm', 'A4');
$pdf->AddPage();
$pdf->SetAutoPageBreak(true, 15);
$pdf->SetFont('Helvetica', '', 8);

// =====================================================
// CABECERA (tamaños ajustados)
// =====================================================
// =====================================================
// LOGO ALLMEX (carpeta dist/img)
// =====================================================
$rutaLogo = '';
foreach (['LOGO.jpeg', 'LOGO.jpg', 'logo.jpeg', 'logo.jpg', 'LOGO.png', 'logo.png'] as $nombreLogo) {
    if (file_exists(__DIR__ . '/../dist/img/' . $nombreLogo)) {
        $rutaLogo = __DIR__ . '/../dist/img/' . $nombreLogo;
        break;
    }
}
if ($rutaLogo !== '') {
    $pdf->Image($rutaLogo, 10, 8, 24); // logo a la izquierda; el texto del emisor se desplaza a su derecha
}
$pdf->SetLeftMargin(36);
$pdf->SetY(10);
$pdf->SetX(36);

// --- LADO IZQUIERDO: Datos del emisor con fuente reducida ---
// Razón social (sin teléfono)
$pdf->SetFont('Helvetica', 'B', 8);
$pdf->MultiCell(80, 4, convertir($emisor['razon_social']), 0, 'L');
$pdf->SetY($pdf->GetY() - 1);

// Teléfono en línea aparte (fuente normal, tamaño 7)
$telefono = !empty($emisor['telefono']) ? $emisor['telefono'] : "952 043 948";
$pdf->SetFont('Helvetica', '', 7);
$pdf->MultiCell(80, 3, "Telf.: " . $telefono, 0, 'L');
$pdf->SetY($pdf->GetY() - 1);

// Giro del negocio (una sola línea con fuente 7)
$pdf->SetFont('Helvetica', '', 7);
$pdf->MultiCell(80, 4, convertir("VENTA DE ARTÍCULOS EN GENERAL AL POR MAYOR Y MENOR"), 0, 'L');
$pdf->SetY($pdf->GetY() - 1);

// Dirección completa (fuente 7)
$direccionCompleta = convertir($emisor['direccion']) . " - Lima - Lima - " . convertir("Lurín");
$pdf->MultiCell(80, 4, $direccionCompleta, 0, 'L');
$pdf->SetY($pdf->GetY() - 1);

// --- LADO DERECHO: RUC, título y número (sin cambios) ---
$pdf->SetLeftMargin(10);
$pdf->SetY(10);
$pdf->SetX(120);
$pdf->SetFont('Helvetica', 'B', 9);
$pdf->Cell(70, 5, "RUC " . $emisor['ruc'], 0, 1, 'R');

$pdf->SetX(120);
$pdf->SetFont('Helvetica', 'B', 10);
$pdf->Cell(70, 6, convertir("NOTA DE CRÉDITO ELECTRÓNICA"), 0, 1, 'R');

$pdf->SetX(120);
$pdf->SetFont('Helvetica', '', 9);
$pdf->Cell(70, 5, convertir('N° ' . $nota['serie'] . '-' . $nota['correlativo']), 0, 1, 'R');

$pdf->Ln(18); // Espacio reducido después de cabecera

// =====================================================
// DATOS DEL CLIENTE Y REFERENCIA
// =====================================================
$pdf->SetFont('Helvetica', 'B', 8);
$pdf->Cell(35, 6, convertir('Fecha Emisión:'), 0, 0);
$pdf->SetFont('Helvetica', '', 8);
$pdf->Cell(45, 6, convertir(date('d/m/Y', strtotime($nota['fecha_emision']))), 0, 0);
$pdf->SetFont('Helvetica', 'B', 8);
$pdf->Cell(30, 6, convertir('Moneda:'), 0, 0);
$pdf->SetFont('Helvetica', '', 8);
$pdf->Cell(0, 6, $nota['codmoneda'] == 'PEN' ? 'SOLES' : 'DÓLARES', 0, 1);

$pdf->SetFont('Helvetica', 'B', 8);
$pdf->Cell(35, 6, convertir('Nro. Documento:'), 0, 0);
$pdf->SetFont('Helvetica', '', 8);
$pdf->Cell(45, 6, $cliente['nrodoc'], 0, 0);
$pdf->SetFont('Helvetica', 'B', 8);
$pdf->Cell(30, 6, convertir('Doc. Referencia:'), 0, 0);
$pdf->SetFont('Helvetica', '', 8);
$pdf->Cell(0, 6, $nota['tipocomp_ref'] . ' ' . $nota['serie_ref'] . '-' . $nota['correlativo_ref'], 0, 1);

$pdf->SetFont('Helvetica', 'B', 8);
$pdf->Cell(30, 6, convertir('Cliente:'), 0, 0);
$pdf->SetFont('Helvetica', '', 8);
$pdf->MultiCell(0, 6, convertir($cliente['razon_social']), 0, 'L');

$pdf->SetFont('Helvetica', 'B', 8);
$pdf->Cell(30, 6, convertir('Dirección:'), 0, 0);
$pdf->SetFont('Helvetica', '', 8);
$pdf->MultiCell(0, 6, convertir($cliente['direccion']), 0, 'L');

$pdf->SetFont('Helvetica', 'B', 8);
$pdf->Cell(30, 6, convertir('Motivo:'), 0, 0);
$pdf->SetFont('Helvetica', '', 8);
$pdf->MultiCell(0, 6, convertir($motivo), 0, 'L');

$pdf->Ln(8);

// =====================================================
// TABLA DE PRODUCTOS
// =====================================================
$pdf->SetFont('Helvetica', 'B', 8);
$pdf->Cell(15, 7, convertir('Cant.'), 1, 0, 'C');
$pdf->Cell(105, 7, convertir('Descripción'), 1, 0, 'C');
$pdf->Cell(25, 7, convertir('V. Unit.'), 1, 0, 'C');
$pdf->Cell(30, 7, convertir('Subtotal'), 1, 1, 'C');

$pdf->SetFont('Helvetica', '', 7);
foreach ($detalle as $fila) {
    
    $pdf->Cell(15, 6, number_format($fila['cantidad'], 2), 1, 0, 'C');
    $pdf->Cell(105, 6, convertir(substr($fila['producto_nombre'], 0, 60)), 1, 0, 'L');
    $pdf->Cell(25, 6, number_format($fila['valor_unitario'], 2), 1, 0, 'R');
    $pdf->Cell(30, 6, number_format($fila['valor_total'], 2), 1, 1, 'R');
}

// Totales
$pdf->Ln(3);
$pdf->SetFont('Helvetica', 'B', 8);
$pdf->Cell(145, 6, convertir('OP. GRAVADAS'), 0, 0, 'R');
$pdf->Cell(30, 6, number_format($nota['op_gravadas'], 2), 1, 1, 'R');

$pdf->Cell(145, 6, convertir('OP. EXONERADAS'), 0, 0, 'R');
$pdf->Cell(30, 6, number_format($nota['op_exoneradas'], 2), 1, 1, 'R');

$pdf->Cell(145, 6, convertir('OP. INAFECTAS'), 0, 0, 'R');
$pdf->Cell(30, 6, number_format($nota['op_inafectas'], 2), 1, 1, 'R');

$pdf->Cell(145, 6, convertir('IGV 18%'), 0, 0, 'R');
$pdf->Cell(30, 6, number_format($nota['igv'], 2), 1, 1, 'R');

$pdf->SetFont('Helvetica', 'B', 9);
$pdf->Cell(145, 7, convertir('IMPORTE TOTAL'), 0, 0, 'R');
$pdf->Cell(30, 7, number_format($nota['total'], 2), 1, 1, 'R');

// Total en letras
$pdf->Ln(5);
$pdf->SetFont('Helvetica', '', 8);
$monedaTexto = ($nota['codmoneda'] == 'PEN') ? 'SOLES' : 'DÓLARES';
$total_letras = CantidadEnLetra(floatval($nota['total']), $monedaTexto);
$pdf->Cell(0, 6, convertir('SON: ' . $total_letras), 0, 1, 'C');

// =====================================================
// CÓDIGO QR (mismos datos que SUNAT)
// =====================================================
$ruc = $emisor['ruc'];
$tipo = $nota['tipocomp'];
$serie = $nota['serie'];
$correlativo = $nota['correlativo'];
$igv = $nota['igv'];
$total = $nota['total'];
$fecha = $nota['fecha_emision'];
$tipcl = $cliente['tipodoc'];
$nomcl = $cliente['nrodoc'];

$texto_qr = $ruc . '|' . $tipo . '|' . $serie . '|' . $correlativo . '|' . $igv . '|' . $total . '|' . $fecha . '|' . $tipcl . '|' . $nomcl . '|';
$nombre_qr = $ruc . '-' . $tipo . '-' . $serie . '-' . $correlativo . '.png';
$ruta_qr = sys_get_temp_dir() . '/' . $nombre_qr;

QRcode::png($texto_qr, $ruta_qr, QR_ECLEVEL_Q, 10, 2);
$pdf->Ln(10);
$pdf->Image($ruta_qr, $pdf->GetX() + 70, $pdf->GetY(), 30, 30);
unlink($ruta_qr);

$pdf->Ln(35);
$pdf->SetFont('Helvetica', 'I', 7);
$pdf->Cell(0, 5, convertir('Representación impresa de la Nota de Crédito electrónica'), 0, 1, 'C');
$pdf->Cell(0, 5, convertir('Este comprobante puede ser consultado con su clave SOL'), 0, 1, 'C');

// Salida del PDF
ob_end_clean();
$pdf->Output('I', $nombre_qr);
exit;
?>