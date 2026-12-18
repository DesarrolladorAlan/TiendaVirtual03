<?php
// pago_credito.php - Registrar pagos de cuotas o amortizaciones
// Recibir ID de crédito desde GET (si existe)
$id_credito_seleccionado = isset($_GET['id']) ? intval($_GET['id']) : 0;
?>
<section class="content">
  <div class="card">
    <div class="card-header">
      <h3 class="card-title"><i class="fas fa-hand-holding-usd"></i> Pago de Crédito</h3>
      <div class="card-tools">
        <button class="btn btn-secondary btn-sm" onclick="history.back()"><i class="fas fa-arrow-left"></i> Salir</button>
      </div>
    </div>
    <div class="card-body">
      <!-- Panel de búsqueda -->
      <div class="row">
        <div class="col-md-4">
          <div class="form-group">
            <label>Buscar por Documento Cliente</label>
            <input type="text" id="buscar_doc" class="form-control" placeholder="DNI o RUC">
            <button id="btn_buscar_doc" class="btn btn-primary mt-2"><i class="fas fa-search"></i> Buscar</button>
          </div>
        </div>
        <div class="col-md-4">
          <div class="form-group">
            <label>Rango de Fechas de Crédito</label>
            <input type="date" id="fecha_desde" class="form-control" placeholder="Desde">
            <input type="date" id="fecha_hasta" class="form-control mt-1" placeholder="Hasta">
            <button id="btn_buscar_fecha" class="btn btn-primary mt-2">Buscar por Fecha</button>
          </div>
        </div>
        <div class="col-md-4">
          <div class="form-group">
            <label>Seleccionar Crédito de la Lista</label>
            <select id="select_credito" class="form-control">
              <option value="">-- Seleccione un crédito --</option>
            </select>
            <button id="btn_ver_credito" class="btn btn-info mt-2">Ver Detalle</button>
          </div>
        </div>
      </div>

      <hr>

      <!-- Detalle del crédito seleccionado -->
      <div id="detalle_credito" style="display:none;">
        <div class="row">
          <div class="col-md-6">
            <div class="info-box bg-info">
              <span class="info-box-icon"><i class="fas fa-user"></i></span>
              <div class="info-box-content">
                <span class="info-box-text">Cliente</span>
                <span class="info-box-number" id="cliente_nombre"></span>
                <span id="cliente_doc"></span>
              </div>
            </div>
          </div>
          <div class="col-md-6">
            <div class="info-box bg-success">
              <span class="info-box-icon"><i class="fas fa-credit-card"></i></span>
              <div class="info-box-content">
                <span class="info-box-text">Crédito N°</span>
                <span class="info-box-number" id="credito_id"></span>
                <span>Fecha: <span id="credito_fecha"></span></span>
              </div>
            </div>
          </div>
        </div>
        <div class="row">
          <div class="col-md-3">
            <div class="info-box bg-warning">
              <div class="info-box-content">
                <span class="info-box-text">Monto Total</span>
                <span class="info-box-number" id="monto_total"></span>
              </div>
            </div>
          </div>
          <div class="col-md-3">
            <div class="info-box bg-danger">
              <div class="info-box-content">
                <span class="info-box-text">Cuota Inicial</span>
                <span class="info-box-number" id="cuota_inicial"></span>
              </div>
            </div>
          </div>
          <div class="col-md-3">
            <div class="info-box bg-primary">
              <div class="info-box-content">
                <span class="info-box-text">Saldo Pendiente</span>
                <span class="info-box-number" id="saldo_pendiente"></span>
              </div>
            </div>
          </div>
          <div class="col-md-3">
            <div class="info-box bg-secondary">
              <div class="info-box-content">
                <span class="info-box-text">Cuotas</span>
                <span class="info-box-number" id="cuotas_info"></span>
              </div>
            </div>
          </div>
        </div>

        <h5>Cuotas Pendientes</h5>
        <div class="table-responsive">
          <table class="table table-bordered table-striped" id="tabla_cuotas">
            <thead>
              <tr><th>N°</th><th>Vencimiento</th><th>Monto</th><th>Estado</th><th>Acción</th></tr>
            </thead>
            <tbody></tbody>
          </table>
        </div>

        <hr>
        <div class="row">
          <div class="col-md-6">
            <div class="card card-outline card-primary">
              <div class="card-header">
                <h3 class="card-title">Registrar Pago</h3>
              </div>
              <div class="card-body">
                <div class="form-group">
                  <label>Tipo de Pago</label>
                  <select id="tipo_pago" class="form-control">
                    <option value="cuota">Pago de Cuota Completa</option>
                    <option value="amortizacion">Amortización (pago parcial)</option>
                  </select>
                </div>
                <div id="cuota_seleccion_div" style="display:none;">
                  <div class="form-group">
                    <label>Seleccionar Cuota</label>
                    <select id="cuota_seleccion" class="form-control"></select>
                  </div>
                </div>
                <div class="form-group">
                  <label>Monto a Pagar</label>
                  <input type="number" id="monto_pago" class="form-control" step="0.01" required>
                </div>
                <div class="form-group">
                  <label>Número de Comprobante (Opcional)</label>
                  <input type="text" id="comprobante" class="form-control" placeholder="Recibo, voucher, etc.">
                </div>
                <div class="form-group">
                  <label>Observación</label>
                  <textarea id="observacion" class="form-control" rows="2"></textarea>
                </div>
                <button id="btn_registrar_pago" class="btn btn-success"><i class="fas fa-save"></i> Registrar Pago</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</section>

