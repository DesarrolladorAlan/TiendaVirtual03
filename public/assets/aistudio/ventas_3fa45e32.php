<?php
if (session_status() === PHP_SESSION_NONE) { session_start(); }
$esAdmin = ($_SESSION['rol'] ?? '') === 'admin';
require_once __DIR__ . '/../ApiFacturacion/ado/clsVenta.php';
$objVenta = new clsVenta();
?>

<style>
/* ============================================================
   TABLA DE VENTAS — Compacta, botones anchos y 100% responsiva
   ============================================================ */
#tablaVentas {
    width: 100% !important;
    table-layout: fixed;
    font-size: 0.78rem;
}

#tablaVentas th,
#tablaVentas td {
    padding: 0.25rem 0.3rem !important;
    vertical-align: middle;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

#tablaVentas thead th {
    font-size: 0.72rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.02em;
}

/* Anchos ajustados */
#tablaVentas th:nth-child(1)  { width: 3%;  }
#tablaVentas th:nth-child(2)  { width: 5%;  }
#tablaVentas th:nth-child(3)  { width: 7%;  }
#tablaVentas th:nth-child(4)  { width: 6%;  }
#tablaVentas th:nth-child(5)  { width: 15%; }
#tablaVentas th:nth-child(6)  { width: 6%;  }
#tablaVentas th:nth-child(7)  { width: 7%;  }
#tablaVentas th:nth-child(8),
#tablaVentas th:nth-child(9),
#tablaVentas th:nth-child(10),
#tablaVentas th:nth-child(11) { width: 5%; }
#tablaVentas th:nth-child(12) { width: 6%;  }
#tablaVentas th:nth-child(13) { width: 26%; }

/* ============================================================
   Columna Acciones: Botones adaptables
   ============================================================ */
#tablaVentas td:last-child {
    white-space: nowrap !important;
    overflow: visible !important;
    text-overflow: clip !important;
    padding: 0.2rem 0.25rem !important;
    text-align: center;
}

#tablaVentas td:last-child .btn {
    display: inline-flex !important;
    align-items: center;
    justify-content: center;
    padding: 0.15rem 0.4rem !important;
    font-size: 0.7rem !important;
    line-height: 1.2 !important;
    margin: 0 1px 0 0 !important;
    border-radius: 3px;
    height: 24px !important;
}

/* Botones que solo tienen íconos (como el ojito o el PDF) */
#tablaVentas td:last-child .btn:not(:has(span)):not(:contains("Facturar")):not(:contains("Boletear")):not(:contains("Eliminar")) {
    width: 24px !important;
    padding: 0 !important;
}

#tablaVentas td:last-child .btn i {
    font-size: 0.75rem !important;
    margin-right: 3px;
}

#tablaVentas td:last-child .btn i:only-child {
    margin-right: 0;
}

#tablaVentas td .btn {
    padding: 0.12rem 0.35rem !important;
    font-size: 0.68rem !important;
    line-height: 1.15 !important;
    margin: 0 1px 1px 0 !important;
}

/* Cliente: permitir 2 líneas */
#tablaVentas td:nth-child(5) {
    white-space: normal;
    word-break: break-word;
    line-height: 1.15;
    max-height: 2.6em;
    overflow: hidden;
    display: table-cell;
}

/* Entrega / Forma Pago / Pago Verif.: permitir wrap */
#tablaVentas td:nth-child(8),
#tablaVentas td:nth-child(9),
#tablaVentas td:nth-child(10),
#tablaVentas td:nth-child(11) {
    white-space: normal;
    word-break: break-word;
    line-height: 1.15;
}

