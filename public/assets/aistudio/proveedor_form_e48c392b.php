<?php
require_once __DIR__ . '/../ApiFacturacion/ado/clsProveedor.php';
$objProveedor = new clsProveedor();
$id = isset($_GET['id']) ? intval($_GET['id']) : null;
$proveedor = $id ? $objProveedor->obtenerProveedor($id) : null;
?>

<section class="content">
  <div class="container-fluid">
    <div class="card card-primary">
      <div class="card-header">
        <h3 class="card-title"><?= $id ? 'Editar Proveedor' : 'Nuevo Proveedor' ?></h3>
      </div>
      <form id="frmProveedor" method="post" action="/allmex/ApiFacturacion/controlador/controlador.php">
        <input type="hidden" name="accion" value="<?= $id ? 'ACTUALIZAR_PROVEEDOR' : 'GUARDAR_PROVEEDOR' ?>">
        <?php if ($id): ?>
          <input type="hidden" name="id" value="<?= $id ?>">
        <?php endif; ?>

        <div class="card-body">
          <div class="row">
            <div class="col-md-6">
              <div class="form-group">
                <label>Tipo Documento</label>
                <select class="form-control" name="tipo_documento" required>
                  <option value="6" <?= (isset($proveedor['tipo_documento']) && $proveedor['tipo_documento']=='6') ? 'selected' : '' ?>>RUC</option>
                  <option value="1" <?= (isset($proveedor['tipo_documento']) && $proveedor['tipo_documento']=='1') ? 'selected' : '' ?>>DNI</option>
                </select>
              </div>
              <div class="form-group">
                <label>Número Documento</label>
                <input type="text" class="form-control" name="documento" value="<?= $proveedor['documento'] ?? '' ?>" required>
              </div>
              <div class="form-group">
                <label>Nombre / Razón Social</label>
                <input type="text" class="form-control" name="nombre" value="<?= htmlspecialchars($proveedor['nombre'] ?? '') ?>" required>
              </div>
            </div>
            <div class="col-md-6">
              <div class="form-group">
                <label>Dirección</label>
                <input type="text" class="form-control" name="direccion" value="<?= htmlspecialchars($proveedor['direccion'] ?? '') ?>">
              </div>
              <div class="form-group">
                <label>Teléfono</label>
                <input type="text" class="form-control" name="telefono" value="<?= $proveedor['telefono'] ?? '' ?>">
              </div>
              <div class="form-group">
                <label>Email</label>
                <input type="email" class="form-control" name="email" value="<?= $proveedor['email'] ?? '' ?>">
              </div>
            </div>
          </div>
        </div>

        <div class="card-footer">
          <button type="submit" class="btn btn-primary"><i class="fas fa-save"></i> Guardar</button>
          <button type="button" class="btn btn-default" onclick="AbrirProveedores()">Cancelar</button>
        </div>
      </form>
    </div>
  </div>
</section>

<script>
$('#frmProveedor').on('submit', function(e) {
    e.preventDefault();
    var formData = $(this).serialize();
    $.ajax({
        url: $(this).attr('action'),
        type: 'POST',
        data: formData,
        success: function(response) {
            if (response.trim() === 'ok') {
                alert('Proveedor guardado correctamente');
                AbrirProveedores();
            } else {
                alert('Error: ' + response);
            }
        }
    });
});
</script>