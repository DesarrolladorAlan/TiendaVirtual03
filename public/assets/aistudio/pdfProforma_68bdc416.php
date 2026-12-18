<?php
// pdfProforma.php
if (ob_get_level()) ob_end_clean();
ob_start();

require_once("fpdf/fpdf.php");
require_once("ado/clsCliente.php");
require_once("ado/clsCompartido.php");
require_once("ado/clsVenta.php");
require_once("ado/clsEmisor.php");
require_once("cantidad_en_letras.php");

function convertir($texto) {
    if ($texto === null) return '';
    return mb_convert_encoding($texto, 'ISO-8859-1', 'UTF-8');
}

$id = $_GET['id'] ?? 0;
if (!$id) die("ID no válido.");

$objVenta = new clsVenta();
$venta = $objVenta->obtenerVentaPorId($id);

if (!$venta) {
    die("Proforma no encontrada en la tabla venta (ID: $id).");
}

// 🔥 Cargar explícitamente los campos de entrega y pago que puedan faltar en obtenerVentaPorId
$dbAux = (new clsCompartido())->getConexion();
$stAux = $dbAux->prepare("SELECT entrega_tipo, entrega_local_id, entrega_detalle, pago_verificado FROM venta WHERE id = ?");
$stAux->execute([$id]);
$extraVenta = $stAux->fetch(PDO::FETCH_ASSOC) ?: [];
$venta['entrega_tipo']      = $venta['entrega_tipo']      ?? ($extraVenta['entrega_tipo'] ?? null);
$venta['entrega_local_id']  = $venta['entrega_local_id']  ?? ($extraVenta['entrega_local_id'] ?? null);
$venta['entrega_detalle']   = $venta['entrega_detalle']   ?? ($extraVenta['entrega_detalle'] ?? null);
$venta['pago_verificado']   = $venta['pago_verificado']   ?? ($extraVenta['pago_verificado'] ?? 0);

$objCliente = new clsCliente();
$objCompartido = new clsCompartido();
$objEmisor = new clsEmisor();

$db = $objCompartido->getConexion();

// 1. Intentamos buscar el detalle por el ID de la venta
$sqlDetalle = "SELECT d.*, p.nombre as producto_nombre 
               FROM detalle d 
               LEFT JOIN producto p ON d.idproducto = p.codigo 
               WHERE d.idventa = ?";
$stmt = $db->prepare($sqlDetalle);
$stmt->execute([$id]);
$detalle = $stmt->fetchAll(PDO::FETCH_ASSOC);

// 2. Si no encuentra nada, buscamos por serie y correlativo (por si el ID no coincide)
if (count($detalle) == 0) {
    $sqlDetalle2 = "SELECT d.*, p.nombre as producto_nombre 
                    FROM detalle d 
                    INNER JOIN venta v ON d.idventa = v.id
                    LEFT JOIN producto p ON d.idproducto = p.codigo 
                    WHERE v.serie = ? AND v.correlativo = ?";
    $stmt2 = $db->prepare($sqlDetalle2);
    $stmt2->execute([$venta['serie'], $venta['correlativo']]);
    $detalle = $stmt2->fetchAll(PDO::FETCH_ASSOC);
}

// 🚨 DIAGNÓSTICO: Si la tabla sigue vacía, esto nos dirá qué está pasando
if (count($detalle) == 0) {
    echo "<h3>DEBUG: No se encontraron productos para esta proforma.</h3>";
    echo "<p>ID de Venta solicitado: <strong>$id</strong></p>";
    echo "<p>Serie y Correlativo en la BD: <strong>" . $venta['serie'] . "-" . $venta['correlativo'] . "</strong></p>";
    
    // Veamos qué hay realmente en la tabla detalle para este ID
    $stmtDebug = $db->prepare("SELECT * FROM detalle WHERE idventa = ?");
    $stmtDebug->execute([$id]);
    $debugDetalle = $stmtDebug->fetchAll(PDO::FETCH_ASSOC);
    
    if (count($debugDetalle) > 0) {
        echo "<p>¡Atención! Hay filas en 'detalle', pero falló el LEFT JOIN con 'producto'. Revisa la colación.</p>";
        echo "<pre>"; print_r($debugDetalle); echo "</pre>";
    } else {
        echo "<p>La tabla 'detalle' está completamente vacía para este ID de venta.</p>";
    }
    exit; // Detenemos la ejecución aquí para que veas el mensaje
}

$emisor = $objEmisor->obtenerEmisor($venta['idemisor'])->fetch(PDO::FETCH_NAMED);
$cliente = $objCliente->consultarClientePorCodigo($venta['codcliente'])->fetch(PDO::FETCH_NAMED);

