<?php
$serieAuto = isset($_GET['serie']) ? $_GET['serie'] : '';
$numeroAuto = isset($_GET['numero']) ? $_GET['numero'] : '';
$idVentaAuto = isset($_GET['id_venta']) ? intval($_GET['id_venta']) : 0;
?>
<section class="content">
  <div class="container-fluid">
    <div class="card">
      <div class="card-header">
        <h3 class="card-title"><i class="fas fa-credit-card"></i> Registro de Crédito</h3>
        <div class="card-tools">
          <button class="btn btn-secondary btn-sm" onclick="history.back()"><i class="fas fa-arrow-left"></i> Salir</button>
        </div>
      </div>
      <div class="card-body">
        <div id="cargandoAuto" class="alert alert-info text-center" style="display: none;">
          <i class="fas fa-spinner fa-spin"></i> Cargando datos de la venta...
        </div>

        <!-- Búsqueda manual (se puede ocultar si viene id_venta) -->
        <div id="busquedaManual">
          <div class="row">
            <div class="col-md-3">
              <div class="form-group">
                <label>Tipo Comprobante</label>
                <select id="tipo_comprobante" class="form-control">
                  <option value="B">Boleta</option>
                  <option value="F">Factura</option>
                  <option value="P">Proforma</option>
                </select>
              </div>
            </div>
            <div class="col-md-3">
              <div class="form-group">
                <label>Serie</label>
                <input type="text" id="serie" class="form-control" placeholder="Ej: F001, B001, P001">
              </div>
            </div>
            <div class="col-md-3">
              <div class="form-group">
                <label>Número</label>
                <input type="text" id="numero" class="form-control" placeholder="Ej: 0001">
              </div>
            </div>
            <div class="col-md-3">
              <div class="form-group">
                <label>&nbsp;</label>
                <button id="btn_buscar" class="btn btn-primary btn-block"><i class="fas fa-search"></i> Buscar</button>
              </div>
            </div>
          </div>
        </div>

        <!-- Información de la venta/proforma -->
        <div id="info_venta" style="display:none;">
          <div class="alert alert-info mt-3">
            <div class="row">
              <div class="col-md-6">
                <strong>Nro. IDV:</strong> <span id="id_venta"></span><br>
                <strong>Fecha:</strong> <span id="fecha_venta"></span><br>
                <strong>Comprobante:</strong> <span id="comprobante_txt"></span>
              </div>
              <div class="col-md-6">
                <strong>COD. CLIENTE:</strong> <span id="cod_cliente"></span><br>
                <strong>NUMDOC:</strong> <span id="doc_cliente"></span><br>
                <strong>CLIENTE:</strong> <span id="nombre_cliente"></span><br>
                <strong>Dirección:</strong> <span id="direccion_cliente"></span><br>
                <strong>Teléfono:</strong> <span id="telefono_cliente"></span>
              </div>
            </div>
            <div class="row mt-2">
              <div class="col-md-6">
                <strong>MONEDA:</strong> <span id="moneda"></span>
              </div>
            </div>
          </div>

          <h5>ARTICULO(S)</h5>
          <div class="table-responsive">
            <table class="table table-sm table-bordered" id="tabla_detalle">
              <thead>
                <tr><th>CÓDIGO</th><th>ARTÍCULO</th><th>MODELO</th><th>SERIE</th><th>CANTIDAD</th><th>PRECIO</th><th>IMPORTE</th></tr>
              </thead>
              <tbody></tbody>
            </table>
          </div>
        </div>

        <!-- Formulario de crédito -->
        <div id="form_credito" style="display:none;">
          <hr>
          <div class="row">
            <div class="col-md-3">
              <div class="form-group">
                <label>Importe Total a Crédito</label>
                <input type="text" id="monto_total" class="form-control" readonly>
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
              <table class="table table-sm table-bordered" id="tabla_cronograma">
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
  </div>
</section>

