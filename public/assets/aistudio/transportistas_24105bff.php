<?php
// transportistas.php
require_once '../ApiFacturacion/ado/clsTransportista.php';
$obj = new clsTransportista();
$listado = $obj->listar();
?>
<section class="content">
  <div class="container-fluid">
    <div class="card">
      <div class="card-header">
        <h3 class="card-title"><i class="fas fa-truck"></i> Transportistas</h3>
        <div class="card-tools">
          <button type="button" class="btn btn-success btn-sm" onclick="abrirModalTransportista()">
            <i class="fa fa-plus"></i> Nuevo Transportista
          </button>
        </div>
      </div>
      <div class="card-body">
        <table class="table table-bordered table-hover" id="tablaTransportistas">
          <thead>
            <tr>
              <th>RUC</th>
              <th>Razón Social</th>
              <th>Dirección</th>
              <th>Ubigeo</th>
              <th>Registro MTC</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            <?php foreach ($listado as $t): ?>
            <tr>
              <td><?= $t['ruc'] ?></td>
              <td><?= htmlspecialchars($t['razon_social']) ?></td>
              <td><?= htmlspecialchars($t['direccion'] ?? '') ?></td>
              <td><?= $t['ubigeo'] ?? '' ?></td>
              <td><?= $t['registro_mtc'] ?? '' ?></td>
              <td>
                <button class="btn btn-warning btn-sm" onclick="editarTransportista(<?= $t['id'] ?>)">
                  <i class="fa fa-edit"></i>
                </button>
                <button class="btn btn-danger btn-sm" onclick="eliminarTransportista(<?= $t['id'] ?>)">
                  <i class="fa fa-trash"></i>
                </button>
              </td>
            </tr>
            <?php endforeach; ?>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</section>

<!-- Modal para transportista -->
<div class="modal fade" id="modalTransportista" tabindex="-1">
  <div class="modal-dialog">
    <div class="modal-content">
      <div class="modal-header">
        <h5 class="modal-title">Transportista</h5>
        <button type="button" class="close" data-dismiss="modal">&times;</button>
      </div>
      <div class="modal-body">
        <form id="frmTransportista">
          <input type="hidden" name="id" id="transportista_id">
          <div class="form-group">
            <label>RUC *</label>
            <input type="text" class="form-control" name="ruc" id="ruc" maxlength="11" required>
          </div>
          <div class="form-group">
            <label>Razón Social *</label>
            <input type="text" class="form-control" name="razon_social" id="razon_social" required>
          </div>
          <div class="form-group">
            <label>Dirección</label>
            <input type="text" class="form-control" name="direccion" id="direccion">
          </div>
          <div class="form-group">
            <label>Ubigeo</label>
            <input type="text" class="form-control" name="ubigeo" id="ubigeo" maxlength="6">
          </div>
          <div class="form-group">
            <label>Registro MTC</label>
            <input type="text" class="form-control" name="registro_mtc" id="registro_mtc">
          </div>
        </form>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-primary" onclick="guardarTransportista()">Guardar</button>
        <button type="button" class="btn btn-secondary" data-dismiss="modal">Cancelar</button>
      </div>
    </div>
  </div>
</div>

<script>
function abrirModalTransportista() {
    $('#transportista_id').val('');
    $('#frmTransportista')[0].reset();
    $('#modalTransportista').modal('show');
}

function editarTransportista(id) {
    $.ajax({
        url: '/allmex/ApiFacturacion/controlador/controlador.php',
        method: 'POST',
        data: { accion: 'OBTENER_TRANSPORTISTA', id: id },
        success: function(data) {
            let t = JSON.parse(data);
            $('#transportista_id').val(t.id);
            $('#ruc').val(t.ruc);
            $('#razon_social').val(t.razon_social);
            $('#direccion').val(t.direccion || '');
            $('#ubigeo').val(t.ubigeo || '');
            $('#registro_mtc').val(t.registro_mtc || '');
            $('#modalTransportista').modal('show');
        }
    });
}

function guardarTransportista() {
    let data = $('#frmTransportista').serialize() + '&accion=GUARDAR_TRANSPORTISTA';
    $.ajax({
        url: '/allmex/ApiFacturacion/controlador/controlador.php',
        method: 'POST',
        data: data,
        success: function(response) {
            let res = JSON.parse(response);
            if (res.success) {
                alert('Guardado correctamente');
                location.reload();
            } else {
                alert('Error al guardar');
            }
        }
    });
}

function eliminarTransportista(id) {
    if (confirm('¿Eliminar transportista?')) {
        $.ajax({
            url: '/allmex/ApiFacturacion/controlador/controlador.php',
            method: 'POST',
            data: { accion: 'ELIMINAR_TRANSPORTISTA', id: id },
            success: function(response) {
                let res = JSON.parse(response);
                if (res.success) {
                    alert('Eliminado');
                    location.reload();
                } else {
                    alert('Error');
                }
            }
        });
    }
}
</script>