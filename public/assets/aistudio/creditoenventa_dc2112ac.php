<?php
// creditoenventa.php - Registro de crédito para una venta recién creada (carga directa)
$idVenta = isset($_GET['id_venta']) ? intval($_GET['id_venta']) : 0;
if (!$idVenta) {
    die("ID de venta no válido");
}

require_once __DIR__ . '/../ApiFacturacion/ado/clsVenta.php';
require_once __DIR__ . '/../ApiFacturacion/ado/clsCompartido.php';
$objVenta = new clsVenta();
$venta = $objVenta->obtenerVentaPorId($idVenta);
if (!$venta) {
    die("Venta no encontrada");
}

$objComp = new clsCompartido();
$db = $objComp->getConexion();
$sqlDetalle = "SELECT d.*, p.nombre as producto_nombre, p.codigoafectacion
               FROM detalle d
               INNER JOIN producto p ON d.idproducto = p.codigo
               WHERE d.idventa = ?";
$stmt = $db->prepare($sqlDetalle);
$stmt->execute([$idVenta]);
$detalle = $stmt->fetchAll(PDO::FETCH_ASSOC);

foreach ($detalle as &$item) {
    $sqlSeries = "SELECT numero_serie FROM venta_detalle_series WHERE venta_detalle_id = ?";
    $stmtSeries = $db->prepare($sqlSeries);
    $stmtSeries->execute([$item['id']]);
    $item['series'] = $stmtSeries->fetchAll(PDO::FETCH_COLUMN);
}
?>
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Registro de Crédito</title>
    <!-- Bootstrap 4 CSS -->
    <link rel="stylesheet" href="https://stackpath.bootstrapcdn.com/bootstrap/4.5.0/css/bootstrap.min.css">
    <!-- Font Awesome -->
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/5.15.4/css/all.min.css">
    <!-- AdminLTE CSS (opcional, pero ayuda) -->
    <link rel="stylesheet" href="/allmex/dist/css/adminlte.min.css">
    <style>
        body {
            background-color: #f4f6f9;
            padding: 20px;
        }
        .card {
            box-shadow: 0 0 1px rgba(0,0,0,.125), 0 1px 3px rgba(0,0,0,.2);
        }
    </style>
