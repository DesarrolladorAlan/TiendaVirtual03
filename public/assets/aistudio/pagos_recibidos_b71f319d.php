<?php
// pagos_recibidos.php
require_once __DIR__ . '/../ApiFacturacion/ado/clsVenta.php';
$objVenta = new clsVenta();
?>

<section class="content">
  <div class="container-fluid">
    <div class="card">
      <div class="card-header">
        <h3 class="card-title"><i class="fas fa-hand-holding-usd"></i> Pagos Recibidos</h3>
        <div class="card-tools">
          <button class="btn btn-success btn-sm mr-1" onclick="exportarExcel()">
            <i class="fas fa-file-excel"></i> Exportar a Excel
          </button>
          <button class="btn btn-primary btn-sm" onclick="abrirModalPagoContado()">
            <i class="fas fa-plus-circle"></i> Nuevo Pago Contado
          </button>
        </div>
      </div>
      <div class="card-body">
        <!-- Filtros -->
        <div class="row mb-3">
          <div class="col-md-3">
            <label>Fecha Desde</label>
            <input type="date" id="fecha_desde" class="form-control" value="<?php echo date('Y-m-01'); ?>">
          </div>
          <div class="col-md-3">
            <label>Fecha Hasta</label>
            <input type="date" id="fecha_hasta" class="form-control" value="<?php echo date('Y-m-d'); ?>">
          </div>
          <div class="col-md-3">
            <label>Cliente (Documento)</label>
            <input type="text" id="doc_cliente" class="form-control" placeholder="DNI o RUC">
          </div>
          <div class="col-md-3">
            <label>Comprobante de pago</label>
            <input type="text" id="comprobante" class="form-control" placeholder="N° Recibo/Comprobante">
          </div>
        </div>
        <div class="row mb-3">
          <div class="col-md-2">
            <label>&nbsp;</label>
            <button id="btn_filtrar" class="btn btn-primary form-control"><i class="fas fa-search"></i> Buscar</button>
          </div>
        </div>

        <div class="table-responsive">
          <table id="tablaPagos" class="table table-bordered table-hover table-striped">
            <thead>
              <tr>
                <th>ID Pago</th>
                <th>Fecha Pago</th>
                <th>Cliente</th>
                <th>Documento</th>
                <th>Monto</th>
                <th>Moneda</th>
                <th>Tipo</th>
                <th>Comprobante</th>
                <th>Observación</th>
                <th>Estado</th>
                <th>ID Crédito</th>
                <th>ID Cuota Crédito</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody></tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
</section>

