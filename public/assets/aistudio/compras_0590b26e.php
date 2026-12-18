<?php
require_once __DIR__ . '/../ApiFacturacion/ado/clsCompra.php';
$objCompra = new clsCompra();
// Ya no se cargan todas las compras, se hará vía AJAX
?>

<section class="content">
  <div class="container-fluid">
    <div class="card">
      <div class="card-header">
        <h3 class="card-title"><i class="fas fa-shopping-cart"></i> Compras</h3>
        <div class="card-tools">
          <button class="btn btn-primary btn-sm" onclick="cargarFormCompra(0)">
            <i class="fas fa-plus"></i> Nueva Compra
          </button>
        </div>
      </div>
      <div class="card-body">
        <!-- Filtros de fecha -->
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

        <div class="table-responsive">
          <table id="tablaCompras" class="table table-bordered table-hover table-striped">
            <thead>
              <tr>
                <th>ID</th>
                <th>Tipo Doc.</th>
                <th>Serie-Número</th>
                <th>Fecha</th>
                <th>Proveedor</th>
                <th>Local</th>
                <th>Total</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              <!-- Se llenará vía AJAX -->
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
</section>

<script>
$(document).ready(function() {
    // Inicializar DataTable con filtro y deduplicación
    var tabla = $('#tablaCompras').DataTable({
        language: { url: '//cdn.datatables.net/plug-ins/1.13.4/i18n/es-ES.json' },
        processing: true,
        serverSide: false,
        ajax: {
            url: '/allmex/ApiFacturacion/controlador/controlador.php',
            type: 'POST',
            data: function(d) {
                d.accion = 'LISTAR_COMPRAS_FILTRADO';
                d.fecha_desde = $('#fecha_desde').val();
                d.fecha_hasta = $('#fecha_hasta').val();
            },
            // Función para eliminar duplicados por ID en caso de que el servidor los envíe
            dataSrc: function(json) {
                if (!json.data) return [];
                const seen = {};
                const unique = [];
                for (let i = 0; i < json.data.length; i++) {
                    const item = json.data[i];
                    if (!seen[item.id]) {
                        seen[item.id] = true;
                        unique.push(item);
                    }
                }
                return unique;
            }
        },
        columns: [
            { data: 'id' },
            { data: 'tipo_documento' },
            { data: 'serie_numero' },
            { data: 'fecha_emision' },
            { data: 'proveedor_nombre' },
            { data: 'local_nombre', defaultContent: '—' },
            { data: 'total', render: $.fn.dataTable.render.number(',', '.', 2, '') },
            { data: 'acciones_html' }
        ],
        order: [[3, 'desc']],
        pageLength: 10,
        lengthMenu: [10, 25, 50, 100]
    });

    // Botón filtrar
    $('#btn_filtrar').click(function() {
        tabla.ajax.reload();
    });
});

function cargarFormCompra(id) {
    $.ajax({
        url: '/allmex/formularios/compra_form.php',
        method: 'GET',
        data: { id: id },
        success: function(html) { $('#contenido_sistema').html(html); },
        error: function() { alert('Error al cargar el formulario'); }
    });
}

function eliminarCompra(id) {
    if (confirm('¿Está seguro de eliminar esta compra? Se revertirá el stock.')) {
        $.ajax({
            url: '/allmex/ApiFacturacion/controlador/controlador.php',
            method: 'POST',
            data: { accion: 'ELIMINAR_COMPRA', id: id },
            success: function(resp) {
                if (resp.trim() === 'ok') {
                    $('#tablaCompras').DataTable().ajax.reload();
                } else {
                    alert('Error: ' + resp);
                }
            }
        });
    }
}
</script>