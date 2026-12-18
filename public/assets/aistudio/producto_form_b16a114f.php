<?php
require_once __DIR__ . '/../ApiFacturacion/ado/clsProducto.php';
$objProducto = new clsProducto();
$id = isset($_GET['id']) ? intval($_GET['id']) : null;
$producto = $id ? $objProducto->obtenerProducto($id) : null;
?>

<section class="content">
  <div class="container-fluid">
    <div class="card card-primary">
      <div class="card-header">
        <h3 class="card-title"><?= $id ? 'Editar Producto' : 'Nuevo Producto' ?></h3>
      </div>
      <form id="frmProducto" method="post" action="/allmex/ApiFacturacion/controlador/controlador.php" enctype="multipart/form-data">
        <input type="hidden" name="accion" value="<?= $id ? 'ACTUALIZAR_PRODUCTO' : 'GUARDAR_PRODUCTO' ?>">
        <?php if ($id): ?>
          <input type="hidden" name="codigo" value="<?= $id ?>">
        <?php endif; ?>

        <div class="card-body">
          <!-- Fila: Código (4) + Nombre (8) con textarea -->
          <!-- Fila: Código interno (4) + Nombre (8) con textarea -->
<div class="row">
  <div class="col-md-4">
    <div class="form-group">
      <label>Código Interno *</label>
      <input type="text" class="form-control" name="codigointerno" 
             value="<?= htmlspecialchars($producto['codigointerno'] ?? '') ?>" 
             maxlength="50" required>
      <small class="form-text text-muted">Código propio para identificar el producto (ej: PROD-001).</small>
    </div>
  </div>
  <div class="col-md-8">
    <div class="form-group">
      <label>Nombre * (máx. 100 caracteres)</label>
      <textarea class="form-control" name="nombre" rows="2" maxlength="100" required style="resize: vertical;"><?= htmlspecialchars($producto['nombre'] ?? '') ?></textarea>
      <small class="form-text text-muted">Máximo 100 caracteres. Use 2 líneas si es necesario.</small>
    </div>
  </div>