</head>
<body>
<div class="container-fluid">
    <div class="card">
        <div class="card-header">
            <h3 class="card-title"><i class="fas fa-credit-card"></i> Registro de Crédito</h3>
            <div class="card-tools">
                <button class="btn btn-secondary btn-sm" onclick="history.back()"><i class="fas fa-arrow-left"></i> Salir</button>
            </div>
        </div>
        <div class="card-body">
            <!-- Información de la venta -->
            <div class="alert alert-info">
                <div class="row">
                    <div class="col-md-6">
                        <strong>Nro. IDV:</strong> <?= $venta['id'] ?><br>
                        <strong>Fecha:</strong> <?= $venta['fecha_emision'] ?><br>
                        <strong>Comprobante:</strong> <?= $venta['serie'] . '-' . $venta['correlativo'] ?>
                    </div>
                    <div class="col-md-6">
                        <strong>COD. CLIENTE:</strong> <?= $venta['codcliente'] ?><br>
                        <strong>NUMDOC:</strong> <?= $venta['cliente_nrodoc'] ?><br>
                        <strong>CLIENTE:</strong> <?= htmlspecialchars($venta['cliente_razon_social']) ?><br>
                        <strong>Dirección:</strong> <?= htmlspecialchars($venta['cliente_direccion']) ?><br>
                        <strong>Teléfono:</strong> <?= htmlspecialchars($venta['cliente_telefono'] ?? '') ?>
                    </div>
                </div>
                <div class="row mt-2">
                    <div class="col-md-6">
                        <strong>MONEDA:</strong> <?= $venta['codmoneda'] ?>
                    </div>
                </div>
            </div>

            <h5>ARTICULO(S)</h5>
            <div class="table-responsive">
                <table class="table table-bordered table-striped">
                    <thead>
                        <tr>
                            <th>CÓDIGO</th>
                            <th>ARTÍCULO</th>
                            <th>SERIE</th>
                            <th>CANTIDAD</th>
                            <th>PRECIO</th>
                            <th>IMPORTE</th>
                        </tr>
                    </thead>
                    <tbody>
                        <?php foreach ($detalle as $item): ?>
                        <tr>
                            <td><?= $item['idproducto'] ?></td>
                            <td><?= htmlspecialchars($item['producto_nombre']) ?></td>
                            <td><?= implode(', ', $item['series']) ?></td>
                            <td><?= $item['cantidad'] ?></td>
                            <td><?= number_format($item['precio_unitario'], 2) ?></td>
                            <td><?= number_format($item['importe_total'], 2) ?></td>
                        </tr>
                        <?php endforeach; ?>
                    </tbody>
                </table>
            </div>

            <hr>

            <!-- Formulario de crédito -->
            <div class="row">
                <div class="col-md-3">
                    <div class="form-group">
                        <label>Importe Total a Crédito</label>
                        <input type="text" id="monto_total_visual" class="form-control" value="<?= number_format($venta['total'], 2) ?>" readonly>
                        <input type="hidden" id="monto_total_raw" value="<?= $venta['total'] ?>">
                    </div>
                </div>
                <div class="col-md-3">
                    <div class="form-group">
                        <label>Cuota Inicial</label>
                        <input type="number" id="cuota_inicial" class="form-control" step="0.01" value="0">
                    </div>
                </div>
                <div class="col-md-3">
                    <div class="form-group">
                        <label>Número de Cuotas</label>
                        <input type="number" id="num_cuotas" class="form-control" min="1" value="1">
                    </div>
                </div>
                <div class="col-md-3">
                    <div class="form-group">
                        <label>Frecuencia</label>
                        <select id="frecuencia" class="form-control">
                            <option value="semanal">Semanal</option>
                            <option value="quincenal">Quincenal</option>
                            <option value="mensual">Mensual</option>
                        </select>
                    </div>
                </div>
            </div>
            <div class="row">
                <div class="col-md-3">
                    <div class="form-group">
                        <label>Fecha de Primera Cuota</label>
                        <input type="date" id="fecha_inicio" class="form-control">
                    </div>
                </div>
                <div class="col-md-3">
                    <div class="form-group">
                        <label>Monto Cuota (base)</label>
                        <input type="number" id="monto_cuota" class="form-control" step="0.01" value="0">
                    </div>
                </div>
                <div class="col-md-6">
                    <button id="btn_generar_cronograma" class="btn btn-info mt-4">Generar Cronograma</button>
                </div>
            </div>

            <div id="cronograma" class="mt-3">
                <h5>CRONOGRAMA <small>(Edite montos si es necesario)</small></h5>
                <div class="table-responsive">
                    <table class="table table-bordered table-sm" id="tabla_cronograma">
                        <thead>
                            <tr><th>N°</th><th>Fecha Vencimiento</th><th>Monto Cuota</th> </tr>
                        </thead>
                        <tbody></tbody>
                    </table>
                </div>
            </div>

            <div class="mt-3">
                <button id="btn_guardar_credito" class="btn btn-success"><i class="fas fa-save"></i> GRABAR</button>
                <button class="btn btn-secondary" onclick="history.back()">SALIR</button>
            </div>
        </div>
    </div>
</div>