.badge-pago-si { background-color: #28a745; color:#fff; }
.badge-pago-no { background-color: #6c757d; color:#fff; }
.badge-pago-pend { background-color: #ffc107; color:#212529; }

/* Contenedor DataTables (para que no se corte el tooltip o dropdown) */
.dataTables_wrapper, .dataTables_scrollBody {
    overflow: visible !important;
}


/* ============================================================
   RESPONSIVIDAD (Tablets y Celulares)
   ============================================================ */

/* Monitores medianos / Laptops pequeñas */
@media (max-width: 1366px) {
    #tablaVentas { font-size: 0.74rem; }
    #tablaVentas th, #tablaVentas td { padding: 0.2rem 0.2rem !important; }
    #tablaVentas td:last-child .btn {
        padding: 0.1rem 0.3rem !important;
        font-size: 0.65rem !important;
    }
    #tablaVentas td:last-child .btn i {
        font-size: 0.7rem !important;
    }
}

/* 📱 TABLETS Y CELULARES (Menos de 992px) */
@media (max-width: 991px) {
    /* Forzamos la tabla a ser más ancha que la pantalla para que haya scroll */
    #tablaVentas {
        table-layout: auto !important; /* Dejamos que el navegador calcule el ancho según el contenido */
        min-width: 1000px; /* Ancho mínimo para que no se aplasten las columnas */
        font-size: 0.8rem;
    }

    /* En móvil, restauramos el scroll horizontal nativo */
    .table-responsive {
        overflow-x: auto !important;
        -webkit-overflow-scrolling: touch; /* Scroll suave en iOS */
    }

    /* Anulamos los overflow visible solo en móvil para que funcione el scroll */
    .dataTables_wrapper, .dataTables_scrollBody {
        overflow: visible !important;
    }
    
    /* Evitamos que los botones se desborden de la celda en móvil */
    #tablaVentas th, #tablaVentas td {
        white-space: nowrap !important; 
        overflow: visible !important; 
    }
}
</style>

<section class="content">
  <div class="container-fluid">
    <div class="card">
      <div class="card-header">
        <h3 class="card-title"><i class="fas fa-file-invoice"></i> Comprobantes de Venta</h3>
        <div class="card-tools">
          <button class="btn btn-success btn-sm" onclick="exportarExcel()">
            <i class="fas fa-file-excel"></i> Exportar a Excel
          </button>
          <button class="btn btn-danger btn-sm" onclick="generarPDFVentas()">
            <i class="fas fa-file-pdf"></i> Generar PDF
          </button>
          <button class="btn btn-primary btn-sm" onclick="cargarFormVenta(0)">
            <i class="fas fa-plus"></i> Nueva Venta
          </button>
        </div>
      </div>
      <div class="card-body">
        <div class="row mb-3">
          <div class="col-md-3">
            <label>Fecha Desde</label>
            <input type="date" id="fecha_desde" class="form-control" value="<?php echo date('Y-m-01'); ?>">
          </div>
          <div class="col-md-3">
            <label>Fecha Hasta</label>
            <input type="date" id="fecha_hasta" class="form-control" value="<?php echo date('Y-m-d'); ?>">
          </div>
          <div class="col-md-2">
            <label>&nbsp;</label>
            <button id="btn_filtrar" class="btn btn-primary form-control"><i class="fas fa-search"></i> Buscar</button>
          </div>
        </div>

        <div class="table-responsive" style="width: 100%;">
          <table id="tablaVentas" class="table table-bordered table-hover table-striped">
            <thead>
              <tr>
                <th>ID</th>
                <th>Tipo</th>
                <th>Serie-Nro</th>
                <th>Fecha</th>
                <th>Cliente</th>
                <th>Total</th>
                <th>Usuario</th>
                <?php if ($esAdmin): ?><th>Local</th><?php endif; ?>
                <th>Entrega</th>
                <th>Forma Pago</th>
                <th>Pago Verif.</th>
                <th>Estado SUNAT</th>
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

<script>
$(document).ready(function() {
    var columnas = [
        { data: 'id' },
        { data: 'tipo' },
        { data: 'serie_numero' },
        { data: 'fecha_emision' },
        { data: 'cliente_nombre' },
        { data: 'total' },
        { data: 'usuario_nombre' }
    ];
    <?php if ($esAdmin): ?>
    columnas.push({ data: 'local_nombre', defaultContent: '—' });
    <?php endif; ?>
    columnas.push({ data: 'entrega_html', defaultContent: '—' });
    columnas.push({ data: 'pago_html', defaultContent: '—' });
    columnas.push({ data: 'pago_verificado_html', defaultContent: '—' });
    columnas.push({ data: 'estado_html' });
    columnas.push({ data: 'acciones_html' });

    var tabla = $('#tablaVentas').DataTable({
        language: { url: '//cdn.datatables.net/plug-ins/1.13.4/i18n/es-ES.json' },
        order: [[3, 'desc']],
        pageLength: 10,
        lengthMenu: [10, 25, 50, 100],
        data: [],
        columns: columnas,
        autoWidth: false,
        // En móvil le decimos a DataTables que no aplique los anchos fijos
        columnDefs: [
            { targets: 0,  width: '3%'  },
            { targets: 1,  width: '5%'  },
            { targets: 2,  width: '7%'  },
            { targets: 3,  width: '6%'  },
            { targets: 4,  width: '15%' },
            { targets: 5,  width: '6%'  },
            { targets: 6,  width: '7%'  },
            { targets: 7,  width: '5%'  },
            { targets: 8,  width: '5%'  },
            { targets: 9,  width: '5%'  },
            { targets: 10, width: '5%'  },
            { targets: 11, width: '6%'  },
            { targets: -1, width: '26%', className: 'text-center' }
        ]
    });

    window._tablaVentas = tabla;
    cargarVentas();

    $('#btn_filtrar').click(function() { cargarVentas(); });

    function cargarVentas() {
        var fecha_desde = $('#fecha_desde').val();
        var fecha_hasta = $('#fecha_hasta').val();

        $.ajax({
            url: '/allmex/ApiFacturacion/controlador/controlador.php',
            method: 'POST',
            data: { accion: 'LISTAR_VENTAS_FILTRADO', fecha_desde: fecha_desde, fecha_hasta: fecha_hasta },
            dataType: 'json',
            success: function(resp) {
                if (resp.data) {
                    tabla.clear();
                    tabla.rows.add(resp.data);
                    tabla.draw();
                } else {
                    tabla.clear().draw();
                    alert('No se encontraron ventas en el rango seleccionado.');
                }
            },
            error: function() { alert('Error al cargar las ventas'); }
        });
    }

    window.recargarVentas = cargarVentas;
});

