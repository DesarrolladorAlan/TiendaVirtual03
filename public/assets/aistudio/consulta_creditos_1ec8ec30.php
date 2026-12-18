<?php
// consulta_creditos.php - Listado de créditos con filtros, anular crédito (solo admin), ver pagos, imprimir y eliminar pagos (solo admin)
session_start();
$userRole = $_SESSION['rol'] ?? 'vendedor'; // admin o vendedor
?>
<section class="content">
  <div class="card">
    <div class="card-header">
      <h3 class="card-title"><i class="fas fa-chart-line"></i> Consulta de Créditos</h3>
      <div class="card-tools">
        <button class="btn btn-secondary btn-sm" onclick="history.back()">Salir</button>
      </div>
    </div>
    <div class="card-body">
      <div class="row mb-3">
        <div class="col-md-3">
          <label>Desde</label>
          <input type="date" id="fecha_desde" class="form-control" value="2000-01-01">
        </div>
        <div class="col-md-3">
          <label>Hasta</label>
          <input type="date" id="fecha_hasta" class="form-control" value="<?php echo date('Y-m-d'); ?>">
        </div>
        <div class="col-md-3">
          <label>Documento Cliente</label>
          <input type="text" id="doc_cliente" class="form-control" placeholder="DNI/RUC">
        </div>
        <div class="col-md-3">
          <label>Estado</label>
          <select id="estado" class="form-control">
            <option value="">Todos</option>
            <option value="activo">Activo</option>
            <option value="pagado">Pagado</option>
            <option value="anulado">Anulado</option>
          </select>
        </div>
      </div>
      <div class="row">
        <div class="col-md-12">
          <button id="btn_buscar" class="btn btn-primary"><i class="fas fa-search"></i> Buscar</button>
        </div>
      </div>
      <div class="mt-3">
        <table id="tabla_creditos" class="table table-bordered table-striped">
          <thead>
            <tr>
              <th>ID</th>
              <th>Fecha</th>
              <th>Cliente</th>
              <th>Documento</th>
              <th>Total</th>
              <th>Cuota Inicial</th>
              <th>Saldo</th>
              <th>Cuotas</th>
              <th>Pagadas</th>
              <th>Estado</th>
              <th>Acción</th>
              <th>Pagos</th>
              <th>Imprimir</th>
              <th>Eliminar</th>
            </tr>
          </thead>
          <tbody></tbody>
        </table>
      </div>
    </div>
  </div>
</section>

<!-- Modal para mostrar pagos -->
<div class="modal fade" id="modalPagos" tabindex="-1" role="dialog" aria-labelledby="modalPagosLabel" aria-hidden="true">
  <div class="modal-dialog modal-lg" role="document">
    <div class="modal-content">
      <div class="modal-header">
        <h5 class="modal-title" id="modalPagosLabel">Historial de Pagos</h5>
        <button type="button" class="close" data-dismiss="modal" aria-label="Close">
          <span aria-hidden="true">&times;</span>
        </button>
      </div>
      <div class="modal-body" id="modalPagosBody"></div>
      <div class="modal-footer">
        <button type="button" class="btn btn-secondary" data-dismiss="modal">Cerrar</button>
        <button type="button" class="btn btn-success" id="btnImprimirPagos"><i class="fas fa-print"></i> Imprimir PDF</button>
      </div>
    </div>
  </div>
</div>

<script>
// Pasar el rol del usuario desde PHP a JavaScript
var userRole = '<?php echo $userRole; ?>';

