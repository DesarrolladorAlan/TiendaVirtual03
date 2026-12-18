<?php
// formularios/stock_general.php
require_once __DIR__ . '/../ApiFacturacion/ado/clsLocal.php';
$locales = (new clsLocal())->listar(true);
?>
<section class="content">
  <div class="container-fluid">
    <div class="card">
      <div class="card-header">
        <h3 class="card-title"><i class="fas fa-boxes"></i> Reporte de Stock</h3>
        <div class="card-tools form-inline">
          <label class="mr-2 mb-0" for="sel_local">Ver stock de:</label>
          <select id="sel_local" class="form-control form-control-sm">
            <option value="">Todos los locales (stock general)</option>
            <?php foreach ($locales as $l): ?>
              <option value="<?= (int)$l['id'] ?>"><?= htmlspecialchars($l['nombre']) ?></option>
            <?php endforeach; ?>
          </select>
        </div>
      </div>
      <div class="card-body">
        <div id="vista_general">
        <div class="table-responsive">
          <table id="tablaStockGeneral" class="table table-bordered table-hover table-striped">
            <thead>
              <tr>
                <th>Código</th>
                <th>Descripción</th>
                <th>Unidad</th>
                <th>Stock en su unidad</th>
                <th>Stock unitario</th>
                <th>Precio Venta</th>
              </tr>
            </thead>
            <tbody>
            </tbody>
          </table>
        </div>
        </div>

        <div id="vista_local" style="display:none;">
          <h5 id="titulo_local" class="mb-3"></h5>
          <p class="text-muted small">El stock se muestra en unidades de 1 (una caja de 24 cuenta como 24).</p>
          <div class="table-responsive">
            <table id="tablaStockLocal" class="table table-bordered table-hover table-striped">
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Descripción</th>
                  <th>Categoría</th>
                  <th>Presentación</th>
                  <th>Stock en su unidad</th>
                  <th>Stock unitario</th>
                  <th>Precio Venta</th>
                </tr>
              </thead>
              <tbody></tbody>
            </table>
          </div>
        </div>
      </div>
      <div class="card-footer">
        <button class="btn btn-success" id="btn_imprimir"><i class="fas fa-print"></i> Imprimir (vista)</button>
        <button class="btn btn-info" id="btn_pdf_stock"><i class="fas fa-file-pdf"></i> Generar PDF</button>
        <button class="btn btn-warning" id="btn_stock_positivo"><i class="fas fa-filter"></i> Stock > 0</button>
        <button class="btn btn-success" id="btn_pdf_stock_positivo"><i class="fas fa-file-pdf"></i> PDF Stock > 0</button>
        <button class="btn btn-secondary" onclick="history.back()"><i class="fas fa-arrow-left"></i> Salir</button>
      </div>
    </div>
  </div>
</section>

