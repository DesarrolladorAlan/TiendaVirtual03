<?php
if (session_status() === PHP_SESSION_NONE) {
    session_start();
}
if (($_SESSION['rol'] ?? '') !== 'admin') {
    echo '<div class="col-12"><div class="alert alert-danger mt-3">Acceso restringido: solo el administrador puede gestionar locales.</div></div>';
    exit;
}

require_once __DIR__ . '/../ApiFacturacion/ado/clsLocal.php';
$objLocal = new clsLocal();
$locales = $objLocal->listar();
$etiquetaTipo = ['ALMACEN' => 'Almacén', 'TIENDA' => 'Tienda'];
?>

<section class="content">
  <div class="container-fluid">

    <!-- Formulario (nuevo / editar) -->
    <div class="card card-primary">
      <div class="card-header">
        <h3 class="card-title" id="tituloFormLocal"><i class="fas fa-store"></i> Nuevo local</h3>
      </div>
      <form id="frmLocal" autocomplete="off">
        <input type="hidden" name="id" id="local_id" value="">
        <div class="card-body">
          <div class="row">
            <div class="col-md-4">
              <div class="form-group">
                <label>Nombre *</label>
                <input type="text" class="form-control" name="nombre" id="local_nombre" maxlength="100" required>
              </div>
            </div>
            <div class="col-md-2">
              <div class="form-group">
                <label>Tipo *</label>
                <select class="form-control" name="tipo" id="local_tipo" required>
                  <option value="">Seleccione...</option>
                  <option value="ALMACEN">Almacén</option>
                  <option value="TIENDA">Tienda</option>
                </select>
              </div>
            </div>
            <div class="col-md-4">
              <div class="form-group">
                <label>Dirección</label>
                <input type="text" class="form-control" name="direccion" id="local_direccion" maxlength="255">
              </div>
            </div>
            <div class="col-md-2">
              <div class="form-group">
                <label>Teléfono</label>
                <input type="text" class="form-control" name="telefono" id="local_telefono" maxlength="30">
              </div>
            </div>
          </div>
          <div class="row">
            <div class="col-md-3">
              <div class="form-group">
                <label>Establecimiento SUNAT *</label>
                <select class="form-control" name="tipo_establecimiento" id="local_tipo_est" required>
                  <option value="">Seleccione...</option>
                  <option value="DOMICILIO">Domicilio fiscal</option>
                  <option value="ANEXO">Anexo</option>
                </select>
              </div>
            </div>
            <div class="col-md-3">
              <div class="form-group">
                <label>Código de local SUNAT *</label>
                <input type="text" class="form-control" name="codigo_sunat" id="local_codigo_sunat" maxlength="4" pattern="[0-9]{4}" inputmode="numeric" placeholder="Ej: 0001" required>
              </div>
            </div>
            <div class="col-md-6">
              <small class="form-text text-muted mt-4">
                Es el código de establecimiento que se envía en la factura electrónica: el domicilio fiscal siempre es <strong>0000</strong> y los anexos van de <strong>0001</strong> en adelante (se digita).
              </small>
            </div>
          </div>
          <div class="row">
            <div class="col-md-3">
              <div class="form-group">
                <label>N.º de serie del local *</label>
                <input type="text" class="form-control" name="numero_serie" id="local_numero_serie" maxlength="2" inputmode="numeric" placeholder="Ej: 2" required>
              </div>
            </div>
            <div class="col-md-9">
              <small id="previewSeries" class="form-text text-muted mt-4"></small>
            </div>
          </div>
        </div>
        <div class="card-footer">
          <button type="submit" class="btn btn-primary"><i class="fas fa-save"></i> Guardar</button>
          <button type="button" class="btn btn-default" id="btnCancelarLocal" style="display:none;">Cancelar edición</button>
        </div>
      </form>
    </div>

    <!-- Listado -->
    <div class="card">
      <div class="card-header">
        <h3 class="card-title"><i class="fas fa-warehouse"></i> Locales</h3>
      </div>
      <div class="card-body">
        <div class="table-responsive">
          <table id="tablaLocales" class="table table-bordered table-hover table-striped">
            <thead>
              <tr>
                <th>Nombre</th>
                <th>Tipo</th>
                <th>Código SUNAT</th>
                <th>Series</th>
                <th>Dirección</th>
                <th>Teléfono</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              <?php foreach ($locales as $l): ?>
              <tr>
                <td><?= htmlspecialchars($l['nombre']) ?></td>
                <td>
                  <span class="badge <?= $l['tipo'] === 'TIENDA' ? 'badge-primary' : 'badge-info' ?>">
                    <?= $etiquetaTipo[$l['tipo']] ?? htmlspecialchars($l['tipo']) ?>
                  </span>
                </td>
                <td>
                  <?php if (!empty($l['codigo_sunat'])): ?>
                    <span class="badge badge-dark"><?= htmlspecialchars($l['codigo_sunat']) ?></span>
                    <small class="text-muted"><?= ($l['tipo_establecimiento'] ?? '') === 'DOMICILIO' ? 'Domicilio fiscal' : 'Anexo' ?></small>
                  <?php else: ?>
                    <span class="badge badge-warning">Falta código SUNAT</span>
                  <?php endif; ?>
                </td>
                <td>
                  <?php if (!empty($l['numero_serie'])): $suf = str_pad((string)(int)$l['numero_serie'], 3, '0', STR_PAD_LEFT); $suf2 = str_pad((string)(int)$l['numero_serie'], 2, '0', STR_PAD_LEFT); ?>
                    <span class="badge badge-info">F<?= $suf ?></span>
                    <span class="badge badge-info">B<?= $suf ?></span>
                    <span class="badge badge-info">P<?= $suf ?></span>
                    <span class="badge badge-info">T<?= $suf ?></span>
                    <span class="badge badge-secondary">FC<?= $suf2 ?></span>
                    <span class="badge badge-secondary">BC<?= $suf2 ?></span>
                  <?php else: ?>
                    <span class="badge badge-warning">Sin serie</span>
                  <?php endif; ?>
                </td>
                <td><?= htmlspecialchars($l['direccion'] ?? '') ?></td>
                <td><?= htmlspecialchars($l['telefono'] ?? '') ?></td>
                <td>
                  <?php if ($l['estado']): ?>
                    <span class="badge badge-success">Activo</span>
                  <?php else: ?>
                    <span class="badge badge-secondary">Suspendido</span>
                  <?php endif; ?>
                </td>
                <td>
                  <button type="button" class="btn btn-info btn-sm btn-editar-local" title="Editar"
                          data-local="<?= htmlspecialchars(json_encode([
                              'id' => (int)$l['id'],
                              'nombre' => $l['nombre'],
                              'tipo' => $l['tipo'],
                              'tipo_establecimiento' => $l['tipo_establecimiento'] ?? '',
                              'codigo_sunat' => $l['codigo_sunat'] ?? '',
                              'numero_serie' => $l['numero_serie'] ?? '',
                              'direccion' => $l['direccion'],
                              'telefono' => $l['telefono']
                          ]), ENT_QUOTES, 'UTF-8') ?>">
                    <i class="fas fa-edit"></i>
                  </button>
                  <button type="button" class="btn btn-secondary btn-sm btn-stock-local" title="Ver stock" data-id="<?= (int)$l['id'] ?>">
                    <i class="fas fa-boxes"></i> Stock
                  </button>
                  <?php if ($l['estado']): ?>
                    <button type="button" class="btn btn-warning btn-sm btn-estado-local" data-id="<?= (int)$l['id'] ?>" data-estado="0">Suspender</button>
                  <?php else: ?>
                    <button type="button" class="btn btn-success btn-sm btn-estado-local" data-id="<?= (int)$l['id'] ?>" data-estado="1">Activar</button>
                  <?php endif; ?>
                </td>
              </tr>
              <?php endforeach; ?>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- Stock del local seleccionado -->
    <div class="card card-secondary" id="panelStock" style="display:none;">
      <div class="card-header">
        <h3 class="card-title" id="stockTitulo">Stock</h3>
        <div class="card-tools">
          <button type="button" class="btn btn-tool" id="btnCerrarStock" title="Cerrar"><i class="fas fa-times"></i></button>
        </div>
      </div>
      <div class="card-body table-responsive p-0" style="max-height: 400px;">
        <table class="table table-sm table-striped mb-0">
          <thead>
            <tr><th>Código</th><th>Producto</th><th>Categoría</th><th class="text-right">Stock</th></tr>
          </thead>
          <tbody id="stockBody"></tbody>
        </table>
      </div>
    </div>

  </div>