$(document).ready(function() {
    var tabla = $('#tabla_creditos').DataTable({
        processing: true,
        serverSide: false,
        ajax: {
            url: '/allmex/ApiFacturacion/controlador/controlador.php',
            type: 'POST',
            data: function(d) {
                d.accion = 'LISTAR_CREDITOS';
                d.fecha_desde = $('#fecha_desde').val();
                d.fecha_hasta = $('#fecha_hasta').val();
                d.documento_cliente = $('#doc_cliente').val();
                d.estado = $('#estado').val();
            }
        },
        columns: [
            { data: 'id' },
            { data: 'fecha_credito' },
            { data: 'cliente_nombre' },
            { data: 'cliente_doc' },
            { data: 'monto_total', render: $.fn.dataTable.render.number(',', '.', 2, '') },
            { data: 'cuota_inicial', render: $.fn.dataTable.render.number(',', '.', 2, '') },
            { data: 'saldo_pendiente', render: $.fn.dataTable.render.number(',', '.', 2, '') },
            { data: 'num_cuotas' },
            { data: 'cuotas_pagadas' },
            { data: 'estado' },
            { data: null, render: function(data) {
                if (data.estado === 'activo') {
                    return `<button class="btn btn-sm btn-info btn-pagar" data-id="${data.id}">Pagar</button>`;
                } else {
                    return `<button class="btn btn-sm btn-secondary" disabled>Pagar</button>`;
                }
            } },
            { data: null, render: function(data) {
                return `<button class="btn btn-sm btn-primary btn-ver-pagos" data-id="${data.id}" data-cliente="${data.cliente_nombre}">Ver Pagos</button>`;
            } },
            { data: null, render: function(data) {
                return `<button class="btn btn-sm btn-warning btn-imprimir" data-id="${data.id}"><i class="fas fa-print"></i> Imprimir</button>`;
            } },
            { data: null, render: function(data) {
                // Solo mostrar botón "Anular" si el usuario es administrador
                if (userRole === 'admin') {
                    if (data.estado !== 'anulado') {
                        return `<button class="btn btn-sm btn-danger btn-eliminar" data-id="${data.id}">Anular</button>`;
                    } else {
                        return `<button class="btn btn-sm btn-secondary" disabled>Anulado</button>`;
                    }
                } else {
                    return `<button class="btn btn-sm btn-secondary" disabled title="Solo administradores pueden anular">Sin permiso</button>`;
                }
            } }
        ],
        language: { url: '//cdn.datatables.net/plug-ins/1.13.4/i18n/es-ES.json' }
    });

    $('#btn_buscar').click(function() {
        tabla.ajax.reload();
    });

    // Evento para pagar (carga el formulario con el crédito seleccionado)
    $('#tabla_creditos').on('click', '.btn-pagar', function() {
        let id = $(this).data('id');
        $.ajax({
            url: '/allmex/formularios/pago_credito.php',
            method: 'GET',
            data: { id: id },
            success: function(html) {
                $('#contenido_sistema').html(html);
            },
            error: function() {
                alert('Error al cargar el formulario de pago');
            }
        });
    });

    // Evento para anular crédito (solo admin)
    $('#tabla_creditos').on('click', '.btn-eliminar', function() {
        if (userRole !== 'admin') {
            alert('No tiene permisos para anular créditos');
            return;
        }
        let id = $(this).data('id');
        if (confirm('¿Está seguro de anular este crédito? Esta acción no se puede deshacer.')) {
            $.ajax({
                url: '/allmex/ApiFacturacion/controlador/controlador.php',
                type: 'POST',
                data: {
                    accion: 'ANULAR_CREDITO',
                    id_credito: id
                },
                dataType: 'json',
                success: function(resp) {
                    if (resp.success) {
                        alert('Crédito anulado correctamente');
                        tabla.ajax.reload();
                    } else {
                        alert('Error: ' + resp.error);
                    }
                },
                error: function() {
                    alert('Error al comunicarse con el servidor');
                }
            });
        }
    });

    // Evento para ver pagos (modal)
    $('#tabla_creditos').on('click', '.btn-ver-pagos', function() {
        let id = $(this).data('id');
        let cliente = $(this).data('cliente');
        $('#modalPagosLabel').text('Historial de Pagos - Crédito N° ' + id + ' | Cliente: ' + cliente);
        $('#modalPagosBody').html('<div class="text-center"><i class="fas fa-spinner fa-spin"></i> Cargando pagos...</div>');
        $('#modalPagos').modal('show');

        $.ajax({
            url: '/allmex/ApiFacturacion/controlador/controlador.php',
            type: 'POST',
            data: {
                accion: 'OBTENER_PAGOS_CREDITO',
                id_credito: id
            },
            dataType: 'json',
            success: function(resp) {
                if (resp.error) {
                    $('#modalPagosBody').html('<div class="alert alert-danger">' + resp.error + '</div>');
                    return;
                }
                let pagos = resp.data;
                if (pagos.length === 0) {
                    $('#modalPagosBody').html('<div class="alert alert-info">No se registraron pagos para este crédito.</div>');
                    return;
                }
                // Construir tabla de pagos con columnas: Fecha, Tipo, Monto, Comprobante, Observación, PDF, Acción (solo admin)
                let html = '<table class="table table-bordered table-striped" id="tablaPagos">' +
                    '<thead><tr><th>Fecha</th><th>Tipo</th><th>Monto</th><th>Comprobante</th><th>Observación</th><th>PDF</th>';
                if (userRole === 'admin') {
                    html += '<th>Acción</th>';
                }
                html += '</thead><tbody>';
                pagos.forEach(p => {
                    html += `<tr>
                        <td>${p.fecha_pago}</td>
                        <td>${p.tipo === 'cuota' ? 'Pago de Cuota' : 'Amortización'}</td>
                        <td>${parseFloat(p.monto).toFixed(2)}</td>
                        <td>${p.comprobante || '-'}</td>
                        <td>${p.observacion || '-'}</td>
                        <td><button class="btn btn-sm btn-info btn-pdf-pago" data-id="${p.id}">PDF</button></td>`;
                    if (userRole === 'admin') {
                        html += `<td><button class="btn btn-sm btn-danger btn-eliminar-pago" data-id="${p.id}" data-monto="${p.monto}">Eliminar</button></td>`;
                    }
                    html += `</tr>`;
                });
                html += '</tbody></table>';
                $('#modalPagosBody').html(html);
                // Inicializar DataTable para la tabla de pagos
                if ($.fn.DataTable.isDataTable('#tablaPagos')) {
                    $('#tablaPagos').DataTable().destroy();
                }
                $('#tablaPagos').DataTable({
                    language: { url: '//cdn.datatables.net/plug-ins/1.13.4/i18n/es-ES.json' },
                    paging: false,
                    searching: false,
                    info: false
                });
            },
            error: function() {
                $('#modalPagosBody').html('<div class="alert alert-danger">Error al cargar los pagos</div>');
            }
        });
    });

    // Evento para generar PDF de un pago individual
    $(document).on('click', '.btn-pdf-pago', function() {
        let idPago = $(this).data('id');
        window.open('/allmex/ApiFacturacion/pdfPagoCredito.php?id=' + idPago, '_blank');
    });

    // Imprimir solo los pagos
    $('#btnImprimirPagos').click(function() {
        let contenido = $('#modalPagosBody').html();
        if (!contenido || contenido.includes('Cargando pagos') || contenido.includes('No se registraron')) {
            alert('No hay datos para imprimir');
            return;
        }
        let ventana = window.open('', '_blank');
        ventana.document.write(`
            <html>
            <head>
                <title>Historial de Pagos</title>
                <link rel="stylesheet" href="https://stackpath.bootstrapcdn.com/bootstrap/4.5.0/css/bootstrap.min.css">
                <style>
                    body { padding: 20px; }
                    .table { width: 100%; }
                    @media print { .btn { display: none; } }
                </style>
            </head>
            <body>
                <h3>${$('#modalPagosLabel').text()}</h3>
                ${contenido}
                <p class="mt-3">Fecha de impresión: ${new Date().toLocaleString()}</p>
            </body>
            </html>
        `);
        ventana.document.close();
        ventana.print();
    });

    // Imprimir crédito completo
    $('#tabla_creditos').on('click', '.btn-imprimir', function() {
        let id = $(this).data('id');
        imprimirCredito(id);
    });

    function imprimirCredito(id) {
        $.ajax({
            url: '/allmex/ApiFacturacion/controlador/controlador.php',
            type: 'POST',
            data: {
                accion: 'OBTENER_CREDITO_COMPLETO',
                id_credito: id
            },
            dataType: 'json',
            success: function(resp) {
                if (resp.error) {
                    alert('Error: ' + resp.error);
                    return;
                }
                const data = resp.data;
                const credito = data.credito;
                const cuotas = data.cuotas;
                const pagos = data.pagos;

                let html = `
                <html>
                <head>
                    <title>Reporte de Crédito N° ${credito.id}</title>
                    <link rel="stylesheet" href="https://stackpath.bootstrapcdn.com/bootstrap/4.5.0/css/bootstrap.min.css">
                    <style>
                        body { padding: 20px; font-family: Arial, sans-serif; }
                        .header { margin-bottom: 30px; }
                        .table th, .table td { vertical-align: middle; }
                        .info-box { border: 1px solid #ddd; padding: 10px; margin-bottom: 20px; border-radius: 5px; }
                        @media print { .btn { display: none; } body { padding: 0; } }
                    </style>
                </head>
                <body>
                    <div class="container-fluid">
                        <div class="header text-center">
                            <h2>Reporte de Crédito</h2>
                            <h4>N° ${credito.id}</h4>
                        </div>
                        <div class="row">
                            <div class="col-md-6">
                                <div class="info-box">
                                    <h5>Datos del Cliente</h5>
                                    <p><strong>Razón Social:</strong> ${credito.cliente_nombre || ''}</p>
                                    <p><strong>Documento:</strong> ${credito.cliente_doc || ''}</p>
                                    <p><strong>Dirección:</strong> ${credito.direccion || ''}</p>
                                    <p><strong>Teléfono:</strong> ${credito.telefono || ''}</p>
                                </div>
                            </div>
                            <div class="col-md-6">
                                <div class="info-box">
                                    <h5>Datos del Crédito</h5>
                                    <p><strong>Fecha Crédito:</strong> ${credito.fecha_credito}</p>
                                    <p><strong>Comprobante de Venta:</strong> ${credito.serie || ''}-${credito.correlativo || ''} (${credito.fecha_venta || ''})</p>
                                    <p><strong>Monto Total Venta:</strong> ${parseFloat(credito.monto_total).toFixed(2)}</p>
                                    <p><strong>Cuota Inicial:</strong> ${parseFloat(credito.cuota_inicial).toFixed(2)}</p>
                                    <p><strong>Saldo Pendiente:</strong> ${parseFloat(credito.saldo_pendiente).toFixed(2)}</p>
                                    <p><strong>N° Cuotas:</strong> ${credito.num_cuotas} (${credito.frecuencia})</p>
                                    <p><strong>Estado:</strong> ${credito.estado}</p>
                                </div>
                            </div>
                        </div>
                        <h5>Cronograma de Cuotas</h5>
                        <table class="table table-bordered">
                            <thead><tr><th>N°</th><th>Fecha Vencimiento</th><th>Monto</th><th>Estado</th></tr></thead>
                            <tbody>`;
                cuotas.forEach(c => {
                    html += `<tr>
                        <td>${c.numero}</td>
                        <td>${c.fecha_vencimiento}</td>
                        <td>${parseFloat(c.monto).toFixed(2)}</td>
                        <td>${c.estado}</td>
                    </tr>`;
                });
                html += `</tbody></table>`;
                if (pagos.length > 0) {
                    html += `<h5>Historial de Pagos y Amortizaciones</h5>
                    <table class="table table-bordered">
                        <thead><tr><th>Fecha</th><th>Tipo</th><th>Monto</th><th>Comprobante</th><th>Observación</th></tr></thead>
                        <tbody>`;
                    pagos.forEach(p => {
                        html += `<tr>
                            <td>${p.fecha_pago}</td>
                            <td>${p.tipo === 'cuota' ? 'Pago de Cuota' : 'Amortización'}</td>
                            <td>${parseFloat(p.monto).toFixed(2)}</td>
                            <td>${p.comprobante || '-'}</td>
                            <td>${p.observacion || '-'}</td>
                        </tr>`;
                    });
                    html += `</tbody></tr>`;
                } else {
                    html += `<p>No se registraron pagos.</p>`;
                }
                html += `<p class="mt-4 text-muted">Documento generado el ${new Date().toLocaleString()}</p>
                    </div>
                </body>
                </html>`;
                const ventana = window.open('', '_blank');
                ventana.document.write(html);
                ventana.document.close();
                ventana.print();
            },
            error: function() {
                alert('Error al obtener los datos del crédito');
            }
        });
    }

    // Evento para eliminar un pago/amortización (solo admin)
    $(document).on('click', '.btn-eliminar-pago', function() {
        if (userRole !== 'admin') {
            alert('No tiene permisos para eliminar pagos');
            return;
        }
        let idPago = $(this).data('id');
        let monto = parseFloat($(this).data('monto')).toFixed(2);
        if (confirm(`¿Eliminar este pago por S/ ${monto}? El saldo del crédito se restaurará.`)) {
            $.ajax({
                url: '/allmex/ApiFacturacion/controlador/controlador.php',
                type: 'POST',
                data: {
                    accion: 'ANULAR_PAGO_CREDITO',
                    id_pago: idPago
                },
                dataType: 'json',
                success: function(resp) {
                    if (resp.success) {
                        alert('Pago eliminado correctamente');
                        tabla.ajax.reload();
                        if ($('#modalPagos').hasClass('show')) {
                            let idCredito = $('#modalPagosLabel').text().match(/\d+/);
                            if (idCredito) {
                                $('.btn-ver-pagos[data-id="' + idCredito + '"]').click();
                            }
                        }
                    } else {
                        alert('Error: ' + resp.error);
                    }
                },
                error: function() {
                    alert('Error al comunicarse con el servidor');
                }
            });
        }
    });
});
</script>