<script>
$(document).ready(function() {
  var serieAuto = '<?= $serieAuto ?>';
  var numeroAuto = '<?= $numeroAuto ?>';
  if (serieAuto && numeroAuto) {
    setTimeout(function() {
      $('#serie').val(serieAuto);
      $('#numero').val(numeroAuto);
      if ($('#btn_buscar').length) {
        $('#btn_buscar').click();
      }
    }, 500);
  }

  let ventaSeleccionada = null;
  var idVentaAuto = <?= $idVentaAuto ?>;

  function actualizarMontoCuotaBase() {
    let total = parseFloat($('#monto_total').val()) || 0;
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

  // Carga automática si se pasó id_venta
  if (idVentaAuto) {
    $('#cargandoAuto').show();
    $('#busquedaManual').hide();
    $.ajax({
      url: '/allmex/ApiFacturacion/controlador/controlador.php',
      method: 'POST',
      data: { accion: 'BUSCAR_VENTA_POR_ID', id_venta: idVentaAuto },
      dataType: 'json',
      success: function(resp) {
        if (resp.data) {
          $('#serie').val(resp.data.serie);
          $('#numero').val(resp.data.correlativo);
          buscarVenta();
        } else {
          $('#cargandoAuto').hide();
          alert('Venta no encontrada: ' + (resp.error || ''));
          $('#busquedaManual').show();
        }
      },
      error: function() {
        $('#cargandoAuto').hide();
        alert('Error al cargar venta automática');
        $('#busquedaManual').show();
      }
    });
  }

  function buscarVenta() {
    let tipoSelect = $('#tipo_comprobante').val();
    let tipocomp;
    if (tipoSelect === 'F') tipocomp = '01';
    else if (tipoSelect === 'B') tipocomp = '03';
    else if (tipoSelect === 'P') tipocomp = '10';
    else tipocomp = '01';

    let serie = $('#serie').val().trim();
    let numero = $('#numero').val().trim();
    if (!serie || !numero) return;

    $.ajax({
      url: '/allmex/ApiFacturacion/controlador/controlador.php',
      type: 'POST',
      data: { 
        accion: 'BUSCAR_VENTA_CREDITO', 
        serie: serie, 
        numero: numero, 
        tipocomp: tipocomp
      },
      dataType: 'json',
      success: function(resp) {
        $('#cargandoAuto').hide();
        if (resp.error) {
          alert(resp.error);
          $('#busquedaManual').show();
          return;
        }
        ventaSeleccionada = resp.data;
        // Asegurar que tenemos tipocomp (si el backend no lo envía, lo deducimos del tipo seleccionado)
        if (!ventaSeleccionada.tipocomp) {
          ventaSeleccionada.tipocomp = tipocomp;
        }
        $('#id_venta').text(ventaSeleccionada.id_venta);
        $('#fecha_venta').text(ventaSeleccionada.fecha_emision);
        $('#comprobante_txt').text(ventaSeleccionada.comprobante);
        $('#cod_cliente').text(ventaSeleccionada.codcliente);
        $('#doc_cliente').text(ventaSeleccionada.cliente_doc);
        $('#nombre_cliente').text(ventaSeleccionada.cliente_nombre);
        $('#direccion_cliente').text(ventaSeleccionada.direccion || '');
        $('#telefono_cliente').text(ventaSeleccionada.telefono || '');
        $('#moneda').text(ventaSeleccionada.moneda);
        $('#monto_total').val(ventaSeleccionada.total);
        $('#info_venta').show();
        $('#form_credito').show();
        let detalleHtml = '';
        ventaSeleccionada.detalle.forEach(item => {
          detalleHtml += `<tr>
            <td>${item.codigo}</td>
            <td>${item.nombre}</td>
            <td>${item.modelo || ''}</td>
            <td>${item.serie || ''}</td>
            <td>${item.cantidad}</td>
            <td>${item.precio_unitario}</td>
            <td>${item.importe_total}</td>
          </tr>`;
        });
        $('#tabla_detalle tbody').html(detalleHtml);
        actualizarMontoCuotaBase();
      },
      error: function() {
        $('#cargandoAuto').hide();
        alert('Error al buscar comprobante');
        $('#busquedaManual').show();
      }
    });
  }

  $('#btn_buscar').click(function() {
    buscarVenta();
  });

  $('#btn_generar_cronograma').click(function() {
    let total = parseFloat($('#monto_total').val()) || 0;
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
    if (!ventaSeleccionada) { alert('Seleccione una venta'); return; }
    if (!window.cronograma || window.cronograma.cuotas.length === 0) { alert('Genere el cronograma primero'); return; }
    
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
          
          // Abrir PDF del comprobante de venta según su tipo
          let pdfVentaUrl = '';
          if (ventaSeleccionada.tipocomp === '01') {
            pdfVentaUrl = '/allmex/ApiFacturacion/pdfFacturaElectronica.php?id=' + ventaSeleccionada.id_venta;
          } else if (ventaSeleccionada.tipocomp === '03') {
            pdfVentaUrl = '/allmex/ApiFacturacion/pdfBoletaElectronica.php?id=' + ventaSeleccionada.id_venta;
          } else if (ventaSeleccionada.tipocomp === '10') {
            pdfVentaUrl = '/allmex/ApiFacturacion/pdfProforma.php?id=' + ventaSeleccionada.id_venta;
          }
          if (pdfVentaUrl) window.open(pdfVentaUrl, '_blank');

          // Abrir PDF del pago inicial si existe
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