</section>

<script>
$(document).ready(function() {
    var URL_CTRL = 'ApiFacturacion/controlador/controlador.php';

    function esc(s) { return $('<div>').text(s == null ? '' : s).html(); }
    function falloAjax(xhr) {
        alert('Error en la petición: ' + String(xhr.responseText || xhr.statusText || '').substring(0, 300));
    }

    $('#tablaLocales').DataTable({
        language: { url: '//cdn.datatables.net/plug-ins/1.13.4/i18n/es-ES.json' },
        order: [[0, 'asc']],
        pageLength: 10
    });

    // Vista previa de las series que se crean con el número indicado
    function actualizarPreviewSeries() {
        var n = parseInt($('#local_numero_serie').val(), 10);
        if (!n) {
            $('#previewSeries').text('Digite un número del 1 al 99 (por ejemplo 2) y el local usará las series F002, B002, P002, T002 y, para notas de crédito, FC02 y BC02.');
            return;
        }
        var s = ('000' + n).slice(-3);
        var s2 = ('00' + n).slice(-2);
        $('#previewSeries').html('Series de este local: <strong>F' + s + '</strong> (facturas) · <strong>B' + s + '</strong> (boletas) · <strong>P' + s + '</strong> (proformas) · <strong>T' + s + '</strong> (guías) · <strong>FC' + s2 + '</strong> y <strong>BC' + s2 + '</strong> (notas de crédito). Cada local tiene su propia numeración, así dos locales nunca generan el mismo número.');
    }
    $('#local_numero_serie').on('input', function() { this.value = this.value.replace(/\D/g, '').slice(0, 2); actualizarPreviewSeries(); });
    actualizarPreviewSeries();

    // Domicilio fiscal = 0000 (fijo). Anexo = el código se digita (0001 en adelante).
    function sincronizarCodigoSunat() {
        var t = $('#local_tipo_est').val();
        var $c = $('#local_codigo_sunat');
        if (t === 'DOMICILIO') {
            $c.val('0000').prop('readonly', true);
        } else {
            if ($c.prop('readonly')) { $c.val(''); }
            $c.prop('readonly', false);
        }
    }
    $('#local_tipo_est').on('change', sincronizarCodigoSunat);
    $('#local_codigo_sunat').on('input', function() { this.value = this.value.replace(/\D/g, '').slice(0, 4); });

    function resetFormLocal() {
        $('#frmLocal')[0].reset();
        $('#local_codigo_sunat').prop('readonly', false);
        $('#local_id').val('');
        actualizarPreviewSeries();
        $('#tituloFormLocal').html('<i class="fas fa-store"></i> Nuevo local');
        $('#btnCancelarLocal').hide();
    }

    $('#btnCancelarLocal').on('click', resetFormLocal);

    $('#tablaLocales').on('click', '.btn-editar-local', function() {
        var l = $(this).data('local');
        $('#local_id').val(l.id);
        $('#local_nombre').val(l.nombre);
        $('#local_tipo').val(l.tipo);
        $('#local_codigo_sunat').prop('readonly', false);
        $('#local_tipo_est').val(l.tipo_establecimiento || '');
        $('#local_codigo_sunat').val(l.codigo_sunat || '');
        sincronizarCodigoSunat();
        $('#local_numero_serie').val(l.numero_serie || '');
        actualizarPreviewSeries();
        $('#local_direccion').val(l.direccion || '');
        $('#local_telefono').val(l.telefono || '');
        $('#tituloFormLocal').html('<i class="fas fa-edit"></i> Editar local');
        $('#btnCancelarLocal').show();
        $('html, body').animate({ scrollTop: 0 }, 200);
        $('#local_nombre').focus();
    });

    $('#frmLocal').on('submit', function(e) {
        e.preventDefault();
        var editando = $('#local_id').val() !== '';
        var datos = $(this).serializeArray();
        datos.push({ name: 'accion', value: editando ? 'ACTUALIZAR_LOCAL' : 'GUARDAR_LOCAL' });
        $.ajax({ url: URL_CTRL, method: 'POST', dataType: 'json', data: $.param(datos) })
            .done(function(r) {
                if (r.success) {
                    alert(editando ? 'Local actualizado correctamente' : 'Local creado correctamente');
                    AbrirLocales();
                } else {
                    alert('Error: ' + r.error);
                }
            })
            .fail(falloAjax);
    });

    $('#tablaLocales').on('click', '.btn-estado-local', function() {
        var id = $(this).data('id');
        var estado = $(this).data('estado');
        if (!confirm('¿Está seguro de ' + (estado ? 'activar' : 'suspender') + ' este local?')) { return; }
        $.ajax({ url: URL_CTRL, method: 'POST', dataType: 'json', data: { accion: 'CAMBIAR_ESTADO_LOCAL', id: id, estado: estado } })
            .done(function(r) {
                if (r.success) { AbrirLocales(); } else { alert('Error: ' + r.error); }
            })
            .fail(falloAjax);
    });

    $('#tablaLocales').on('click', '.btn-stock-local', function() {
        var id = $(this).data('id');
        $.ajax({ url: URL_CTRL, method: 'POST', dataType: 'json', data: { accion: 'OBTENER_STOCK_LOCAL', id: id } })
            .done(function(r) {
                if (!r.success) { alert('Error: ' + r.error); return; }
                var filas = '';
                if (!r.items.length) {
                    filas = '<tr><td colspan="4" class="text-center text-muted">Sin stock registrado en este local</td></tr>';
                } else {
                    r.items.forEach(function(i) {
                        filas += '<tr><td>' + esc(i.codigo) + '</td><td>' + esc(i.nombre) + '</td><td>' +
                                 esc(i.categoria || '') + '</td><td class="text-right">' + parseFloat(i.stock) + '</td></tr>';
                    });
                }
                $('#stockTitulo').text('Stock en ' + r.local);
                $('#stockBody').html(filas);
                $('#panelStock').show();
                $('html, body').animate({ scrollTop: $('#panelStock').offset().top - 60 }, 200);
            })
            .fail(falloAjax);
    });

    $('#btnCerrarStock').on('click', function() { $('#panelStock').hide(); });
});
</script>
