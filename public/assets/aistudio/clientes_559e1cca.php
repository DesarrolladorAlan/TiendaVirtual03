<?php
require_once __DIR__ . '/../ApiFacturacion/ado/clsCliente.php';
$objCliente = new clsCliente();
$clientes = $objCliente->listarClientes();
?>

<section class="content">
  <div class="container-fluid">
    <div class="card">
      <div class="card-header">
        <h3 class="card-title"><i class="fas fa-users"></i> Clientes</h3>
        <div class="card-tools">
          <button class="btn btn-primary btn-sm" onclick="cargarFormCliente(0)">
            <i class="fas fa-plus"></i> Nuevo Cliente
          </button>
        </div>
      </div>
      <div class="card-body">
        <div class="table-responsive">
          <table id="tablaClientes" class="table table-bordered table-hover table-striped">
            <thead>
              <tr>
                <th>ID</th>
                <th>Documento</th>
                <th>Razón Social</th>
                <th>Dirección</th>
                <th>Teléfono</th>
                <th>Email</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              <?php foreach ($clientes as $c): ?>
              <tr>
                <td><?= $c['id'] ?></td>
                <td><?= $c['tipodoc'] . ' ' . $c['nrodoc'] ?></td>
                <td><?= htmlspecialchars($c['razon_social']) ?></td>
                <td><?= htmlspecialchars($c['direccion'] ?? '') ?></td>
                <td><?= $c['telefono'] ?? '' ?></td>
                <td><?= $c['email'] ?? '' ?></td>
                <td>
                  <button class="btn btn-info btn-sm" onclick="cargarFormCliente(<?= $c['id'] ?>)">
                    <i class="fas fa-edit"></i>
                  </button>
                  <button class="btn btn-danger btn-sm" onclick="eliminarCliente(<?= $c['id'] ?>)">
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
    $('#tablaClientes').DataTable({
        language: { url: '//cdn.datatables.net/plug-ins/1.13.4/i18n/es-ES.json' },
        order: [[2, 'asc']],
        pageLength: 10,
        lengthMenu: [10, 25, 50, 100]
    });
});

function cargarFormCliente(id) {
    $.ajax({
        url: '/allmex/formularios/cliente_form.php',
        method: 'GET',
        data: { id: id },
        success: function(html) { $('#contenido_sistema').html(html); },
        error: function() { alert('Error al cargar el formulario'); }
    });
}

function eliminarCliente(id) {
    if (confirm('¿Está seguro de eliminar este cliente?')) {
        $.ajax({
            url: '/allmex/ApiFacturacion/controlador/controlador.php',
            method: 'POST',
            data: { accion: 'ELIMINAR_CLIENTE', id: id },
            success: function(resp) {
                if (resp.trim() === 'ok') {
                    AbrirClientes(); // función que deberías definir en index.html
                } else {
                    alert('Error: ' + resp);
                }
            }
        });
    }
}
</script>