<!-- Modal para registrar pago contado manual -->
<div class="modal fade" id="modalPagoContado" tabindex="-1" role="dialog">
  <div class="modal-dialog modal-lg" role="document">
    <div class="modal-content">
      <div class="modal-header bg-primary text-white">
        <h5 class="modal-title"><i class="fas fa-hand-holding-usd"></i> Registrar Pago Contado</h5>
        <button type="button" class="close text-white" data-dismiss="modal">&times;</button>
      </div>
      <div class="modal-body">
        <div class="row">
          <div class="col-md-6">
            <div class="form-group">
              <label>Buscar Venta (Serie-Número o Documento Cliente)</label>
              <input type="text" id="buscarVenta" class="form-control" placeholder="Ej: F001-1 o DNI/RUC">
            </div>
          </div>
          <div class="col-md-2">
            <div class="form-group">
              <label>&nbsp;</label>
              <button class="btn btn-info form-control" onclick="buscarVentas()"><i class="fas fa-search"></i> Buscar</button>
            </div>
          </div>
        </div>
        <div class="table-responsive">
          <table class="table table-bordered table-sm" id="tablaVentas">
            <thead>
              <tr><th>Seleccionar</th><th>Comprobante</th><th>Fecha</th><th>Cliente</th><th>Total</th><th>Estado Pago</th></tr>
            </thead>
            <tbody id="resultadoVentas">
              <tr><td colspan="6" class="text-muted">Ingrese criterio y presione Buscar</td></tr>
            </tbody>
          </table>
        </div>
        <hr>
        <div id="infoVentaSeleccionada" style="display:none;">
          <h6>Venta seleccionada</h6>
          <div class="row">
            <div class="col-md-6">
              <label>Comprobante:</label>
              <input type="text" id="venta_comprobante" class="form-control" readonly>
            </div>
            <div class="col-md-6">
              <label>Cliente:</label>
              <input type="text" id="venta_cliente" class="form-control" readonly>
            </div>
            <div class="col-md-4">
              <label>Total Venta:</label>
              <input type="text" id="venta_total" class="form-control" readonly>
            </div>
            <div class="col-md-4">
              <label>Moneda:</label>
              <input type="text" id="venta_moneda" class="form-control" readonly>
            </div>
            <div class="col-md-4">
              <label>Monto a Pagar:</label>
              <input type="number" id="monto_pago" class="form-control" step="0.01" value="0">
            </div>
            <div class="col-md-6">
              <label>Comprobante de pago (N° recibo/transferencia):</label>
              <input type="text" id="comprobante_pago" class="form-control">
            </div>
            <div class="col-md-6">
              <label>Observación:</label>
              <input type="text" id="observacion_pago" class="form-control">
            </div>
          </div>
        </div>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-secondary" data-dismiss="modal">Cancelar</button>
        <button type="button" class="btn btn-success" onclick="registrarPagoContado()">Registrar Pago</button>
      </div>
    </div>
  </div>
</div>

<script>
// Variables globales
window.ventaSeleccionadaId = null;
window.tabla = null;

function inicializarPagos() {
    if ($.fn.DataTable.isDataTable('#tablaPagos')) {
        $('#tablaPagos').DataTable().destroy();
        window.tabla = null;
    }

    window.tabla = $('#tablaPagos').DataTable({
        language: { url: '//cdn.datatables.net/plug-ins/1.13.4/i18n/es-ES.json' },
        order: [[1, 'desc'], [0, 'desc']],
        pageLength: 10,
        lengthMenu: [10, 25, 50, 100],
        columns: [
            { data: 'id' },
            { data: 'fecha_pago' },
            { data: 'cliente_nombre' },
            { data: 'cliente_doc' },
            { data: 'monto_formato' },
            { data: 'moneda' },
            { data: 'tipo_pago_html' },
            { data: 'comprobante' },
            { data: 'observacion' },
            { data: 'estado_html', orderable: true },
            { data: 'id_credito' },
            { data: 'id_cuota_credito' },
            { data: 'acciones_html', orderable: false }
        ]
    });

    cargarPagos();
}

