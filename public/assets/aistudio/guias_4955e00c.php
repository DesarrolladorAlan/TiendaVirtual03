<?php
require_once __DIR__ . '/../ApiFacturacion/ado/clsGuiaRemision.php';
$objGuia = new clsGuiaRemision();
$guias = $objGuia->listarGuias();
?>

<section class="content">
  <div class="container-fluid">
    <div class="card">
      <div class="card-header">
        <h3 class="card-title"><i class="fas fa-truck"></i> Guías de Remisión Electrónicas</h3>
        <div class="card-tools">
          <button class="btn btn-primary btn-sm" onclick="cargarFormGuia(0)">
            <i class="fas fa-plus"></i> Nueva Guía
          </button>
        </div>
      </div>
      <div class="card-body">
        <div class="table-responsive">
          <table id="tablaGuias" class="table table-bordered table-hover table-striped">
            <thead>
              <tr>
                <th>ID</th>
                <th>Serie</th>
                <th>Número</th>
                <th>Fecha Emisión</th>
                <th>Fecha Traslado</th>
                <th>Destinatario</th>
                <th>Total (Kg)</th>
                <th>Usuario</th>
                <th>Estado SUNAT</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              <?php foreach ($guias as $g): ?>
              <tr>
                <td><?= $g['id'] ?></td>
                <td><?= htmlspecialchars($g['serie']) ?></td>
                <td><?= htmlspecialchars($g['correlativo']) ?></td>
                <td><?= $g['fecha_emision'] ?></td>
                <td><?= $g['fecha_traslado'] ?></td>
                <td><?= htmlspecialchars($g['razon_social_destinatario']) ?></td>
                <td><?= $g['peso_total'] . ' ' . $g['unidad_peso'] ?></td>
                <td><?= htmlspecialchars($g['usuario_nombre'] ?? '') ?></td>
                <td>
                  <?php
                    $estado = $g['estado_sunat'] ?? 'pendiente';
                    $badge = '';
                    switch ($estado) {
                        case 'aceptada': $badge = 'success'; break;
                        case 'rechazada': $badge = 'danger'; break;
                        case 'no_recibida': $badge = 'warning'; break;
                        default: $badge = 'secondary';
                    }
                  ?>
                  <span class="badge badge-<?= $badge ?>"><?= ucfirst($estado) ?></span>
                </td>
                <td>
                  <button class="btn btn-info btn-sm" onclick="verPDFGuia(<?= $g['id'] ?>)">
                    <i class="fas fa-file-pdf"></i> PDF
                  </button>
                  <?php if ($estado != 'aceptada'): ?>
                  <button class="btn btn-warning btn-sm" onclick="reenviarGuia(<?= $g['id'] ?>)">
                    <i class="fas fa-sync-alt"></i> Reenviar
                  </button>
                  <?php endif; ?>
                </td>
              </tr>
              <?php endforeach; ?>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
</section>

<script>
$(document).ready(function() {
    $('#tablaGuias').DataTable({
        language: { url: '//cdn.datatables.net/plug-ins/1.13.4/i18n/es-ES.json' },
        order: [[3, 'desc']],
        pageLength: 10,
        lengthMenu: [10, 25, 50, 100]
    });
});

function cargarFormGuia(id) {
    $.ajax({
        url: '/allmex/formularios/guia_form.php',
        method: 'GET',
        data: { id: id },
        success: function(html) { $('#contenido_sistema').html(html); },
        error: function() { alert('Error al cargar el formulario'); }
    });
}

function verPDFGuia(id) {
    window.open('/allmex/ApiFacturacion/pdfGuiaRemision.php?id=' + id, '_blank');
}

function reenviarGuia(id) {
    if (confirm('¿Desea reenviar esta guía a SUNAT?')) {
        $.ajax({
            url: '/allmex/ApiFacturacion/controlador_guias.php',
            method: 'POST',
            data: { accion: 'REENVIAR_GUIA', id_guia: id },
            dataType: 'json',
            success: function(resp) {
                if (resp.success) {
                    alert('Guía reenviada correctamente. Nuevo estado: ' + resp.estado);
                    location.reload();
                } else {
                    alert('Error: ' + resp.mensaje);
                }
            },
            error: function() { alert('Error de conexión al reenviar.'); }
        });
    }
}
</script>