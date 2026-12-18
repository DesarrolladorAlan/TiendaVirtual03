<?php
// reporte_series_stock.php
// 🔥 MISMA LÓGICA QUE KARDEX: solo series sin salida
?>
<section class="content">
  <div class="container-fluid">
    <div class="card">
      <div class="card-header">
        <h3 class="card-title"><i class="fas fa-barcode"></i> Reporte de Series en Stock (Disponibles)</h3>
      </div>
      <div class="card-body">
        <div class="row mb-3">
          <div class="col-md-4">
            <div class="info-box bg-success">
              <span class="info-box-icon"><i class="fas fa-boxes"></i></span>
              <div class="info-box-content">
                <span class="info-box-text">Total Series Disponibles</span>
                <span class="info-box-number" id="total_series">0</span>
              </div>
            </div>
          </div>
        </div>

        <div class="table-responsive">
          <table id="tablaSeriesStock" class="table table-bordered table-hover table-striped">
            <thead>
              <tr>
                <th>Fecha Compra</th>
                <th>Documento</th>
                <th>Código</th>
                <th>Descripción</th>
                <th>Serie</th>
                <th>Costo</th>
                <th>Precio Venta</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
            </tbody>
          </table>
        </div>
      </div>
      <div class="card-footer">
        <button class="btn btn-success" id="btn_imprimir"><i class="fas fa-print"></i> Imprimir (vista)</button>
        <button class="btn btn-info" id="btn_imprimir_todo"><i class="fas fa-file-pdf"></i> Imprimir Todo (PDF)</button>
        <button class="btn btn-secondary" onclick="history.back()"><i class="fas fa-arrow-left"></i> Salir</button>
      </div>
    </div>
  </div>
</section>

<script>
$(document).ready(function() {
    var tabla = $('#tablaSeriesStock').DataTable({
        // 🔥 IDIOMA EN LÍNEA (Traducción completa directa)
        language: {
            "decimal": "",
            "emptyTable": "No hay series disponibles en stock",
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
        // 🔥 Configuración de búsqueda global para que funcione con números y texto
        search: {
            search: '',
            smart: true,
            regex: false
        },
        ajax: {
            url: '/allmex/ApiFacturacion/controlador/controlador.php',
            type: 'POST',
            data: function(d) {
                d.accion = 'OBTENER_SERIES_STOCK';
            },
            dataSrc: function(json) {
                console.log('📦 Total de registros recibidos:', json.data ? json.data.length : 0);
                if (json.data) {
                    $('#total_series').text(json.data.length);
                }
                return json.data || [];
            }
        },
        columns: [
            { data: 'fecha_compra' },
            { data: 'documento' },
            { 
                data: 'producto_codigo',
                // 🔥 Forzar a string para que la búsqueda global lo encuentre
                render: function(data) {
                    return data !== undefined && data !== null ? String(data) : '';
                }
            },
            { data: 'producto_descripcion' },
            { 
                data: 'serie_articulo', 
                className: 'text-center font-weight-bold',
                render: function(data) {
                    return data !== undefined && data !== null ? String(data) : '';
                }
            },
            { 
                data: 'costo', 
                render: $.fn.dataTable.render.number(',', '.', 2, 'S/ ')
            },
            { 
                data: 'precio_venta', 
                render: $.fn.dataTable.render.number(',', '.', 2, 'S/ ')
            },
            {
                data: null,
                render: function() {
                    return '<span class="badge badge-success"><i class="fas fa-check-circle"></i> Disponible</span>';
                },
                orderable: false,
                className: 'text-center',
                width: '100px'
            }
        ],
        order: [[0, 'desc']],
        pageLength: 10,
        lengthMenu: [10, 25, 50, 100, -1],
        // 🔥 Configuración de columnas para búsqueda global
        columnDefs: [
            {
                targets: [2], // Columna "Código"
                render: function(data) {
                    return data !== undefined && data !== null ? String(data) : '';
                }
            },
            {
                targets: [4], // Columna "Serie"
                render: function(data) {
                    return data !== undefined && data !== null ? String(data) : '';
                }
            }
        ]
    });

    // 🔥 Forzar que el input de búsqueda esté vacío al cargar
    setTimeout(function() {
        $('.dataTables_filter input').val('').trigger('keyup');
    }, 300);

    // 🔥 Depuración: mostrar los primeros 5 registros en consola
    tabla.on('xhr.dt', function(e, settings, json, xhr) {
        if (json && json.data) {
            console.log('📋 Primeros 5 registros:', json.data.slice(0, 5));
        }
    });

    $('#btn_imprimir').click(function() {
        window.print();
    });

    $('#btn_imprimir_todo').click(function() {
        var url = '/allmex/ApiFacturacion/controlador/controlador.php';
        var params = { accion: 'GENERAR_PDF_SERIES_STOCK' };
        var form = $('<form>', { action: url, method: 'POST', target: '_blank' });
        $.each(params, function(key, value) {
            $('<input>').attr({ type: 'hidden', name: key, value: value }).appendTo(form);
        });
        form.appendTo('body').submit();
        form.remove();
    });
});
</script>

<style>
@media print {
    .card-footer, .dataTables_filter, .dataTables_length, .dataTables_info, .dataTables_paginate {
        display: none !important;
    }
    .table { font-size: 11px; }
    .badge-success {
        color: white !important;
        background-color: #28a745 !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
    }
    .info-box { border: 1px solid #ddd; padding: 15px; margin-bottom: 15px; }
}
</style>