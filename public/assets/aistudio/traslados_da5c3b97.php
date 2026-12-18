<?php
if (session_status() === PHP_SESSION_NONE) {
    session_start();
}
require_once __DIR__ . '/../ApiFacturacion/ado/clsLocal.php';
require_once __DIR__ . '/../ApiFacturacion/ado/clsTraslado.php';

$objLocal = new clsLocal();
$objTraslado = new clsTraslado();
$locales = $objLocal->listar(true); // solo activos
$traslados = $objTraslado->listar();
$esAdmin = ($_SESSION['rol'] ?? '') === 'admin';
$puedeTrasladar = count($locales) >= 2;
$etiquetaTipo = ['ALMACEN' => 'Almacén', 'TIENDA' => 'Tienda'];
?>

<section class="content">
  <div class="container-fluid">

    <!-- Historial -->
    <div class="card">
      <div class="card-header">
        <h3 class="card-title"><i class="fas fa-exchange-alt"></i> Traslados entre locales</h3>
        <div class="card-tools">
          <button type="button" class="btn btn-primary btn-sm" id="btnNuevoTraslado" <?= $puedeTrasladar ? '' : 'disabled' ?>>
            <i class="fas fa-plus"></i> Nuevo traslado
          </button>
        </div>
      </div>
      <div class="card-body">
        <?php if (!$puedeTrasladar): ?>
          <div class="alert alert-warning">
            Para registrar traslados necesita al menos <strong>dos locales activos</strong>. Cree el segundo local en el módulo Locales.
          </div>
        <?php endif; ?>
        <div class="table-responsive">
          <table id="tablaTraslados" class="table table-bordered table-hover table-striped">
            <thead>
              <tr>
                <th>N°</th>
                <th>Fecha</th>
                <th>Origen</th>
                <th>Destino</th>
                <th>Ítems</th>
                <th>Usuario</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              <?php foreach ($traslados as $t): ?>
              <tr>
                <td>TR-<?= str_pad($t['id'], 6, '0', STR_PAD_LEFT) ?></td>
                <td><?= date('d/m/Y', strtotime($t['fecha'])) ?></td>
                <td><?= htmlspecialchars($t['origen']) ?></td>
                <td><?= htmlspecialchars($t['destino']) ?></td>
                <td class="text-center"><?= (int)$t['items'] ?></td>
                <td><?= htmlspecialchars($t['usuario'] ?? '-') ?></td>
                <td>
                  <?php if ($t['estado'] === 'ACTIVO'): ?>
                    <span class="badge badge-success">Activo</span>
                  <?php else: ?>
                    <span class="badge badge-danger">Anulado</span>
                  <?php endif; ?>
                </td>
                <td>
                  <button type="button" class="btn btn-info btn-sm btn-ver-tr" title="Ver detalle" data-id="<?= (int)$t['id'] ?>">
                    <i class="fas fa-eye"></i>
                  </button>
                  <?php if ($esAdmin && $t['estado'] === 'ACTIVO'): ?>
                    <button type="button" class="btn btn-danger btn-sm btn-anular-tr" title="Anular traslado" data-id="<?= (int)$t['id'] ?>">
                      <i class="fas fa-ban"></i>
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

    <!-- Detalle de un traslado -->
    <div id="panelDetalle"></div>

    <!-- Nuevo traslado -->
    <div class="card card-primary" id="cardNuevo" style="display:none;">
      <div class="card-header">
        <h3 class="card-title">Nuevo traslado</h3>
      </div>
      <div class="card-body">
        <div class="row">
          <div class="col-md-3">
            <div class="form-group">
              <label>Fecha *</label>
              <input type="date" class="form-control" id="fecha" value="<?= date('Y-m-d') ?>">
            </div>
          </div>
          <div class="col-md-4">
            <div class="form-group">
              <label>Local de origen *</label>
              <select class="form-control" id="origen">
                <option value="">Seleccione...</option>
                <?php foreach ($locales as $l): ?>
                  <option value="<?= (int)$l['id'] ?>"><?= htmlspecialchars($l['nombre']) ?> (<?= $etiquetaTipo[$l['tipo']] ?? '' ?>)</option>
                <?php endforeach; ?>
              </select>
            </div>
          </div>
          <div class="col-md-5">
            <div class="form-group">
              <label>Local de destino *</label>
              <select class="form-control" id="destino">
                <option value="">Seleccione...</option>
                <?php foreach ($locales as $l): ?>
                  <option value="<?= (int)$l['id'] ?>"><?= htmlspecialchars($l['nombre']) ?> (<?= $etiquetaTipo[$l['tipo']] ?? '' ?>)</option>
                <?php endforeach; ?>
              </select>
            </div>
          </div>
        </div>

        <div class="form-group">
          <label>Observación</label>
          <input type="text" class="form-control" id="observacion" maxlength="255" placeholder="Opcional">
        </div>

        <hr>
        <div class="form-group">
          <label>Agregar producto</label>
          <select id="buscarItem" style="width:100%;" disabled></select>
          <small id="errBusqueda" class="form-text text-danger"></small>
          <small class="form-text text-muted">Seleccione primero el local de origen. Solo aparecen productos con stock en ese local. En los productos con número de serie, marque las series que va a trasladar.</small>
        </div>

        <div class="table-responsive">
          <table class="table table-bordered table-sm">
            <thead>
              <tr>
                <th>Producto</th>
                <th class="text-right" style="width:190px;">Disponible en origen</th>
                <th style="width:150px;">Unidad</th>
                <th style="width:150px;">Cantidad</th>
                <th style="width:60px;"></th>
              </tr>
            </thead>
            <tbody id="tbodyItems">
              <tr id="filaVacia"><td colspan="5" class="text-center text-muted">Aún no agregó productos</td></tr>
            </tbody>
          </table>
        </div>
      </div>
      <div class="card-footer">
        <button type="button" class="btn btn-primary" id="btnGuardarTraslado"><i class="fas fa-save"></i> Registrar traslado</button>
        <button type="button" class="btn btn-default" id="btnCancelarTraslado">Cancelar</button>
      </div>
    </div>

  </div>