</div>

          <!-- Dos columnas: izquierda y derecha -->
          <div class="row">
            <!-- Columna izquierda -->
            <div class="col-md-6">
              <div class="form-group">
                <label>Descripción</label>
                <textarea class="form-control" name="descripcion" rows="3"><?= htmlspecialchars($producto['descripcion'] ?? '') ?></textarea>
              </div>
              <div class="form-group">
                <label>Categoría</label>
                <input type="text" class="form-control" name="categoria" value="<?= htmlspecialchars($producto['categoria'] ?? '') ?>">
              </div>
              <div class="form-group">
                <label>Tipo de Afectación *</label>
                <select class="form-control" name="codigoafectacion" required>
                  <option value="10" <?= (isset($producto['codigoafectacion']) && $producto['codigoafectacion']=='10') ? 'selected' : '' ?>>10 - Gravado</option>
                  <option value="20" <?= (isset($producto['codigoafectacion']) && $producto['codigoafectacion']=='20') ? 'selected' : '' ?>>20 - Exonerado</option>
                  <option value="30" <?= (isset($producto['codigoafectacion']) && $producto['codigoafectacion']=='30') ? 'selected' : '' ?>>30 - Inafecto</option>
                </select>
              </div>
            </div>

            <!-- Columna derecha -->
            <div class="col-md-6">
              <div class="form-group">
                <label>Precio Compra (S/.)</label>
                <input type="number" step="0.01" class="form-control" name="precio_compra" value="<?= $producto['precio_compra'] ?? '' ?>">
              </div>
              <div class="form-group">
                <label>Precio Venta (S/.) *</label>
                <input type="number" step="0.01" class="form-control" name="precio" value="<?= $producto['precio'] ?? '' ?>" required>
              </div>
              <div class="form-group">
                <label>Stock Mínimo</label>
                <input type="number" class="form-control" name="stock_minimo" value="<?= $producto['stock_minimo'] ?? 0 ?>">
              </div>
              <div class="form-group">
                <label>Unidad *</label>
                <select class="form-control" name="unidad" id="unidad" required>
                  <option value="NIU" <?= (isset($producto['unidad']) && $producto['unidad']=='NIU') ? 'selected' : '' ?>>NIU - Unidad</option>
                  <option value="BX" <?= (isset($producto['unidad']) && $producto['unidad']=='BX') ? 'selected' : '' ?>>BX - Caja</option>
                  <option value="DZN" <?= (isset($producto['unidad']) && $producto['unidad']=='DZN') ? 'selected' : '' ?>>DZN - Docena</option>
                  <option value="KG" <?= (isset($producto['unidad']) && $producto['unidad']=='KG') ? 'selected' : '' ?>>KG - Kilogramo</option>
                  <option value="ZZ" <?= (isset($producto['unidad']) && $producto['unidad']=='ZZ') ? 'selected' : '' ?>>ZZ - Servicio</option>
                </select>
              </div>

              <div class="form-group">
                <label>Cantidad por unidad de medida *</label>
                <input type="number" min="1" step="1" class="form-control" name="cantidad_presentacion" id="cantidad_presentacion" value="<?= (int)($producto['cantidad_presentacion'] ?? 1) ?>" required>
                <small class="form-text text-muted" id="ayudaCantidadPres"></small>
              </div>

              <!-- Checkboxes en una sola fila: IGV a la izquierda, Serie a la derecha -->
              <div class="form-group">
                <div class="row">
                  <div class="col-6">
                    <div class="custom-control custom-checkbox">
                      <input type="checkbox" class="custom-control-input" id="precio_incluye_igv" name="precio_incluye_igv" value="1" 
                        <?= 
                          // Marcado por defecto para nuevo producto, o si ya estaba marcado en edición
                          (!$id && !isset($producto['precio_incluye_igv'])) || (isset($producto['precio_incluye_igv']) && $producto['precio_incluye_igv']) 
                          ? 'checked' 
                          : '' 
                        ?>>
                      <label class="custom-control-label" for="precio_incluye_igv">Precio de venta incluye IGV</label>
                    </div>
                  </div>
                  <div class="col-6">
                    <div class="custom-control custom-checkbox">
                      <input type="checkbox" class="custom-control-input" id="requiere_serie" name="requiere_serie" value="1" <?= (isset($producto['requiere_serie']) && $producto['requiere_serie']) ? 'checked' : '' ?>>
                      <label class="custom-control-label" for="requiere_serie">Requiere número de serie</label>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <hr>
          <div class="form-group">
            <label>Imagen del Producto</label>
            <input type="file" class="form-control-file" name="imagen" accept="image/*">
            <?php if ($id && !empty($producto['imagen'])): ?>
              <div class="mt-2">
                <img src="../uploads/<?= $producto['imagen'] ?>" width="100">
                <label><input type="checkbox" name="eliminar_imagen" value="1"> Eliminar imagen actual</label>
              </div>
            <?php endif; ?>
          </div>
        </div>

        <div class="card-footer">
          <button type="submit" class="btn btn-primary"><i class="fas fa-save"></i> Guardar</button>
          <button type="button" class="btn btn-default" onclick="AbrirProductos()">Cancelar</button>
        </div>
      </form>
    </div>
  </div>

  <script>
  function actualizarCantidadPresentacion(conservar) {
      var u = $('#unidad').val();
      var $c = $('#cantidad_presentacion');
      var $a = $('#ayudaCantidadPres');
      if (u === 'BX') {
          $c.prop('readonly', false).attr('placeholder', 'Ej: 24');
          if (!conservar) { $c.val(''); }
          $a.text('Indique cuántas unidades trae cada caja.');
      } else if (u === 'DZN') {
          $c.prop('readonly', true).val(12);
          $a.text('Una docena equivale a 12 unidades.');
      } else {
          $c.prop('readonly', true).val(1);
          $a.text('Esta unidad de medida equivale a 1.');
      }
  }
  $('#unidad').on('change', function() { actualizarCantidadPresentacion(false); });
  actualizarCantidadPresentacion(true);

  $('#frmProducto').on('submit', function(e) {
      e.preventDefault();
      var formData = new FormData(this);
      $.ajax({
          url: $(this).attr('action'),
          type: 'POST',
          data: formData,
          processData: false,
          contentType: false,
          success: function(response) {
              if (response.trim() === 'ok') {
                  alert('Producto guardado correctamente');
                  AbrirProductos();
              } else {
                  alert('Error: ' + response);
              }
          },
          error: function() {
              alert('Error en la petición');
          }
      });
  });
  </script>
</section>