// -------- Carga de formulario (factura/boleta/proforma) --------
function cargarFormVenta(id) {
    if (id > 0) {
        $.ajax({
            url: '/allmex/ApiFacturacion/controlador/controlador.php',
            method: 'POST',
            data: { accion: 'OBTENER_TIPO_COMPROBANTE', id: id },
            dataType: 'json',
            success: function(resp) {
                if (resp.tipocomp == '10') {
                    cargarProforma(id);
                } else {
                    cargarFactura(id);
                }
            },
            error: function() { alert('Error al obtener el tipo de comprobante'); }
        });
    } else {
        cargarProforma(0);
    }
}

function cargarFactura(id) {
    $.ajax({
        url: '/allmex/formularios/factura.php',
        method: 'GET',
        data: { id: id },
        success: function(html) { inyectarFormulario(html); },
        error: function() { alert('Error al cargar el formulario de factura'); }
    });
}

function cargarProforma(id) {
    $.ajax({
        url: '/allmex/formularios/proforma.php',
        method: 'GET',
        data: { id: id },
        success: function(html) { inyectarFormulario(html); },
        error: function() { alert('Error al cargar el formulario de proforma'); }
    });
}

function inyectarFormulario(html) {
    var $c = $('#contenido_sistema');
    $c.html(html);
    $c.find('script').each(function() {
        $.globalEval(this.text || this.textContent || this.innerHTML || '');
    });
    if (typeof limpiarOverlays === 'function') limpiarOverlays();
}

// ==================================================================
// NUEVAS FUNCIONES: Facturar / Boletear desde una PROFORMA
// ==================================================================
function facturarProforma(idProforma) {
    convertirProformaATipo(idProforma, '01');
}

function boletearProforma(idProforma) {
    convertirProformaATipo(idProforma, '03');
}

function convertirProformaATipo(idProforma, tipoDestino) {
    var nombre = (tipoDestino === '01') ? 'FACTURA' : 'BOLETA';
    if (!confirm('¿Emitir ' + nombre + ' a partir de esta proforma?\nSe heredarán productos, cantidades, series, cliente y pago.')) {
        return;
    }

    var url = (tipoDestino === '01')
        ? '/allmex/formularios/factura.php'
        : '/allmex/formularios/boleta.php';

    $.ajax({
        url: url,
        method: 'GET',
        data: { proforma_id: idProforma, tipo: tipoDestino },
        success: function(html) { inyectarFormulario(html); },
        error: function() { alert('Error al cargar el formulario'); }
    });
}

// -------- Utilidades --------
function verPDF(origen, id, tipocomp) {
    let url;
    if (origen === 'venta') {
        if (tipocomp === '01') url = '/allmex/ApiFacturacion/pdfFacturaElectronica.php';
        else if (tipocomp === '03') url = '/allmex/ApiFacturacion/pdfBoletaElectronica.php';
        else if (tipocomp === '10' || tipocomp === 'PP') url = '/allmex/ApiFacturacion/pdfProforma.php';
        else url = '/allmex/ApiFacturacion/pdfFacturaElectronica.php';
    } else {
        url = '/allmex/ApiFacturacion/pdfNotaCredito.php';
    }
    window.open(url + '?id=' + id, '_blank');
}