function cargarPagos() {
    var fecha_desde = $('#fecha_desde').val();
    var fecha_hasta = $('#fecha_hasta').val();
    var doc_cliente = $('#doc_cliente').val();
    var comprobante = $('#comprobante').val();

    // No se envía filtro de estado para obtener TODOS los pagos
    $.ajax({
        url: '/allmex/ApiFacturacion/controlador/controlador.php',
        method: 'POST',
        data: {
            accion: 'LISTAR_PAGOS_RECIBIDOS_TABLA_PAGOS_RECIBIDOS',
            fecha_desde: fecha_desde,
            fecha_hasta: fecha_hasta,
            doc_cliente: doc_cliente,
            comprobante: comprobante
        },
        dataType: 'json',
        success: function(resp) {
            if (resp.data && resp.data.length > 0) {
                // Generar el HTML del estado si no viene del backend
                resp.data.forEach(function(pago) {
                    if (!pago.estado_html) {
                        switch (pago.estado) {
                            case 'activo':
                                pago.estado_html = '<span class="badge badge-success">Activo</span>';
                                break;
                            case 'anulado':
                                pago.estado_html = '<span class="badge badge-danger">Anulado</span>';
                                break;
                            case 'eliminado':
                                pago.estado_html = '<span class="badge badge-secondary">Eliminado</span>';
                                break;
                            default:
                                pago.estado_html = '<span class="badge badge-light">' + (pago.estado || 'Desconocido') + '</span>';
                        }
                    }
                });
                if (window.tabla) {
                    window.tabla.clear();
                    window.tabla.rows.add(resp.data);
                    window.tabla.draw();
                }
            } else {
                if (window.tabla) window.tabla.clear().draw();
                if (resp.error) {
                    alert('Error: ' + resp.error);
                } else {
                    console.log('No se encontraron pagos');
                }
            }
        },
        error: function(xhr, status, error) {
            console.error(xhr.responseText);
            // Si el servidor devolvió un error de PHP/SQL, se muestra su texto
            var detalle = String(xhr.responseText || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().substring(0, 300);
            alert('Error al cargar los pagos: ' + (detalle || error));
        }
    });
}

function exportarExcel() {
    var fecha_desde = $('#fecha_desde').val();
    var fecha_hasta = $('#fecha_hasta').val();
    var doc_cliente = $('#doc_cliente').val();
    var comprobante = $('#comprobante').val();
    window.location.href = '/allmex/ApiFacturacion/exportar_pagos_excel.php?fecha_desde=' + fecha_desde + '&fecha_hasta=' + fecha_hasta + '&doc_cliente=' + encodeURIComponent(doc_cliente) + '&comprobante=' + encodeURIComponent(comprobante);
}

function abrirModalPagoContado() {
    $('#modalPagoContado').modal('show');
    $('#resultadoVentas').html('<tr><td colspan="6" class="text-muted">Ingrese criterio y presione Buscar</td></tr>');
    $('#infoVentaSeleccionada').hide();
    window.ventaSeleccionadaId = null;
    // Limpiar campos
    $('#venta_comprobante').val('');
    $('#venta_cliente').val('');
    $('#venta_total').val('');
    $('#venta_moneda').val('');
    $('#monto_pago').val('');
    $('#comprobante_pago').val('');
    $('#observacion_pago').val('');
}

function buscarVentas() {
    let criterio = $('#buscarVenta').val().trim();
    if (criterio.length < 2) {
        alert('Ingrese al menos 2 caracteres (serie-número o documento cliente)');
        return;
    }
    $('#resultadoVentas').html('<tr><td colspan="6" class="text-center"><i class="fas fa-spinner fa-spin"></i> Buscando...</td></tr>');
    $.ajax({
        url: '/allmex/ApiFacturacion/controlador/controlador.php',
        method: 'POST',
        data: { accion: 'BUSCAR_VENTAS_PARA_PAGO', criterio: criterio },
        dataType: 'json',
        success: function(resp) {
            if (resp.data && resp.data.length > 0) {
                let html = '';
                resp.data.forEach(v => {
                    let estadoPago = v.tiene_pago ? '<span class="badge badge-success">Pagado</span>' : '<span class="badge badge-warning">Sin pago</span>';
                    let totalNumerico = parseFloat(v.total.toString().replace(/,/g, ''));
                    if (isNaN(totalNumerico)) totalNumerico = 0;
                    html += `<tr>
                        <td><button class="btn btn-sm btn-primary" onclick="seleccionarVenta(${v.id}, '${escapeHtml(v.comprobante)}', '${escapeHtml(v.cliente)}', ${totalNumerico}, '${v.moneda}')">Seleccionar</button></td>
                        <td>${v.comprobante}</td>
                        <td>${v.fecha}</td>
                        <td>${escapeHtml(v.cliente)}</td>
                        <td>${v.total}</td>
                        <td>${estadoPago}</td>
                    </tr>`;
                });
                $('#resultadoVentas').html(html);
            } else {
                $('#resultadoVentas').html('<tr><td colspan="6" class="text-danger">No se encontraron ventas pendientes de pago</td></tr>');
            }
        },
        error: function(xhr, status, error) {
            console.error('Error AJAX:', error, xhr.responseText);
            alert('Error al buscar ventas. Revise la consola para más detalles.');
            $('#resultadoVentas').html('<tr><td colspan="6" class="text-danger">Error de conexión o servidor</td></tr>');
        }
    });
}

function seleccionarVenta(id, comprobante, cliente, total, moneda) {
    window.ventaSeleccionadaId = id;
    $('#venta_comprobante').val(comprobante);
    $('#venta_cliente').val(cliente);
    $('#venta_total').val(total);
    $('#venta_moneda').val(moneda);
    $('#monto_pago').val(total);
    $('#comprobante_pago').val(comprobante);
    $('#observacion_pago').val('Pago contado');
    $('#infoVentaSeleccionada').show();
    $('#resultadoVentas').html('<tr><td colspan="6" class="text-muted">Venta seleccionada</td></tr>');
}

function registrarPagoContado() {
    if (!window.ventaSeleccionadaId) {
        alert('Debe seleccionar una venta');
        return;
    }
    let monto = parseFloat($('#monto_pago').val());
    if (isNaN(monto) || monto <= 0) {
        alert('Ingrese un monto válido mayor a cero');
        return;
    }
    let comprobante = $('#comprobante_pago').val();
    let observacion = $('#observacion_pago').val();

    $.ajax({
        url: '/allmex/ApiFacturacion/controlador/controlador.php',
        method: 'POST',
        data: {
            accion: 'REGISTRAR_PAGO_CONTADO_MANUAL',
            id_venta: window.ventaSeleccionadaId,
            monto: monto,
            comprobante: comprobante,
            observacion: observacion
        },
        dataType: 'json',
        success: function(resp) {
            if (resp.success) {
                alert('Pago registrado correctamente');
                if (resp.id_pago) {
                    window.open('/allmex/ApiFacturacion/pdfPagoContado.php?id=' + resp.id_pago, '_blank');
                }
                $('#modalPagoContado').modal('hide');
                cargarPagos();
                $('#buscarVenta').val('');
                $('#resultadoVentas').html('<tr><td colspan="6" class="text-muted">Ingrese criterio y presione Buscar</td></tr>');
                $('#infoVentaSeleccionada').hide();
                window.ventaSeleccionadaId = null;
            } else {
                alert('Error: ' + (resp.error || 'No se pudo registrar el pago'));
            }
        },
        error: function(xhr, status, error) {
            console.error('Error AJAX:', error, xhr.responseText);
            alert('Error al registrar el pago. Revise la consola.');
        }
    });
}

function eliminarPago(id) {
    if (!confirm('¿Eliminar este pago? Esta acción no se puede deshacer.')) return;
    $.ajax({
        url: '/allmex/ApiFacturacion/controlador/controlador.php',
        method: 'POST',
        data: { accion: 'ELIMINAR_PAGO', id: id },
        dataType: 'json',
        success: function(resp) {
            if (resp.success) {
                alert('Pago eliminado correctamente');
                cargarPagos();
            } else {
                alert('Error: ' + (resp.error || 'No se pudo eliminar'));
            }
        },
        error: function(xhr, status, error) {
            alert('Error al eliminar: ' + error);
        }
    });
}

function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/[&<>]/g, function(m) {
        if (m === '&') return '&amp;';
        if (m === '<') return '&lt;';
        if (m === '>') return '&gt;';
        return m;
    }).replace(/'/g, '&#39;').replace(/"/g, '&quot;');
}

$(document).ready(function() {
    inicializarPagos();
    $('#btn_filtrar').on('click', function() {
        cargarPagos();
    });
});

$(document).on('shown.bs.tab', 'a[data-toggle="tab"]', function(e) {
    if ($(e.target).attr('href') === '#pagos_recibidos' || $(e.target).text().includes('Pagos Recibidos')) {
        inicializarPagos();
    }
});
$(document).on('click', '.nav-link[href*="pagos_recibidos"]', function() {
    setTimeout(inicializarPagos, 100);
});
</script>