<script src="https://code.jquery.com/jquery-3.5.1.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/bootstrap@4.5.0/dist/js/bootstrap.bundle.min.js"></script>
<script>
$(document).ready(function() {
    // Datos de la venta (incluyendo el tipo de comprobante)
    let ventaSeleccionada = {
        id_venta: <?= $idVenta ?>,
        total: parseFloat(<?= json_encode($venta['total']) ?>),
        tipocomp: '<?= $venta['tipocomp'] ?>'   // 👈 Agregamos el tipo de comprobante
    };

    function getTotalReal() {
        let totalRaw = $('#monto_total_raw').val();
        return parseFloat(totalRaw) || 0;
    }

    function actualizarMontoCuotaBase() {
        let total = getTotalReal();
        let inicial = parseFloat($('#cuota_inicial').val()) || 0;
        let saldo = total - inicial;
        if (saldo < 0) saldo = 0;
        let numCuotas = parseInt($('#num_cuotas').val()) || 1;
        let montoCalculado = saldo / numCuotas;
        $('#monto_cuota').val(montoCalculado.toFixed(2));
        return { saldo, montoCalculado };
    }

    $('#cuota_inicial, #num_cuotas').on('input', function() {
        actualizarMontoCuotaBase();
    });

    $('#btn_generar_cronograma').click(function() {
        let total = getTotalReal();
        let inicial = parseFloat($('#cuota_inicial').val()) || 0;
        let saldo = total - inicial;
        if (saldo <= 0) {
            alert('No hay saldo por financiar');
            return;
        }
        let numCuotas = parseInt($('#num_cuotas').val());
        let frecuencia = $('#frecuencia').val();
        let fechaInicio = $('#fecha_inicio').val();
        if (!fechaInicio) {
            alert('Seleccione fecha de primera cuota');
            return;
        }

        let montoManual = parseFloat($('#monto_cuota').val());
        let montoCuota;
        if (!isNaN(montoManual) && montoManual > 0) {
            montoCuota = montoManual;
        } else {
            montoCuota = saldo / numCuotas;
        }

        let tbody = '';
        let fecha = new Date(fechaInicio);
        let cuotas = [];

        for (let i = 1; i <= numCuotas; i++) {
            let fechaVenc = new Date(fecha);
            if (frecuencia === 'semanal') fechaVenc.setDate(fechaVenc.getDate() + 7 * (i - 1));
            else if (frecuencia === 'quincenal') fechaVenc.setDate(fechaVenc.getDate() + 15 * (i - 1));
            else fechaVenc.setMonth(fechaVenc.getMonth() + (i - 1));

            let fechaStr = fechaVenc.toISOString().slice(0, 10);
            let montoFinal = montoCuota;
            tbody += `<tr>
                <td>${i}</td>
                <td>${fechaStr}</td>
                <td><input type="number" step="0.01" class="form-control form-control-sm monto-cuota" data-cuota="${i}" value="${montoFinal.toFixed(2)}"></td>
            </tr>`;
            cuotas.push({ numero: i, fecha_vencimiento: fechaStr, monto: montoFinal });
        }
        $('#tabla_cronograma tbody').html(tbody);
        window.cronograma = { cuotas: cuotas };

        $('.monto-cuota').on('input', function() {
            let idx = $(this).data('cuota') - 1;
            let nuevoMonto = parseFloat($(this).val());
            if (!isNaN(nuevoMonto)) {
                window.cronograma.cuotas[idx].monto = nuevoMonto;
            }
        });
    });

    $('#btn_guardar_credito').click(function() {
        if (!window.cronograma || window.cronograma.cuotas.length === 0) {
            alert('Genere el cronograma primero');
            return;
        }
        let data = {
            accion: 'GENERAR_CREDITO',
            id_venta: ventaSeleccionada.id_venta,
            cuota_inicial: $('#cuota_inicial').val(),
            num_cuotas: $('#num_cuotas').val(),
            frecuencia: $('#frecuencia').val(),
            cuotas: JSON.stringify(window.cronograma.cuotas)
        };
        $.ajax({
            url: '/allmex/ApiFacturacion/controlador/controlador.php',
            type: 'POST',
            data: data,
            dataType: 'json',
            success: function(resp) {
                if (resp.success) {
                    alert('Crédito registrado correctamente');

                    // Abrir el PDF del comprobante de venta según su tipo
                    let pdfVentaUrl = '';
                    if (ventaSeleccionada.tipocomp === '01') {
                        pdfVentaUrl = '/allmex/ApiFacturacion/pdfFacturaElectronica.php?id=' + ventaSeleccionada.id_venta;
                    } else if (ventaSeleccionada.tipocomp === '03') {
                        pdfVentaUrl = '/allmex/ApiFacturacion/pdfBoletaElectronica.php?id=' + ventaSeleccionada.id_venta;
                    } else if (ventaSeleccionada.tipocomp === '10') {
                        pdfVentaUrl = '/allmex/ApiFacturacion/pdfProforma.php?id=' + ventaSeleccionada.id_venta;
                    }
                    if (pdfVentaUrl) window.open(pdfVentaUrl, '_blank');

                    // Abrir el PDF del pago inicial si existe
                    if (resp.id_pago_cuota_inicial) {
                        window.open('/allmex/ApiFacturacion/pdfCreditoInicial.php?id=' + resp.id_pago_cuota_inicial, '_blank');
                    }

                    if (typeof AbrirVentas === 'function') {
                        AbrirVentas();
                    } else {
                        window.location.href = '/allmex/?pagina=ventas';
                    }
                } else {
                    alert('Error: ' + resp.error);
                }
            },
            error: function() { alert('Error en la petición'); }
        });
    });
});
</script>
</body>
</html>