// Crear PDF
$pdf = new FPDF('P', 'mm', 'A4');
$pdf->AddPage();
$pdf->SetAutoPageBreak(true, 15);
$pdf->SetFont('Helvetica', '', 8);

// =====================================================
// CABECERA
// =====================================================
// LOGO ALLMEX (carpeta dist/img)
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

$telefono = !empty($emisor['telefono']) ? $emisor['telefono'] : "952 043 948";
$pdf->SetFont('Helvetica', 'B', 9);
$pdf->MultiCell(80, 5, convertir($emisor['razon_social']), 0, 'L');
$pdf->SetY($pdf->GetY() - 1);
$pdf->SetFont('Helvetica', '', 8);
$pdf->MultiCell(80, 5, 'Telf.: ' . $telefono, 0, 'L');
$pdf->SetY($pdf->GetY() - 1);

$pdf->SetFont('Helvetica', '', 8);
$pdf->MultiCell(80, 5, convertir("VENTA DE ARTÍCULOS EN GENERAL AL POR MAYOR Y MENOR"), 0, 'L');
$pdf->SetY($pdf->GetY() - 1);

$direccionCompleta = convertir($emisor['direccion']) . " - Lima - Lima - " . convertir("Lurín");
$pdf->MultiCell(80, 5, $direccionCompleta, 0, 'L');
$pdf->SetY($pdf->GetY() - 1);

$pdf->SetLeftMargin(10);
$pdf->SetY(10);
$pdf->SetX(120);
$pdf->SetFont('Helvetica', 'B', 9);
$pdf->Cell(70, 5, "RUC " . $emisor['ruc'], 0, 1, 'R');
$pdf->SetX(120);
$pdf->SetFont('Helvetica', 'B', 10);
$pdf->Cell(70, 6, convertir("PROFORMA"), 0, 1, 'R');
$pdf->SetX(120);
$pdf->SetFont('Helvetica', '', 9);
$pdf->Cell(70, 5, convertir('N° ' . $venta['serie'] . '-' . $venta['correlativo']), 0, 1, 'R');

$pdf->Ln(20);

// =====================================================
// DATOS DEL CLIENTE
// =====================================================
$pdf->SetFont('Helvetica', 'B', 8);
$pdf->Cell(35, 6, convertir('Fecha Emisión:'), 0, 0);
$pdf->SetFont('Helvetica', '', 8);
$pdf->Cell(45, 6, convertir($venta['fecha_emision']), 0, 0);
$pdf->SetFont('Helvetica', 'B', 8);
$pdf->Cell(30, 6, convertir('Tipo Moneda:'), 0, 0);
$pdf->SetFont('Helvetica', '', 8);
$pdf->Cell(0, 6, $venta['codmoneda'] == 'PEN' ? 'SOLES' : 'DÓLARES', 0, 1);

$pdf->SetFont('Helvetica', 'B', 8);
$pdf->Cell(35, 6, convertir('Nro. Documento:'), 0, 0);
$pdf->SetFont('Helvetica', '', 8);
$pdf->Cell(45, 6, $cliente['nrodoc'], 0, 0);
$pdf->SetFont('Helvetica', 'B', 8);
$pdf->Cell(30, 6, convertir('Forma de Pago:'), 0, 0);
$pdf->SetFont('Helvetica', '', 8);
$pdf->Cell(0, 6, convertir($venta['forma_pago']), 0, 1);