<script>
$(document).ready(function() {
    // Cargar lista de créditos activos en el select
    function cargarSelectCreditos() {
        $.ajax({
            url: '/allmex/ApiFacturacion/controlador/controlador.php',
            type: 'POST',
            data: { accion: 'LISTAR_CREDITOS', solo_activos: 1 },
            dataType: 'json',
            success: function(resp) {
                if (resp.data) {
                    let options = '<option value="">-- Seleccione un crédito --</option>';
                    resp.data.forEach(c => {
                        options += `<option value="${c.id}">Crédito N° ${c.id} - ${c.cliente_nombre} (${c.fecha_credito}) - S/. ${c.saldo_pendiente}</option>`;
                    });
                    $('#select_credito').html(options);
                    // Si hay un ID de crédito en la URL, seleccionarlo y cargar detalle
                    <?php if ($id_credito_seleccionado > 0) : ?>
                    $('#select_credito').val(<?php echo $id_credito_seleccionado; ?>);
                    $('#btn_ver_credito').click();
                    <?php endif; ?>
                }
            }
        });
    }
    cargarSelectCreditos();

    // Búsqueda por documento
    $('#btn_buscar_doc').click(function() {
        let doc = $('#buscar_doc').val().trim();
        if (!doc) { alert('Ingrese documento'); return; }
        $.ajax({
            url: '/allmex/ApiFacturacion/controlador/controlador.php',
            type: 'POST',
            data: { accion: 'LISTAR_CREDITOS', documento_cliente: doc, solo_activos: 1 },
            dataType: 'json',
            success: function(resp) {
                if (resp.data && resp.data.length > 0) {
                    if (resp.data.length === 1) {
                        cargarDetalleCredito(resp.data[0].id);
                    } else {
                        let opciones = '';
                        resp.data.forEach(c => {
                            opciones += `<option value="${c.id}">${c.id} - ${c.cliente_nombre} - ${c.fecha_credito} - S/. ${c.saldo_pendiente}</option>`;
                        });
                        let html = `<div class="alert alert-info">Se encontraron varios créditos. Seleccione uno:
                            <select id="temp_credito_sel" class="form-control">${opciones}</select>
                            <button id="btn_seleccionar_temp" class="btn btn-sm btn-primary mt-2">Seleccionar</button>
                        </div>`;
                        $('#detalle_credito').before(html);
                        $('#btn_seleccionar_temp').click(function() {
                            let id = $('#temp_credito_sel').val();
                            cargarDetalleCredito(id);
                            $('#detalle_credito').show();
                            $('.alert').remove();
                        });
                    }
                } else {
                    alert('No se encontraron créditos para este documento');
                }
            }
        });
    });

    // Búsqueda por rango de fechas
    $('#btn_buscar_fecha').click(function() {
        let desde = $('#fecha_desde').val();
        let hasta = $('#fecha_hasta').val();
        if (!desde || !hasta) { alert('Complete ambas fechas'); return; }
        $.ajax({
            url: '/allmex/ApiFacturacion/controlador/controlador.php',
            type: 'POST',
            data: { accion: 'LISTAR_CREDITOS', fecha_desde: desde, fecha_hasta: hasta, solo_activos: 1 },
            dataType: 'json',
            success: function(resp) {
                if (resp.data && resp.data.length > 0) {
                    let options = '<option value="">-- Seleccione un crédito --</option>';
                    resp.data.forEach(c => {
                        options += `<option value="${c.id}">${c.id} - ${c.cliente_nombre} - ${c.fecha_credito} - S/. ${c.saldo_pendiente}</option>`;
                    });
                    $('#select_credito').html(options);
                    alert('Se han cargado los créditos en la lista desplegable.');
                } else {
                    alert('No hay créditos en ese rango');
                }
            }
        });
    });

    // Ver detalle desde el select
    $('#btn_ver_credito').click(function() {
        let id = $('#select_credito').val();
        if (!id) { alert('Seleccione un crédito'); return; }
        cargarDetalleCredito(id);
    });

    function cargarDetalleCredito(id) {
        $.ajax({
            url: '/allmex/ApiFacturacion/controlador/controlador.php',
            type: 'POST',
            data: { accion: 'OBTENER_DETALLE_CREDITO', id_credito: id },
            dataType: 'json',
            success: function(resp) {
                if (resp.error) { alert(resp.error); return; }
                let d = resp.data;
                $('#detalle_credito').show();
                $('#credito_id').text(d.id);
                $('#credito_fecha').text(d.fecha_credito);
                $('#cliente_nombre').text(d.cliente_nombre);
                $('#cliente_doc').text('DNI/RUC: ' + d.cliente_doc);
                $('#monto_total').text(formatNumber(d.monto_total));
                $('#cuota_inicial').text(formatNumber(d.cuota_inicial));
                $('#saldo_pendiente').text(formatNumber(d.saldo_pendiente));
                $('#cuotas_info').text(`${d.cuotas_pagadas} pagadas / ${d.num_cuotas} total`);
                // Tabla de cuotas pendientes
                let tbody = '';
                d.cuotas_pendientes.forEach(c => {
                    tbody += `<tr>
                        <td>${c.numero}</td>
                        <td>${c.fecha_vencimiento}</td>
                        <td>${formatNumber(c.monto)}</td>
                        <td>${c.estado}</td>
                        <td><button class="btn btn-sm btn-primary pagar-cuota" data-idcuota="${c.id}" data-monto="${c.monto}">Pagar Cuota</button></td>
                    </tr>`;
                });
                $('#tabla_cuotas tbody').html(tbody);
                // Llenar select de cuotas para pago de cuota
                let options = '';
                d.cuotas_pendientes.forEach(c => {
                    options += `<option value="${c.id}" data-monto="${c.monto}">Cuota ${c.numero} - ${c.fecha_vencimiento} - S/. ${c.monto}</option>`;
                });
                $('#cuota_seleccion').html(options);

                // Guardar datos en variable global
                window.creditoActual = d;
            }
        });
    }

    // Mostrar/ocultar selector de cuota según tipo de pago
    $('#tipo_pago').change(function() {
        if ($(this).val() === 'cuota') {
            $('#cuota_seleccion_div').show();
            let monto = $('#cuota_seleccion option:selected').data('monto');
            $('#monto_pago').val(monto);
            $('#monto_pago').prop('readonly', true);
        } else {
            $('#cuota_seleccion_div').hide();
            $('#monto_pago').prop('readonly', false);
            $('#monto_pago').val('');
        }
    }).trigger('change');

    $('#cuota_seleccion').change(function() {
        if ($('#tipo_pago').val() === 'cuota') {
            let monto = $(this).find(':selected').data('monto');
            $('#monto_pago').val(monto);
        }
    });

    // Botón "Pagar Cuota" en la tabla
    $(document).on('click', '.pagar-cuota', function() {
        let idCuota = $(this).data('idcuota');
        let monto = $(this).data('monto');
        $('#tipo_pago').val('cuota').trigger('change');
        $('#cuota_seleccion').val(idCuota);
        $('#monto_pago').val(monto);
    });

    // Registrar pago
    $('#btn_registrar_pago').click(function() {
        let tipo = $('#tipo_pago').val();
        let monto = parseFloat($('#monto_pago').val());
        if (isNaN(monto) || monto <= 0) { alert('Monto inválido'); return; }
        let data = {
            accion: 'REGISTRAR_PAGO_CREDITO',
            id_credito: window.creditoActual.id,
            tipo: tipo,
            monto: monto,
            comprobante: $('#comprobante').val(),
            observacion: $('#observacion').val()
        };
        if (tipo === 'cuota') {
            data.id_cuota = $('#cuota_seleccion').val();
        }
        $.ajax({
            url: '/allmex/ApiFacturacion/controlador/controlador.php',
            type: 'POST',
            data: data,
            dataType: 'json',
            success: function(resp) {
                if (resp.success) {
                    alert('Pago registrado correctamente');
                    // Abrir el PDF del comprobante de pago (con dos copias)
                    if (resp.id_pago) {
                        window.open('/allmex/ApiFacturacion/pdfPagoCredito.php?id=' + resp.id_pago, '_blank');
                    }
                    // Recargar detalle del crédito
                    cargarDetalleCredito(window.creditoActual.id);
                    // Limpiar formulario de pago
                    $('#comprobante').val('');
                    $('#observacion').val('');
                    $('#monto_pago').val('');
                } else {
                    alert('Error: ' + resp.error);
                }
            },
            error: function() { alert('Error en la petición'); }
        });
    });

    function formatNumber(num) {
        return parseFloat(num).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    }
});
</script>