<script>
$(document).ready(function() {
    // El stock se guarda en unidades de 1; aquí también se expresa en la unidad del producto
    var ETIQUETAS = { NIU: 'Unidad', BX: 'Caja', DZN: 'Docena', KG: 'Kilogramo', ZZ: 'Servicio' };
    var ABREV = { NIU: 'Unid.', KG: 'Kg', ZZ: 'Serv.' };

    function factorDe(p) { return parseInt(p.cantidad_presentacion) || 1; }

    function presentacion(p) {
        var f = factorDe(p);
        var e = ETIQUETAS[p.unidad] || p.unidad || 'Unidad';
        return f > 1 ? e + ' x' + f : e;
    }

    // Ej.: 250 unidades de una "Caja x24" => "10 Cajas + 10 Unid."
    function stockEnSuUnidad(stock, p) {
        stock = parseFloat(stock) || 0;
        var f = factorDe(p);
        if (f <= 1) {
            return (Math.round(stock * 100) / 100) + ' ' + (ABREV[p.unidad] || ETIQUETAS[p.unidad] || p.unidad || 'Unid.');
        }
        var nombre = ETIQUETAS[p.unidad] || p.unidad || 'Caja';
        var q = Math.trunc(stock / f);
        var r = Math.round((stock - q * f) * 100) / 100;
        var txt = q + ' ' + nombre + (Math.abs(q) === 1 ? '' : 's');
        return r !== 0 ? txt + ' + ' + r + ' Unid.' : txt;
    }

    var tabla = $('#tablaStockGeneral').DataTable({
        // 🔥 IDIOMA EN LÍNEA (Traducción completa directa)
        language: {
            "decimal": "",
            "emptyTable": "No hay datos disponibles en la tabla",
            "info": "Mostrando _START_ a _END_ de _TOTAL_ registros",
            "infoEmpty": "Mostrando 0 a 0 de 0 registros",
            "infoFiltered": "(filtrado de _MAX_ registros totales)",
            "infoPostFix": "",
            "thousands": ",",
            "lengthMenu": "Mostrar _MENU_ registros",
            "loadingRecords": "Cargando...",
            "processing": "Procesando...",
            "search": "Buscar:",
            "zeroRecords": "No se encontraron resultados",
            "paginate": {
                "first": "Primero",
                "last": "Último",
                "next": "Siguiente",
                "previous": "Anterior"
            },
            "aria": {
                "sortAscending": ": Activar para ordenar la columna de manera ascendente",
                "sortDescending": ": Activar para ordenar la columna de manera descendente"
            }
        },
        processing: true,
        serverSide: false,
        ajax: {
            url: '/allmex/ApiFacturacion/controlador/controlador.php',
            type: 'POST',
            data: function(d) {
                d.accion = 'STOCK_GENERAL_PRODUCTOS';
                d.solo_stock_positivo = $('#btn_stock_positivo').hasClass('active') ? '1' : '0';
            }
        },
        columns: [
            { data: 'codigo' },
            { data: 'nombre', render: function(data, type, row) { return row.estado == 0 ? data + ' (suspendido)' : data; } },
            { data: null, render: function(data, type, row) { return presentacion(row); } },
            { data: null, render: function(data, type, row) { return type === 'display' ? stockEnSuUnidad(row.stock_actual, row) : (parseFloat(row.stock_actual) || 0); } },
            { data: 'stock_actual', render: function(data) { return Math.round((parseFloat(data) || 0) * 100) / 100; } },
            { data: 'precio', render: $.fn.dataTable.render.number(',', '.', 2, '') }
        ],
        order: [[0, 'asc']],
        pageLength: 10,
        lengthMenu: [10, 25, 50, 100]
    });

    // ---------- Vista por local ----------
    var tablaLocal = null;
    function recargarVista() {
        if ($('#sel_local').val() && tablaLocal) { tablaLocal.ajax.reload(); }
        else { tabla.ajax.reload(); }
    }

    function mostrarVistaLocal() {
        $('#vista_general').hide();
        $('#vista_local').show();
        $('#btn_pdf_stock, #btn_pdf_stock_positivo').prop('disabled', true);
        if (tablaLocal) { tablaLocal.ajax.reload(); return; }
        tablaLocal = $('#tablaStockLocal').DataTable({
            language: { url: '//cdn.datatables.net/plug-ins/1.13.4/i18n/es-ES.json' },
            processing: true,
            ajax: {
                url: '/allmex/ApiFacturacion/controlador/controlador.php',
                type: 'POST',
                data: function(d) {
                    d.accion = 'OBTENER_STOCK_LOCAL';
                    d.id = $('#sel_local').val();
                    d.solo_positivo = $('#btn_stock_positivo').hasClass('active') ? '1' : '0';
                },
                dataSrc: function(json) {
                    if (json.success === false) { alert('Error: ' + json.error); return []; }
                    $('#titulo_local').text('Stock en: ' + json.local);
                    return json.items;
                }
            },
            columns: [
                { data: 'codigo' },
                { data: 'nombre' },
                { data: 'categoria', defaultContent: '' },
                { data: null, render: function(data, type, row) { return presentacion(row); } },
                { data: null, render: function(data, type, row) { return type === 'display' ? stockEnSuUnidad(row.stock, row) : (parseFloat(row.stock) || 0); } },
                { data: 'stock', render: function(data) { return Math.round((parseFloat(data) || 0) * 100) / 100; } },
                { data: 'precio', render: $.fn.dataTable.render.number(',', '.', 2, '') }
            ],
            order: [[1, 'asc']],
            pageLength: 10,
            lengthMenu: [10, 25, 50, 100]
        });
    }

    $('#sel_local').on('change', function() {
        if ($(this).val()) {
            mostrarVistaLocal();
        } else {
            $('#vista_local').hide();
            $('#vista_general').show();
            $('#btn_pdf_stock, #btn_pdf_stock_positivo').prop('disabled', false);
            tabla.ajax.reload();
        }
    });

    // Botón Stock > 0 (toggle)
    $('#btn_stock_positivo').click(function() {
        $(this).toggleClass('active');
        if ($(this).hasClass('active')) {
            $(this).html('<i class="fas fa-filter"></i> Stock > 0 (activado)');
            $(this).addClass('btn-success').removeClass('btn-warning');
        } else {
            $(this).html('<i class="fas fa-filter"></i> Stock > 0');
            $(this).addClass('btn-warning').removeClass('btn-success');
        }
        recargarVista();
    });

    // Imprimir
    $('#btn_imprimir').click(function() {
        window.print();
    });

    // Botón para generar PDF del stock general
    $('#btn_pdf_stock').click(function() {
        var filtro = '';
        var soloPositivo = $('#btn_stock_positivo').hasClass('active') ? '1' : '0';
        var form = $('<form>', {
            action: '/allmex/ApiFacturacion/controlador/controlador.php',
            method: 'POST',
            target: '_blank'
        });
        form.append($('<input>', { type: 'hidden', name: 'accion', value: 'GENERAR_PDF_STOCK_GENERAL' }));
        form.append($('<input>', { type: 'hidden', name: 'filtro', value: filtro }));
        form.append($('<input>', { type: 'hidden', name: 'solo_stock_positivo', value: soloPositivo }));
        $('body').append(form);
        form.submit();
        form.remove();
    });

    // Botón para generar PDF solo con stock > 0
    $('#btn_pdf_stock_positivo').click(function() {
        var filtro = '';
        var form = $('<form>', {
            action: '/allmex/ApiFacturacion/controlador/controlador.php',
            method: 'POST',
            target: '_blank'
        });
        form.append($('<input>', { type: 'hidden', name: 'accion', value: 'GENERAR_PDF_STOCK_POSITIVO' }));
        form.append($('<input>', { type: 'hidden', name: 'filtro', value: filtro }));
        $('body').append(form);
        form.submit();
        form.remove();
    });
});
</script>