<?php
require_once __DIR__ . '/../ApiFacturacion/ado/clsProducto.php';
$objProducto = new clsProducto();
$productos = $objProducto->listarProductos();
$etiquetasUnidad = ['NIU' => 'Unidad', 'BX' => 'Caja', 'DZN' => 'Docena', 'KG' => 'Kilogramo', 'ZZ' => 'Servicio'];
?>

<section class="content">
  <div class="container-fluid">
    <div class="card">
      <div class="card-header">
        <h3 class="card-title"><i class="fas fa-boxes"></i> Productos</h3>
        <div class="card-tools">
          <button class="btn btn-warning btn-sm mr-1" onclick="recalcularStock()">
            <i class="fas fa-sync-alt"></i> Recalcular Stock
          </button>
          <button class="btn btn-primary btn-sm" onclick="cargarFormProducto(0)">
            <i class="fas fa-plus"></i> Nuevo Producto
          </button>
        </div>
      </div>
      <div class="card-body">
        <div class="table-responsive">
          <table id="tablaProductos" class="table table-bordered table-hover table-striped">
            <thead>
              <tr>
                <th>IMG</th>
                <th>Cód. Interno</th>       <!-- NUEVO -->
                <th>Código</th>
                <th>Nombre</th>
                <th>Categoría</th>
                <th>Unidad</th>
                <th>Stock</th>
                <th>P. Compra</th>
                <th>P. Venta</th>
                <th>Requiere Serie</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              <?php foreach ($productos as $p): ?>
              <tr id="producto-<?= $p['codigo'] ?>">
                <td>
                  <?php if (!empty($p['imagen'])): ?>
                    <img src="../uploads/<?= $p['imagen'] ?>" width="40" height="40" class="img-thumbnail">
                  <?php else: ?>
                    <span class="badge badge-secondary">Sin img</span>
                  <?php endif; ?>
                </td>
                <td><code><?= htmlspecialchars($p['codigointerno'] ?? '—') ?></code></td>  <!-- NUEVO -->
                <td><?= $p['codigo'] ?></td>
                <td><?= htmlspecialchars($p['nombre']) ?></td>
                <td><?= $p['categoria'] ?? 'Sin categoría' ?></td>
                <td>
                  <?php
                    $u = $p['unidad'] ?? 'NIU';
                    $cant = (int)($p['cantidad_presentacion'] ?? 1);
                    echo htmlspecialchars(($etiquetasUnidad[$u] ?? $u) . ($cant > 1 ? ' x ' . $cant : ''));
                  ?>
                </td>
                <td>
                  <span class="badge <?= $p['stock_actual'] <= 0 ? 'badge-danger' : ($p['stock_actual'] < ($p['stock_minimo']??5) ? 'badge-warning' : 'badge-success') ?>">
                    <?= $p['stock_actual'] ?>
                  </span>
                </td>
                <td>S/. <?= number_format($p['precio_compra'] ?? 0, 2) ?></td>
                <td>S/. <?= number_format($p['precio'], 2) ?></td>
                <td>
                  <?= $p['requiere_serie'] ? '<span class="badge badge-info">Sí</span>' : '<span class="badge badge-secondary">No</span>' ?>
                </td>
                <td>
                  <?php if ($p['estado']): ?>
                    <span class="badge badge-success">Activo</span>
                    <button class="btn btn-warning btn-sm" onclick="cambiarEstado(<?= $p['codigo'] ?>, 0)">Suspender</button>
                  <?php else: ?>
                    <span class="badge badge-secondary">Suspendido</span>
                    <button class="btn btn-success btn-sm" onclick="cambiarEstado(<?= $p['codigo'] ?>, 1)">Activar</button>
                  <?php endif; ?>
                </td>
                <td>
                  <button class="btn btn-info btn-sm" onclick="cargarFormProducto(<?= $p['codigo'] ?>)">
                    <i class="fas fa-edit"></i>
                  </button>
                  <button class="btn btn-danger btn-sm" onclick="eliminarProducto(<?= $p['codigo'] ?>)">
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
    $('#tablaProductos').DataTable({
        language: { url: '//cdn.datatables.net/plug-ins/1.13.4/i18n/es-ES.json' },
        order: [[2, 'asc']],   // NUEVO: antes [1,'asc']; ahora la col "Código" está en el índice 2
        pageLength: 10,
        lengthMenu: [10, 25, 50, 100]
    });
});

function cargarFormProducto(id) {
    $.ajax({
        url: '/allmex/formularios/producto_form.php',
        method: 'GET',
        data: { id: id },
        success: function(html) { $('#contenido_sistema').html(html); },
        error: function() { alert('Error al cargar el formulario'); }
    });
}

function eliminarProducto(codigo) {
    if (confirm('¿Está seguro de eliminar este producto?')) {
        $.ajax({
            url: '/allmex/ApiFacturacion/controlador/controlador.php',
            method: 'POST',
            data: { accion: 'ELIMINAR_PRODUCTO', codigo: codigo },
            success: function(resp) {
                if (resp.trim() === 'ok') { AbrirProductos(); }
                else { alert('Error: ' + resp); }
            }
        });
    }
}

function cambiarEstado(codigo, nuevoEstado) {
    let accion = nuevoEstado ? 'Activar' : 'Suspender';
    if (confirm('¿Está seguro de ' + accion + ' este producto?')) {
        $.ajax({
            url: '/allmex/ApiFacturacion/controlador/controlador.php',
            method: 'POST',
            data: { accion: 'CAMBIAR_ESTADO_PRODUCTO', codigo: codigo, estado: nuevoEstado },
            success: function(resp) {
                if (resp.trim() === 'ok') { AbrirProductos(); }
                else { alert('Error al cambiar estado'); }
            }
        });
    }
}

function recalcularStock() {
    if (confirm('¿Recalcular el stock de todos los productos? Esta operación puede tomar unos segundos.')) {
        $('#loader-overlay').fadeIn(200);
        $.ajax({
            url: '/allmex/ApiFacturacion/controlador/controlador.php',
            method: 'POST',
            data: { accion: 'RECALCULAR_STOCK_PRODUCTOS' },
            dataType: 'json',
            success: function(resp) {
                $('#loader-overlay').fadeOut(200);
                if (resp.success) {
                    alert('Stock recalculado correctamente. Se actualizaron ' + resp.actualizados + ' productos.');
                    AbrirProductos();
                } else {
                    alert('Error: ' + resp.error);
                }
            },
            error: function() {
                $('#loader-overlay').fadeOut(200);
                alert('Error al recalcular el stock');
            }
        });
    }
}
</script>