function reenviarVenta(id) {
    if (confirm('¿Reenviar este comprobante a SUNAT?')) {
        $.ajax({
            url: '/allmex/ApiFacturacion/controlador/controlador.php',
            method: 'POST',
            data: { accion: 'REENVIAR_VENTA', id_venta: id },
            dataType: 'json',
            success: function(resp) {
                if (resp.success) {
                    alert('Comprobante reenviado. Nuevo estado: ' + resp.estado);
                    if (window.recargarVentas) window.recargarVentas();
                } else {
                    if (resp.mensaje && resp.mensaje.includes('ya fue aceptado')) {
                        alert(resp.mensaje);
                        if (window.recargarVentas) window.recargarVentas();
                    } else {
                        alert('Error: ' + resp.mensaje);
                    }
                }
            },
            error: function() { alert('Error de conexión'); }
        });
    }
}

function exportarExcel() {
    var fd = $('#fecha_desde').val(), fh = $('#fecha_hasta').val();
    window.location.href = '/allmex/ApiFacturacion/exportar_ventas_excel.php?fecha_desde=' + fd + '&fecha_hasta=' + fh;
}

function convertirProforma(id) {
    if (confirm('¿Convertir esta proforma a comprobante electrónico?')) {
        $.ajax({
            url: '/allmex/ApiFacturacion/controlador/controlador.php',
            method: 'POST',
            data: { accion: 'OBTENER_PROFORMA_PARA_CONVERTIR', id: id },
            dataType: 'json',
            success: function(resp) {
                if (!resp.success) { alert('Error: ' + resp.error); return; }
                var tipo = resp.proforma.forma_pago;
                if (confirm('¿Emitir FACTURA?\nCancelar = emitir BOLETA')) convertirProformaATipo(id, '01');
                else convertirProformaATipo(id, '03');
            },
            error: function() { alert('Error de conexión'); }
        });
    }
}

function editarProforma(id) { cargarProforma(id); }

function eliminarProforma(id) {
    if (confirm('¿Eliminar esta proforma? Esta acción no se puede deshacer.')) {
        $.ajax({
            url: '/allmex/ApiFacturacion/controlador/controlador.php',
            method: 'POST',
            data: { accion: 'ELIMINAR_PROFORMA', id: id },
            dataType: 'json',
            success: function(resp) {
                if (resp.success) {
                    alert('Proforma eliminada correctamente');
                    if (window.recargarVentas) window.recargarVentas();
                } else {
                    alert('Error: ' + resp.error);
                }
            },
            error: function() { alert('Error al eliminar'); }
        });
    }
}

function generarPDFVentas() {
    var fd = $('#fecha_desde').val(), fh = $('#fecha_hasta').val();
    if (!fd || !fh) { alert('Seleccione un rango de fechas'); return; }
    var form = $('<form>', { action: '/allmex/ApiFacturacion/controlador/controlador.php', method: 'POST', target: '_blank' });
    form.append($('<input>', { type: 'hidden', name: 'accion', value: 'GENERAR_PDF_VENTAS' }));
    form.append($('<input>', { type: 'hidden', name: 'fecha_desde', value: fd }));
    form.append($('<input>', { type: 'hidden', name: 'fecha_hasta', value: fh }));
    $('body').append(form); form.submit(); form.remove();
}

function verificarPago(id, estado) {
    $.ajax({
        url: '/allmex/ApiFacturacion/controlador/controlador.php',
        method: 'POST',
        data: { accion: 'VERIFICAR_PAGO', id: id, estado: estado },
        dataType: 'json',
        success: function(resp) {
            if (resp.success) { if (window.recargarVentas) window.recargarVentas(); }
            else alert('Error: ' + resp.error);
        },
        error: function() { alert('Error de conexión'); }
    });
}

// ==================================================================
// NUEVAS: Ver entrega, ver formas de pago, ver archivo adjunto
// ==================================================================
function verEntrega(id) {
    $.ajax({
        url: '/allmex/ApiFacturacion/controlador/controlador.php',
        method: 'POST',
        data: { accion: 'OBTENER_ENTREGA_VENTA', id: id },
        dataType: 'json',
        success: function(resp) {
            if (!resp.success) { alert('Error: ' + (resp.error || 'No se pudo obtener la entrega')); return; }
            var d = resp.data || {};
            var html = ''
                + '<div style="text-align:left">'
                + '<p><b>Tipo de entrega:</b> ' + (d.entrega_tipo || '—') + '</p>'
                + '<p><b>Local:</b> ' + (d.entrega_local_nombre || '—') + '</p>'
                + '<p><b>Detalle:</b> ' + (d.entrega_detalle || '—') + '</p>'
                + '</div>';
            mostrarModal('Lugar de Entrega', html);
        },
        error: function() { alert('Error de conexión'); }
    });
}

