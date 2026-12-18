<?php
require_once __DIR__ . '/../ApiFacturacion/ado/clsProveedor.php';
$objProveedor = new clsProveedor();
$proveedores = $objProveedor->listarProveedores();
?>

<section class="content">
  <div class="container-fluid">
    <div class="card">
      <div class="card-header">
        <h3 class="card-title"><i class="fas fa-truck"></i> Proveedores</h3>
        <div class="card-tools">
          <button class="btn btn-primary btn-sm" onclick="cargarFormProveedor(0)">
            <i class="fas fa-plus"></i> Nuevo Proveedor
          </button>
        </div>
      </div>
      <div class="card-body">
        <div class="table-responsive">
          <table id="tablaProveedores" class="table table-bordered table-hover table-striped">
            <thead>
              <tr>
                <th>ID</th>
                <th>Documento</th>
                <th>Nombre</th>
                <th>Dirección</th>
                <th>Teléfono</th>
                <th>Email</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              <?php foreach ($proveedores as $p): ?>
              <tr>
                <td><?= $p['id'] ?></td>
                <td><?= $p['tipo_documento'] . ' ' . $p['documento'] ?></td>
                <td><?= htmlspecialchars($p['nombre']) ?></td>
                <td><?= htmlspecialchars($p['direccion']) ?></td>
                <td><?= $p['telefono'] ?? '' ?></td>
                <td><?= $p['email'] ?? '' ?></td>
                <td>
                  <button class="btn btn-info btn-sm" onclick="cargarFormProveedor(<?= $p['id'] ?>)">
                    <i class="fas fa-edit"></i>
                  </button>
                  <button class="btn btn-danger btn-sm" onclick="eliminarProveedor(<?= $p['id'] ?>)">
                    <i class="fas fa-trash"></i>
                  </button>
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
    $('#tablaProveedores').DataTable({
        language: { url: '//cdn.datatables.net/plug-ins/1.13.4/i18n/es-ES.json' },
        order: [[2, 'asc']],
        pageLength: 10,
        lengthMenu: [10, 25, 50, 100]
    });
});

function cargarFormProveedor(id) {
    $.ajax({
        url: '/allmex/formularios/proveedor_form.php',
        method: 'GET',
        data: { id: id },
        success: function(html) { $('#contenido_sistema').html(html); },
        error: function() { alert('Error al cargar el formulario'); }
    });
}

function eliminarProveedor(id) {
    if (confirm('¿Está seguro de eliminar este proveedor?')) {
        $.ajax({
            url: '../ApiFacturacion/controlador/controlador.php',
            method: 'POST',
            data: { accion: 'ELIMINAR_PROVEEDOR', id: id },
            success: function(resp) {
                if (resp.trim() === 'ok') { AbrirProveedores(); }
                else { alert('Error: ' + resp); }
            }
        });
    }
}
</script>