</section>

<script>
$(document).ready(function() {
    var URL_CTRL = 'ApiFacturacion/controlador/controlador.php';

    function esc(s) { return $('<div>').text(s == null ? '' : s).html(); }
    function pad6(n) { return ('000000' + n).slice(-6); }
    function falloAjax(xhr) {
        alert('Error en la petición: ' + String(xhr.responseText || xhr.statusText || '').substring(0, 300));
    }

    // ---------- Unidades de medida (el stock se maneja en unidades de 1) ----------
    var ETIQUETAS = { NIU: 'Unidad', BX: 'Caja', DZN: 'Docena', KG: 'Kilogramo', ZZ: 'Servicio' };
    var ABREV = { NIU: 'Unid.', KG: 'Kg', ZZ: 'Serv.' };

    function fmtNum(n) { return Math.round((parseFloat(n) || 0) * 100) / 100; }

    // Unidades en que se puede trasladar un producto y su equivalencia en unidades de 1
    function opcionesUnidad(unidad, factor, esSerie) {
        unidad = unidad || 'NIU'; factor = parseInt(factor) || 1;
        var propia = { codigo: unidad, factor: factor };
        if (esSerie) return [propia];
        if (unidad === 'BX')  return [propia, { codigo: 'NIU', factor: 1 }, { codigo: 'DZN', factor: 12 }];
        if (unidad === 'DZN') return [propia, { codigo: 'NIU', factor: 1 }];
        if (unidad === 'NIU') return [propia, { codigo: 'DZN', factor: 12 }];
        return [propia];
    }

    // Ej.: 250 unidades de una "Caja x24" => "10 Cajas + 10 Unid."
    function stockEnSuUnidad(stock, p) {
        stock = parseFloat(stock) || 0;
        var f = parseInt(p.cantidad_presentacion) || 1;
        if (f <= 1) return fmtNum(stock) + ' ' + (ABREV[p.unidad] || ETIQUETAS[p.unidad] || p.unidad || 'Unid.');
        var nombre = ETIQUETAS[p.unidad] || p.unidad || 'Caja';
        var q = Math.trunc(stock / f);
        var r = fmtNum(stock - q * f);
        var txt = q + ' ' + nombre + (Math.abs(q) === 1 ? '' : 's');
        return r !== 0 ? txt + ' + ' + r + ' Unid.' : txt;
    }

    function factorFila($tr) {
        return parseFloat($tr.find('.unidad-sel option:selected').data('factor')) || 1;
    }

    // Muestra cuántas unidades de 1 equivale la cantidad escrita
    function actualizarEquivalencia($tr) {
        if ($tr.data('serie')) { return; }
        var cant = parseFloat($tr.find('.cant').val()) || 0;
        var f = factorFila($tr);
        $tr.find('.equiv').text(f !== 1 ? '= ' + fmtNum(cant * f) + ' unid.' : '');
    }

    // Texto de una línea ya registrada: "2 Cajas (48 unid.)"
    function textoCantidadRegistrada(d) {
        var base = fmtNum(d.cantidad);
        if (d.unidad && d.cantidad_unidad !== null && d.cantidad_unidad !== undefined && d.unidad !== 'NIU') {
            var q = fmtNum(d.cantidad_unidad);
            var nombre = ABREV[d.unidad] || ETIQUETAS[d.unidad] || d.unidad;
            var plural = (d.unidad === 'BX' || d.unidad === 'DZN') && q !== 1 ? 's' : '';
            return q + ' ' + nombre + plural + ' (' + base + ' unid.)';
        }
        return base + ' unid.';
    }

    $('#tablaTraslados').DataTable({
        language: { url: '//cdn.datatables.net/plug-ins/1.13.4/i18n/es-ES.json' },
        order: [[0, 'desc']],
        pageLength: 10
    });

    // ---------- Mostrar / ocultar formulario ----------
    $('#btnNuevoTraslado').on('click', function() {
        $('#cardNuevo').slideDown(150);
        $('html, body').animate({ scrollTop: $('#cardNuevo').offset().top - 60 }, 200);
    });
    $('#btnCancelarTraslado').on('click', function() { AbrirTraslados(); });

    // ---------- Origen / destino ----------
    var prevOrigen = '';

    function sincronizarDestino() {
        var o = $('#origen').val();
        $('#destino option').each(function() {
            $(this).prop('disabled', this.value !== '' && this.value === o);
        });
        if ($('#destino').val() === o) { $('#destino').val(''); }
    }

    function actualizarVacio() {
        $('#filaVacia').toggle($('#tbodyItems .fila-item').length === 0);
    }

    $('#origen').on('change', function() {
        var nuevo = $(this).val();
        if ($('#tbodyItems .fila-item').length && !confirm('Cambiar el local de origen vaciará la lista de productos. ¿Continuar?')) {
            $(this).val(prevOrigen);
            return;
        }
        $('#tbodyItems .fila-item').remove();
        actualizarVacio();
        prevOrigen = nuevo;
        sincronizarDestino();
        $('#buscarItem').prop('disabled', !nuevo);
    });

    // ---------- Buscador de productos ----------
    var msgSinResultados = 'Sin resultados';
    $('#buscarItem').select2({
        placeholder: 'Buscar producto por nombre o código...',
        minimumInputLength: 1,
        width: '100%',
        language: {
            inputTooShort: function() { return 'Escriba al menos 1 carácter'; },
            noResults: function() { return msgSinResultados; },
            searching: function() { return 'Buscando...'; }
        },
        ajax: {
            url: URL_CTRL,
            type: 'POST',
            dataType: 'json',
            delay: 250,
            data: function(params) {
                return { accion: 'BUSCAR_ITEMS_TRASLADO', filtro: params.term || '', local_origen: $('#origen').val() };
            },
            processResults: function(resp) {
                $('#errBusqueda').text('');
                if (resp.success === false) {
                    // Antes este error se ocultaba y solo se veía "Sin resultados"
                    $('#errBusqueda').text('Error al buscar: ' + resp.error);
                    msgSinResultados = 'No se pudo buscar (vea el mensaje en rojo).';
                    return { results: [] };
                }
                var items = resp.items || [];
                if (!items.length) {
                    if (resp.otros && resp.otros.length) {
                        msgSinResultados = 'Este local no tiene stock de ese producto. Hay stock en: ' +
                            resp.otros.map(function(o) { return o.nombre + ' - ' + o.local + ' (' + parseFloat(o.stock) + ')'; }).join('; ');
                    } else {
                        msgSinResultados = 'Ningún local tiene stock registrado de ese producto. Si debería tenerlo, pulse «Recalcular Stock» en Productos.';
                    }
                }
                return {
                    results: items.map(function(i) {
                        return { id: i.codigo, text: i.codigo + ' - ' + i.nombre + ' (disp: ' + stockEnSuUnidad(i.stock, i) + ')', item: i };
                    })
                };
            }
        }
    }).on('select2:select', function(e) {
        agregarItem(e.params.data.item);
        $(this).val(null).trigger('change');
    });

    function agregarItem(item) {
        var existente = $('#tbodyItems .fila-item[data-id="' + item.codigo + '"]');
        if (existente.length) {
            existente.find('.cant, .filtro-serie').first().focus();
            return;
        }
        var esSerie = parseInt(item.requiere_serie) === 1;
        var $tr = $('<tr class="fila-item"></tr>').attr('data-id', item.codigo).data('max', item.stock).data('serie', esSerie);
        var $tdProd = $('<td></td>').append($('<div></div>').text(item.codigo + ' - ' + item.nombre));
        $tr.append($tdProd);
        $tr.append($('<td class="text-right"></td>').text(
            esSerie ? item.stock + ' serie(s)' : stockEnSuUnidad(item.stock, item) + ' (' + fmtNum(item.stock) + ' unid.)'
        ));

        // Unidad de traslado: por defecto la propia del producto; también se puede en unidades de 1
        var $tdUni = $('<td></td>');
        if (esSerie) {
            $tdUni.text('Unidad');
        } else {
            var $sel = $('<select class="form-control form-control-sm unidad-sel"></select>');
            opcionesUnidad(item.unidad, item.cantidad_presentacion, false).forEach(function(o) {
                $sel.append($('<option></option>').val(o.codigo).attr('data-factor', o.factor)
                    .text((ETIQUETAS[o.codigo] || o.codigo) + (o.factor > 1 ? ' (x' + o.factor + ')' : '')));
            });
            $sel.val(item.unidad || 'NIU');
            $tdUni.append($sel);
        }
        $tr.append($tdUni);

        var $tdCant = $('<td></td>');
        if (esSerie) {
            $tdCant.append($('<input type="number" class="form-control form-control-sm cant" readonly>').val(0));
            var $panel = $('<div class="mt-2 panel-series"></div>');
            $panel.append('<input type="text" class="form-control form-control-sm filtro-serie mb-1" placeholder="Filtrar series...">');
            $panel.append('<a href="#" class="small sel-visibles">Marcar visibles</a> <span class="small text-muted"> | </span> <a href="#" class="small desmarcar-todas">Desmarcar todas</a>');
            $panel.append('<div class="lista-series border rounded p-1 mt-1" style="max-height:160px;overflow-y:auto;">Cargando series...</div>');
            $tdProd.append($panel);

            $.ajax({
                url: URL_CTRL, method: 'POST', dataType: 'json',
                data: { accion: 'OBTENER_SERIES_TRASLADO', producto_id: item.codigo, local_origen: $('#origen').val() }
            }).done(function(r) {
                var series = r.series || [];
                var $lista = $tr.find('.lista-series').empty();
                if (!series.length) { $lista.text('No hay series disponibles en este local.'); return; }
                series.forEach(function(s) {
                    var $lbl = $('<label class="d-block mb-0 serie-item"></label>');
                    $lbl.append($('<input type="checkbox" class="chk-serie mr-1">').val(s.id));
                    $lbl.append(document.createTextNode(s.numero_serie));
                    $lista.append($lbl);
                });
            }).fail(function(xhr) {
                $tr.find('.lista-series').text('Error al cargar las series.');
                falloAjax(xhr);
            });
        } else {
            $tdCant.append($('<input type="number" class="form-control form-control-sm cant" min="0.01" step="0.01">').val(1));
            $tdCant.append('<small class="text-muted equiv"></small>');
        }
        $tr.append($tdCant);
        $tr.append($('<td class="text-center"></td>').append(
            $('<button type="button" class="btn btn-danger btn-xs btn-quitar" title="Quitar"><i class="fas fa-times"></i></button>')
        ));
        $('#tbodyItems').append($tr);
        actualizarVacio();
        actualizarEquivalencia($tr);
        $tr.find('.cant:not([readonly]), .filtro-serie').first().focus().select();
    }

    function contarSeries($tr) {
        $tr.find('.cant').val($tr.find('.chk-serie:checked').length);
        $tr.find('.lista-series').removeClass('border-danger');
    }

    $('#tbodyItems').on('change', '.chk-serie', function() { contarSeries($(this).closest('tr')); });
    $('#tbodyItems').on('input change', '.cant, .unidad-sel', function() { actualizarEquivalencia($(this).closest('tr')); });
    $('#tbodyItems').on('keyup input', '.filtro-serie', function() {
        var q = $(this).val().toLowerCase();
        $(this).closest('tr').find('.serie-item').each(function() {
            $(this).toggle($(this).text().toLowerCase().indexOf(q) !== -1);
        });
    });
    $('#tbodyItems').on('click', '.sel-visibles', function(e) {
        e.preventDefault();
        var $tr = $(this).closest('tr');
        $tr.find('.serie-item:visible .chk-serie').prop('checked', true);
        contarSeries($tr);
    });
    $('#tbodyItems').on('click', '.desmarcar-todas', function(e) {
        e.preventDefault();
        var $tr = $(this).closest('tr');
        $tr.find('.chk-serie').prop('checked', false);
        contarSeries($tr);
    });

    $('#tbodyItems').on('click', '.btn-quitar', function() {
        $(this).closest('tr').remove();
        actualizarVacio();
    });

    // ---------- Guardar ----------
    $('#btnGuardarTraslado').on('click', function() {
        var origen = $('#origen').val();
        var destino = $('#destino').val();
        if (!origen || !destino) { alert('Seleccione el local de origen y el de destino.'); return; }
        if (origen === destino) { alert('El origen y el destino deben ser distintos.'); return; }

        var items = [];
        var valido = true;
        $('#tbodyItems .fila-item').each(function() {
            var $tr = $(this);
            if ($tr.data('serie')) {
                var ids = $tr.find('.chk-serie:checked').map(function() { return parseInt(this.value, 10); }).get();
                if (!ids.length) {
                    valido = false;
                    $tr.find('.lista-series').addClass('border-danger');
                } else {
                    items.push({ producto_id: $tr.data('id'), cantidad: ids.length, series: ids });
                }
                return;
            }
            var cant = parseFloat($tr.find('.cant').val());
            var max = parseFloat($tr.data('max'));
            var base = cant * factorFila($tr);   // en unidades de 1
            if (!(cant > 0) || base > max + 0.0001) {
                valido = false;
                $tr.find('.cant').addClass('is-invalid');
            } else {
                $tr.find('.cant').removeClass('is-invalid');
                items.push({ producto_id: $tr.data('id'), cantidad: cant, unidad: $tr.find('.unidad-sel').val() });
            }
        });
        if (!items.length && valido) { alert('Agregue al menos un producto.'); return; }
        if (!valido) { alert('Revise lo marcado en rojo: las cantidades deben ser mayores a 0 y no superar el stock disponible, y en los productos con serie debe marcar al menos una.'); return; }

        var $btn = $(this).prop('disabled', true);
        $.ajax({
            url: URL_CTRL,
            method: 'POST',
            dataType: 'json',
            data: {
                accion: 'GUARDAR_TRASLADO',
                fecha: $('#fecha').val(),
                origen: origen,
                destino: destino,
                observacion: $('#observacion').val(),
                items: JSON.stringify(items)
            }
        }).done(function(r) {
            if (r.success) {
                alert('Traslado registrado correctamente (TR-' + pad6(r.id) + ')');
                AbrirTraslados();
            } else {
                alert('Error: ' + r.error);
                $btn.prop('disabled', false);
            }
        }).fail(function(xhr) {
            falloAjax(xhr);
            $btn.prop('disabled', false);
        });
    });

    // ---------- Ver detalle ----------
    $('#tablaTraslados').on('click', '.btn-ver-tr', function() {
        var id = $(this).data('id');
        $.ajax({ url: URL_CTRL, method: 'POST', dataType: 'json', data: { accion: 'OBTENER_TRASLADO', id: id } })
            .done(function(r) {
                if (!r.success) { alert('Error: ' + r.error); return; }
                var t = r.traslado;
                var filas = '';
                r.detalle.forEach(function(d) {
                    filas += '<tr><td>' + esc(d.codigo) + '</td><td>' + esc(d.nombre) + (d.series && d.series.length ? '<br><small class="text-muted">Series: ' + esc(d.series.join(', ')) + '</small>' : '') + '</td><td class="text-right">' + esc(textoCantidadRegistrada(d)) + '</td></tr>';
                });
                var html =
                    '<div class="card card-info"><div class="card-header">' +
                    '<h3 class="card-title">Traslado TR-' + pad6(t.id) + (t.estado === 'ANULADO' ? ' (ANULADO)' : '') + '</h3>' +
                    '<div class="card-tools"><button type="button" class="btn btn-tool" id="btnCerrarDetalle"><i class="fas fa-times"></i></button></div>' +
                    '</div><div class="card-body">' +
                    '<p class="mb-1"><strong>Fecha:</strong> ' + esc(t.fecha) + ' &nbsp; <strong>Registrado por:</strong> ' + esc(t.usuario || '-') + '</p>' +
                    '<p class="mb-1"><strong>Origen:</strong> ' + esc(t.origen) + ' &nbsp; <i class="fas fa-arrow-right"></i> &nbsp; <strong>Destino:</strong> ' + esc(t.destino) + '</p>' +
                    (t.observacion ? '<p class="mb-2"><strong>Observación:</strong> ' + esc(t.observacion) + '</p>' : '') +
                    '<table class="table table-sm table-bordered mt-2"><thead><tr><th>Código</th><th>Producto</th><th class="text-right">Cantidad</th></tr></thead><tbody>' +
                    filas + '</tbody></table></div></div>';
                $('#panelDetalle').html(html);
                $('html, body').animate({ scrollTop: $('#panelDetalle').offset().top - 60 }, 200);
            })
            .fail(falloAjax);
    });

    $('#panelDetalle').on('click', '#btnCerrarDetalle', function() { $('#panelDetalle').empty(); });

    // ---------- Anular ----------
    $('#tablaTraslados').on('click', '.btn-anular-tr', function() {
        var id = $(this).data('id');
        if (!confirm('¿Anular este traslado? El stock volverá al local de origen.')) { return; }
        $.ajax({ url: URL_CTRL, method: 'POST', dataType: 'json', data: { accion: 'ANULAR_TRASLADO', id: id } })
            .done(function(r) {
                if (r.success) { alert('Traslado anulado correctamente'); AbrirTraslados(); }
                else { alert('Error: ' + r.error); }
            })
            .fail(falloAjax);
    });
});
</script>