function verFormasPago(id) {
    $.ajax({
        url: '/allmex/ApiFacturacion/controlador/controlador.php',
        method: 'POST',
        data: { accion: 'LISTAR_FORMAS_PAGO_VENTA', id: id },
        dataType: 'json',
        success: function(resp) {
            if (!resp.success) { alert('Error: ' + (resp.error || 'No se pudo obtener las formas de pago')); return; }
            var items = resp.data || [];
            if (items.length === 0) {
                mostrarModal('Formas de Pago', '<p class="text-muted">No hay formas de pago registradas.</p>');
                return;
            }
            var html = '<table class="table table-sm table-bordered" style="text-align:left">'
                + '<thead><tr><th>Forma</th><th>Monto</th><th>N° Operación</th><th>Archivo</th></tr></thead><tbody>';
            items.forEach(function(it) {
                var archivoCell = '—';
                if (it.archivo) {
                    var url = '/allmex/ApiFacturacion/controlador/controlador.php?accion=DESCARGAR_ARCHIVO_PAGO&id=' + encodeURIComponent(it.id);
                    var nombre = it.archivo_nombre || it.archivo;
                    archivoCell = '<a href="' + url + '" target="_blank" class="btn btn-xs btn-info">'
                        + '<i class="fas fa-paperclip"></i> ' + escapeHtml(nombre) + '</a>';
                }
                html += '<tr>'
                    + '<td>' + escapeHtml(it.forma || '') + '</td>'
                    + '<td>' + (it.monto || '0.00') + '</td>'
                    + '<td>' + escapeHtml(it.nro_operacion || '—') + '</td>'
                    + '<td>' + archivoCell + '</td>'
                    + '</tr>';
            });
            html += '</tbody></table>';
            mostrarModal('Formas de Pago', html);
        },
        error: function() { alert('Error de conexión'); }
    });
}

function verArchivoPago(ventaId) {
    $.ajax({
        url: '/allmex/ApiFacturacion/controlador/controlador.php',
        method: 'POST',
        data: { accion: 'LISTAR_FORMAS_PAGO_VENTA', id: ventaId },
        dataType: 'json',
        success: function(resp) {
            if (!resp.success) { alert('Error: ' + (resp.error || '')); return; }
            var items = (resp.data || []).filter(function(it) { return !!it.archivo; });
            if (items.length === 0) {
                alert('Esta venta no tiene archivos adjuntos en las formas de pago.');
                return;
            }
            
            var base = '/allmex/ApiFacturacion/controlador/controlador.php?accion=DESCARGAR_ARCHIVO_PAGO&id=';
            
            if (items.length === 1) {
                window.open(base + encodeURIComponent(items[0].id), '_blank');
                return;
            }
            
            var html = '<ul style="text-align:left">';
            items.forEach(function(it) {
                var nombre = it.archivo_nombre || it.archivo;
                html += '<li><a href="' + base + encodeURIComponent(it.id) + '" target="_blank">' + escapeHtml(nombre) + '</a></li>';
            });
            html += '</ul>';
            mostrarModal('Archivos adjuntos de pago', html);
        },
        error: function() { alert('Error de conexión'); }
    });
}

// Helpers
function escapeHtml(s) {
    return String(s == null ? '' : s)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function mostrarModal(titulo, contenidoHtml) {
    $('#modalInfoVenta').remove();
    var modal = ''
        + '<div class="modal fade" id="modalInfoVenta" tabindex="-1" role="dialog">'
        + '  <div class="modal-dialog" role="document">'
        + '    <div class="modal-content">'
        + '      <div class="modal-header">'
        + '        <h5 class="modal-title">' + escapeHtml(titulo) + '</h5>'
        + '        <button type="button" class="close" data-dismiss="modal">&times;</button>'
        + '      </div>'
        + '      <div class="modal-body">' + contenidoHtml + '</div>'
        + '      <div class="modal-footer">'
        + '        <button type="button" class="btn btn-secondary" data-dismiss="modal">Cerrar</button>'
        + '      </div>'
        + '    </div>'
        + '  </div>'
        + '</div>';
    $('body').append(modal);
    $('#modalInfoVenta').modal('show');
}
</script>