// =====================================================
// DETALLE DE PAGO Y LUGAR DE ENTREGA
// =====================================================
$formasPago = [];
$entregaTxt = '';
$tipoEntregaTxt = '';
try {
    // Formas de pago registradas
    $stFp = $db->prepare("SELECT forma, monto, nro_operacion, archivo, archivo_nombre
                          FROM venta_formas_pago
                          WHERE venta_id = ?
                          ORDER BY id");
    $stFp->execute([$id]);
    $formasPago = $stFp->fetchAll(PDO::FETCH_ASSOC);

    // Lugar de entrega
    $tipoEnt = $venta['entrega_tipo'] ?? null;
    if ($tipoEnt === 'DELIVERY') {
        $tipoEntregaTxt = 'DELIVERY';
        $entregaTxt = trim((string)($venta['entrega_detalle'] ?? ''));
        if ($entregaTxt === '') $entregaTxt = 'Dirección no especificada';
    } elseif ($tipoEnt === 'LOCAL' && !empty($venta['entrega_local_id'])) {
        $tipoEntregaTxt = 'RECOJO EN LOCAL';
        $stLe = $db->prepare("SELECT nombre, direccion FROM locales WHERE id = ?");
        $stLe->execute([$venta['entrega_local_id']]);
        $locRow = $stLe->fetch(PDO::FETCH_ASSOC);
        if ($locRow) {
            $entregaTxt = $locRow['nombre'];
            if (!empty($locRow['direccion'])) $entregaTxt .= ' — ' . $locRow['direccion'];
        }
    } elseif ($tipoEnt === 'LOCAL') {
        $tipoEntregaTxt = 'RECOJO EN LOCAL';
        $entregaTxt = 'Local no especificado';
    }
} catch (Exception $e) {
    // si aún no existen las tablas nuevas, seguimos sin mostrar el bloque
}

// Si no hay formas de pago registradas en venta_formas_pago,
// caemos al campo forma_pago de la venta (Contado / Crédito)
if (count($formasPago) === 0 && !empty($venta['forma_pago'])) {
    $formasPago[] = [
        'forma' => $venta['forma_pago'],
        'monto' => $venta['total'],
        'nro_operacion' => null,
        'archivo' => null,
        'archivo_nombre' => null,
    ];
}

$totalPagado = 0;
foreach ($formasPago as $fp) { $totalPagado += (float)$fp['monto']; }
$saldo = round((float)$venta['total'] - $totalPagado, 2);

// =====================================================
// SECCIÓN: FORMAS DE PAGO Y LUGAR DE ENTREGA
// =====================================================
$mostrarPago    = count($formasPago) > 0;
$mostrarEntrega = ($tipoEntregaTxt !== '');

if ($mostrarPago || $mostrarEntrega) {
    $pdf->Ln(2);
    $anchoTotal = 190; // A4 con márgenes 10mm
    $pdf->SetDrawColor(200, 200, 200);
    $pdf->SetFillColor(240, 244, 248);

    // Título de la sección
    $pdf->SetFont('Helvetica', 'B', 9);
    $pdf->Cell($anchoTotal, 6, convertir('INFORMACIÓN DE PAGO Y ENTREGA'), 0, 1, 'L', false);
    $pdf->SetDrawColor(200, 200, 200);
    $pdf->Line($pdf->GetX(), $pdf->GetY(), $pdf->GetX() + $anchoTotal, $pdf->GetY());
    $pdf->Ln(2);

    // --- Formas de pago ---
    if ($mostrarPago) {
        $pdf->SetFont('Helvetica', 'B', 8);
        $pdf->SetFillColor(230, 240, 255);
        $pdf->Cell(60, 6, convertir('  Forma de Pago'), 1, 0, 'L', true);
        $pdf->Cell(35, 6, convertir('Monto'), 1, 0, 'C', true);
        $pdf->Cell(50, 6, convertir('N.° Operación'), 1, 0, 'C', true);
        $pdf->Cell(45, 6, convertir('Comprobante adjunto'), 1, 1, 'C', true);

        $pdf->SetFont('Helvetica', '', 8);
        foreach ($formasPago as $fp) {
            $forma = $fp['forma'] ?? '—';
            $monto = number_format((float)($fp['monto'] ?? 0), 2);
            $op    = !empty($fp['nro_operacion']) ? $fp['nro_operacion'] : '—';
            $adj   = !empty($fp['archivo']) ? 'Sí adjunto' : '—';

            $pdf->Cell(60, 5, convertir('  ' . $forma), 1, 0, 'L');
            $pdf->Cell(35, 5, 'S/ ' . $monto, 1, 0, 'R');
            $pdf->Cell(50, 5, convertir($op), 1, 0, 'C');
            $pdf->Cell(45, 5, convertir($adj), 1, 1, 'C');
        }

        // Total pagado / saldo
        $pdf->SetFont('Helvetica', 'B', 8);
        $pdf->Cell(60, 5, convertir('  Total pagado'), 1, 0, 'L');
        $pdf->Cell(35, 5, 'S/ ' . number_format($totalPagado, 2), 1, 0, 'R');
        $pdf->Cell(50, 5, '', 1, 0, 'C');
        $pdf->Cell(45, 5, '', 1, 1, 'C');

        if (abs($saldo) > 0.01) {
            $pdf->SetFont('Helvetica', 'B', 8);
            $pdf->SetTextColor(200, 0, 0);
            $pdf->Cell(60, 5, convertir('  Saldo pendiente'), 1, 0, 'L');
            $pdf->Cell(35, 5, 'S/ ' . number_format($saldo, 2), 1, 0, 'R');
            $pdf->Cell(95, 5, '', 1, 1, 'C');
            $pdf->SetTextColor(0, 0, 0);
        }
        $pdf->Ln(3);
    }

    // --- Lugar de entrega ---
    if ($mostrarEntrega) {
        $pdf->SetFont('Helvetica', 'B', 8);
        $pdf->SetFillColor(230, 240, 255);
        $pdf->Cell(60, 6, convertir('  ' . $tipoEntregaTxt), 1, 0, 'L', true);
        $pdf->SetFont('Helvetica', '', 8);
        $pdf->MultiCell(130, 6, convertir($entregaTxt), 1, 'L');
    }

    $pdf->Ln(3);
}

// =====================================================
// DATOS DEL CLIENTE (Nombre y Dirección)
// =====================================================
$pdf->SetFont('Helvetica', 'B', 8);
$pdf->Cell(30, 6, convertir('Cliente:'), 0, 0);
$pdf->SetFont('Helvetica', '', 8);
$pdf->MultiCell(0, 6, convertir($cliente['razon_social']), 0, 'L');
$pdf->SetFont('Helvetica', 'B', 8);
$pdf->Cell(30, 6, convertir('Dirección:'), 0, 0);
$pdf->SetFont('Helvetica', '', 8);
$pdf->MultiCell(0, 6, convertir($cliente['direccion']), 0, 'L');

$pdf->Ln(8);

// =====================================================
// TABLA DE PRODUCTOS
// =====================================================
$pdf->SetFont('Helvetica', 'B', 8);
$pdf->Cell(15, 7, convertir('Cant.'), 1, 0, 'C');
$pdf->Cell(105, 7, convertir('Descripción'), 1, 0, 'C');
$pdf->Cell(25, 7, convertir('Precio Unit.'), 1, 0, 'C');
$pdf->Cell(30, 7, convertir('Importe'), 1, 1, 'C');

$pdf->SetFont('Helvetica', '', 7);

foreach ($detalle as $fila) {
    
    $cant = isset($fila['cantidad']) ? $fila['cantidad'] : 0;
    
    // Si el nombre es nulo, mostramos el ID
    $nombreProd = isset($fila['producto_nombre']) && $fila['producto_nombre'] !== null 
                  ? $fila['producto_nombre'] 
                  : 'Producto Código: ' . $fila['idproducto'];
                  
    $precioUnit = isset($fila['precio_unitario']) ? $fila['precio_unitario'] : 0;
    $importe = isset($fila['importe_total']) ? $fila['importe_total'] : 0;

    $pdf->Cell(15, 6, number_format($cant, 2), 1, 0, 'C');
    $pdf->Cell(105, 6, convertir(substr($nombreProd, 0, 60)), 1, 0, 'L');
    $pdf->Cell(25, 6, number_format($precioUnit, 2), 1, 0, 'R');
    $pdf->Cell(30, 6, number_format($importe, 2), 1, 1, 'R');
}

// Totales
$pdf->Ln(3);
$pdf->SetFont('Helvetica', 'B', 8);
$pdf->Cell(145, 6, convertir('OP. GRAVADAS'), 0, 0, 'R');
$pdf->Cell(30, 6, number_format($venta['op_gravadas'], 2), 1, 1, 'R');

$pdf->Cell(145, 6, convertir('OP. EXONERADAS'), 0, 0, 'R');
$pdf->Cell(30, 6, number_format($venta['op_exoneradas'], 2), 1, 1, 'R');

$pdf->Cell(145, 6, convertir('OP. INAFECTAS'), 0, 0, 'R');
$pdf->Cell(30, 6, number_format($venta['op_inafectas'], 2), 1, 1, 'R');

$pdf->Cell(145, 6, convertir('IGV 18%'), 0, 0, 'R');
$pdf->Cell(30, 6, number_format($venta['igv'], 2), 1, 1, 'R');

$pdf->SetFont('Helvetica', 'B', 9);
$pdf->Cell(145, 7, convertir('TOTAL'), 0, 0, 'R');
$pdf->Cell(30, 7, number_format($venta['total'], 2), 1, 1, 'R');

// Total en letras
$pdf->Ln(5);
$pdf->SetFont('Helvetica', '', 8);
$monedaTexto = ($venta['codmoneda'] == 'PEN') ? 'SOLES' : 'DÓLARES';
$total_letras = CantidadEnLetra(floatval($venta['total']), $monedaTexto);
$pdf->Cell(0, 6, convertir('SON: ' . $total_letras), 0, 1, 'C');

// Mensaje informativo
$pdf->Ln(10);
$pdf->SetFont('Helvetica', 'I', 8);
$pdf->Cell(0, 5, convertir('IMPORTANTE: Este documento es una PROFORMA y no tiene validez fiscal.'), 0, 1, 'C');
$pdf->Cell(0, 5, convertir('No representa un comprobante de pago ni autoriza el traslado de mercadería.'), 0, 1, 'C');
$pdf->Cell(0, 5, convertir('La presente es una cotización sujeta a cambios sin previo aviso.'), 0, 1, 'C');

// Salida del PDF
ob_end_clean();
$pdf->Output('I', 'proforma_' . $venta['serie'] . '-' . $venta['correlativo'] . '.pdf');
exit;
?>