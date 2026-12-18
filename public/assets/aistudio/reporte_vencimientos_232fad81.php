<?php
// reporte_vencimientos.php
session_start();
$userRole = $_SESSION['rol'] ?? 'vendedor';
?>
<section class="content">
  <div class="card">
    <div class="card-header">
      <h3 class="card-title"><i class="fas fa-calendar-exclamation"></i> Reporte de Vencimientos de Créditos</h3>
      <div class="card-tools">
        <button class="btn btn-secondary btn-sm" onclick="history.back()">Salir</button>
      </div>
    </div>
    <div class="card-body">
      <div class="row">
        <div class="col-md-3">
          <div class="form-group">
            <label>Tipo de reporte</label>
            <select id="tipo_reporte" class="form-control">
              <option value="vencidas">Cuotas vencidas</option>
              <option value="proximas">Próximas a vencer</option>
              <option value="ambas">Ambas</option>
            </select>
          </div>
        </div>
        <div class="col-md-3">
          <div class="form-group">
            <label>Próximos días (para próximas)</label>
            <input type="number" id="dias_proximos" class="form-control" value="7" min="1">
          </div>
        </div>
        <div class="col-md-3">
          <div class="form-group">
            <label>Rango personalizado (opcional)</label>
            <input type="date" id="fecha_desde" class="form-control" placeholder="Desde">
            <input type="date" id="fecha_hasta" class="form-control mt-1" placeholder="Hasta">
          </div>
        </div>
        <div class="col-md-3">
          <div class="form-group">
            <label>&nbsp;</label>
            <button id="btn_generar" class="btn btn-primary btn-block"><i class="fas fa-chart-line"></i> Generar</button>
          </div>
        </div>
      </div>
      <div class="mt-3">
        <div class="row mb-2">
          <div class="col-md-12 text-right">
            <button id="btn_exportar_pdf" class="btn btn-success"><i class="fas fa-file-pdf"></i> Exportar a PDF</button>
          </div>
        </div>
        <div class="table-responsive">
          <table id="tabla_vencimientos" class="table table-bordered table-striped">
            <thead>
              <tr>
                <th>ID Crédito</th>
                <th>Cliente</th>
                <th>Documento</th>
                <th>N° Cuota</th>
                <th>Fecha Vencimiento</th>
                <th>Monto Cuota</th>
                <th>Días Atraso</th>
                <th>Estado Cuota</th>
                <th>Saldo Pendiente</th>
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
    var tabla = $('#tabla_vencimientos').DataTable({
        processing: true,
        serverSide: false,
        language: { url: '//cdn.datatables.net/plug-ins/1.13.4/i18n/es-ES.json' },
        order: [[4, 'asc']],
        dom: 'Bfrtip',
        buttons: [],
        // 🔥 Definición explícita de columnas para mapear correctamente las claves devueltas
        columns: [
            { data: 'credito_id' },
            { data: 'cliente_nombre' },
            { data: 'cliente_doc' },
            { data: 'nro_cuota' },
            { data: 'fecha_vencimiento' },
            { 
                data: 'monto_cuota',
                render: function(data) { return parseFloat(data).toFixed(2); }
            },
            { 
                data: 'dias_atraso',
                render: function(data) { return data > 0 ? data : 0; }
            },
            { data: 'estado_cuota' },
            { 
                data: 'saldo_pendiente',
                render: function(data) { return parseFloat(data).toFixed(2); }
            }
        ]
    });

    function cargarReporte() {
        var tipo = $('#tipo_reporte').val();
        var dias = $('#dias_proximos').val();
        var desde = $('#fecha_desde').val();
        var hasta = $('#fecha_hasta').val();

        $.ajax({
            url: '/allmex/ApiFacturacion/controlador/controlador.php',
            type: 'POST',
            data: {
                accion: 'OBTENER_REPORTE_VENCIMIENTOS',
                tipo: tipo,
                dias_proximos: dias,
                fecha_desde: desde,
                fecha_hasta: hasta
            },
            dataType: 'json',
            success: function(resp) {
                if (resp.error) {
                    alert('Error: ' + resp.error);
                    tabla.clear().draw();
                    return;
                }
                if (resp.data && resp.data.length) {
                    tabla.clear().rows.add(resp.data).draw();
                } else {
                    tabla.clear().draw();
                    alert('No se encontraron cuotas para los criterios seleccionados.');
                }
            },
            error: function(xhr, status, error) {
                console.error('Error en AJAX:', xhr.responseText);
                alert('Error al cargar el reporte: ' + error);
            }
        });
    }

    $('#btn_generar').click(cargarReporte);

    $('#btn_exportar_pdf').click(function() {
        var tipo = $('#tipo_reporte').val();
        var dias = $('#dias_proximos').val();
        var desde = $('#fecha_desde').val();
        var hasta = $('#fecha_hasta').val();

        var params = new URLSearchParams({
            accion: 'OBTENER_REPORTE_VENCIMIENTOS',
            tipo: tipo,
            dias_proximos: dias,
            fecha_desde: desde,
            fecha_hasta: hasta,
            exportar: 1
        });

        window.open('/allmex/ApiFacturacion/controlador/controlador.php?' + params.toString(), '_blank');
    });

    // Cargar al inicio
    cargarReporte();
});
</script>