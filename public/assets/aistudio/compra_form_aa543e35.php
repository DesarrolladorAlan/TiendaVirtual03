<?php
// compra_form.php
require_once __DIR__ . '/../ApiFacturacion/ado/clsCompra.php';
require_once __DIR__ . '/../ApiFacturacion/ado/clsProveedor.php';
require_once __DIR__ . '/../ApiFacturacion/ado/clsProducto.php';
require_once __DIR__ . '/../ApiFacturacion/ado/clsLocal.php';
if (session_status() === PHP_SESSION_NONE) { session_start(); }

$objCompra = new clsCompra();
$objProveedor = new clsProveedor();
$objProducto = new clsProducto();

// Unidades en que se puede comprar un producto (misma regla que en ventas)
function etiquetaUnidadCompra($c) {
    $e = ['NIU' => 'Unidad', 'BX' => 'Caja', 'DZN' => 'Docena', 'KG' => 'Kilogramo', 'ZZ' => 'Servicio'];
    return $e[$c] ?? $c;
}
function opcionesUnidadCompra($unidad, $factor, $requiereSerie) {
    $unidad = $unidad ?: 'NIU';
    $factor = max(1, (int)$factor);
    $propia = ['codigo' => $unidad, 'factor' => $factor];
    if ($requiereSerie) return [$propia];
    if ($unidad === 'BX')  return [$propia, ['codigo' => 'NIU', 'factor' => 1], ['codigo' => 'DZN', 'factor' => 12]];
    if ($unidad === 'DZN') return [$propia, ['codigo' => 'NIU', 'factor' => 1]];
    if ($unidad === 'NIU') return [$propia, ['codigo' => 'DZN', 'factor' => 12]];
    return [$propia];
}

$id = isset($_GET['id']) ? intval($_GET['id']) : null;
$compra = null;
$detalle = [];
if ($id) {
    $compra = $objCompra->obtenerCompra($id);
    $detalle = $objCompra->obtenerDetalle($id);
    foreach ($detalle as &$d) {
        $d['series'] = $objCompra->obtenerSeries($d['id']);
    }
}

// Locales donde puede ingresar el stock (por defecto: el local del usuario, o el de la compra al editar)
$objLocal = new clsLocal();
$locales = $objLocal->listar(true);
$localSel = $id ? (int)($compra['local_id'] ?? 0) : (int)$objLocal->localDeUsuario($_SESSION['usuario_id'] ?? 0);
if ($localSel && !in_array($localSel, array_map('intval', array_column($locales, 'id')), true)) {
    // el local de la compra está suspendido: se incluye igual para no perderlo
    $extra = $objLocal->obtener($localSel);
    if ($extra) { $extra['nombre'] .= ' (suspendido)'; $locales[] = $extra; }
}
?>

<section class="content">
  <div class="container-fluid">
    <div class="card card-primary">
      <div class="card-header">
        <h3 class="card-title"><?= $id ? 'Editar Compra' : 'Nueva Compra' ?></h3>
      </div>
      <form id="frmCompra" method="post" action="/allmex/ApiFacturacion/controlador/controlador.php">
        <input type="hidden" name="accion" value="<?= $id ? 'ACTUALIZAR_COMPRA' : 'GUARDAR_COMPRA' ?>">
        <?php if ($id): ?>
          <input type="hidden" name="id" value="<?= $id ?>">
        <?php endif; ?>

        <div class="card-body">
          <!-- Cabecera -->
          <div class="row">
            <div class="col-md-3">
              <div class="form-group">
                <label>Tipo Documento</label>
                <select name="tipo_documento" id="tipo_documento" class="form-control" required>
                  <option value="Factura" <?= ($compra['tipo_documento'] ?? '') == 'Factura' ? 'selected' : '' ?>>Factura</option>
                  <option value="Boleta" <?= ($compra['tipo_documento'] ?? '') == 'Boleta' ? 'selected' : '' ?>>Boleta</option>
                  <option value="DUA" <?= ($compra['tipo_documento'] ?? '') == 'DUA' ? 'selected' : '' ?>>DUA</option>
                  <option value="Guia" <?= ($compra['tipo_documento'] ?? '') == 'Guia' ? 'selected' : '' ?>>Guía</option>
                  <option value="StockInicial" <?= ($compra['tipo_documento'] ?? '') == 'StockInicial' ? 'selected' : '' ?>>Stock Inicial</option>
                  <option value="PendienteFactura" <?= ($compra['tipo_documento'] ?? '') == 'PendienteFactura' ? 'selected' : '' ?>>Pendiente de Factura</option>
                </select>
              </div>
            </div>
            <div class="col-md-3">
              <div class="form-group">
                <label>Serie</label>
                <input type="text" name="serie" id="serie" class="form-control" value="<?= htmlspecialchars($compra['serie'] ?? '') ?>">
              </div>
            </div>
            <div class="col-md-3">
              <div class="form-group">
                <label>Número</label>
                <input type="text" name="numero" id="numero" class="form-control" value="<?= htmlspecialchars($compra['numero'] ?? '') ?>">
              </div>
            </div>
            <div class="col-md-3">
              <div class="form-group">
                <label>Fecha Emisión</label>
                <input type="date" name="fecha_emision" class="form-control" value="<?= $compra['fecha_emision'] ?? date('Y-m-d') ?>" required>
              </div>
            </div>
          </div>

          <div class="row">
            <div class="col-md-6">
              <div class="form-group">
                <label>Proveedor</label>
                <div class="input-group">
                  <input type="text" id="proveedor_buscar" class="form-control" placeholder="Buscar por RUC o nombre" autocomplete="off">
                  <input type="hidden" name="proveedor_id" id="proveedor_id" value="<?= $compra['proveedor_id'] ?? '' ?>">
                  <div class="input-group-append">
                    <button class="btn btn-default" type="button" onclick="buscarProveedor()"><i class="fas fa-search"></i></button>
                  </div>
                </div>
                <div id="proveedor_info" class="mt-2">
                  <input type="text" name="proveedor_nombre" id="proveedor_nombre" class="form-control mb-1" placeholder="Nombre" value="<?= htmlspecialchars($compra['proveedor_nombre'] ?? '') ?>" required>
                  <input type="text" name="proveedor_doc" id="proveedor_doc" class="form-control" placeholder="Documento" value="<?= htmlspecialchars($compra['proveedor_doc'] ?? '') ?>">
                </div>
              </div>
            </div>
            <div class="col-md-3">
              <div class="form-group">
                <label>Moneda</label>
                <select name="moneda" class="form-control">
                  <option value="PEN" <?= ($compra['moneda'] ?? '') == 'PEN' ? 'selected' : '' ?>>SOLES</option>
                  <option value="USD" <?= ($compra['moneda'] ?? '') == 'USD' ? 'selected' : '' ?>>DÓLARES</option>
                </select>
              </div>
            </div>
            <div class="col-md-3">
              <div class="form-group">
                <label>Local donde ingresa el stock *</label>
                <select name="local_id" id="local_id" class="form-control" required>
                  <option value="">Seleccione...</option>
                  <?php foreach ($locales as $l): ?>
                    <option value="<?= (int)$l['id'] ?>" <?= (int)$l['id'] === $localSel ? 'selected' : '' ?>><?= htmlspecialchars($l['nombre']) ?> (<?= $l['tipo'] === 'TIENDA' ? 'Tienda' : 'Almacén' ?>)</option>
                  <?php endforeach; ?>
                </select>
                <?php if ($id): ?>
                  <small class="form-text text-muted">Si cambia el local, el stock de esta compra pasa del local anterior al nuevo.</small>
                <?php endif; ?>
              </div>
            </div>
          </div>

          <hr>
          <h4>Detalle de Productos</h4>
          <div class="row mb-3">
            <div class="col-md-6">
              <div class="input-group">
                <input type="text" id="producto_buscar" class="form-control" placeholder="Buscar producto por descripción, código interno o código...">
                <div class="input-group-append">
                  <button class="btn btn-default" type="button" onclick="abrirModalProductos($('#producto_buscar').val())"><i class="fas fa-search"></i></button>
                </div>
              </div>
            </div>
          </div>

          <table class="table table-bordered" id="tabla_detalle">
            <thead>
              <tr>
                <th style="width: 30%;">Producto</th>
                <th style="width: 10%;">Unidad</th>
                <th style="width: 10%;">Cantidad</th>
                <th style="width: 12%;">Precio</th>
                <th style="width: 8%;">Incluye IGV</th>
                <th style="width: 10%;">Valor Neto</th>
                <th style="width: 10%;">IGV</th>
                <th style="width: 10%;">Total</th>
                <th style="width: 10%;">Series</th>
                <th style="width: 5%;"></th>
              </tr>
            </thead>
            <tbody id="detalle_body">
              <?php if ($detalle): ?>
                <?php foreach ($detalle as $index => $item): ?>
                <?php
                  // Compras antiguas no guardaron la unidad: se asume la propia del producto
                  $unidadItem = !empty($item['unidad']) ? $item['unidad'] : ($item['producto_unidad'] ?? 'NIU');
                  $factorProd = (int)($item['producto_factor'] ?? 1);
                  $factorItem = !empty($item['unidad']) ? (float)$item['factor_unidad'] : $factorProd;
                  $opcionesItem = opcionesUnidadCompra($item['producto_unidad'] ?? 'NIU', $factorProd, !empty($item['requiere_serie']));
                ?>
                <tr class="fila-producto" data-id="<?= $item['producto_id'] ?>" data-afectacion="<?= $item['codigoafectacion'] ?? '10' ?>" data-factor-base="<?= $factorItem ?>" data-precio-base="<?= $item['precio_con_igv'] ?>">
                  <td>
                    <input type="hidden" name="producto_id[]" value="<?= $item['producto_id'] ?>">
                    <input type="text" class="form-control producto_input" value="<?= htmlspecialchars($item['producto_nombre'] ?? '') ?>" readonly>
                  </td>
                  <td>
                    <select name="unidad[]" class="form-control unidad_sel" onchange="cambiarUnidad(this)">
                      <?php foreach ($opcionesItem as $o): ?>
                        <option value="<?= $o['codigo'] ?>" data-factor="<?= $o['factor'] ?>" <?= $o['codigo'] === $unidadItem ? 'selected' : '' ?>><?= etiquetaUnidadCompra($o['codigo']) ?><?= $o['factor'] > 1 ? ' (x' . $o['factor'] . ')' : '' ?></option>
                      <?php endforeach; ?>
                    </select>
                  </td>
                  <td><input type="number" name="cantidad[]" class="form-control cantidad" value="<?= $item['cantidad'] ?>" step="0.01" min="0" onchange="calcularLinea(this)"><small class="text-muted equiv"></small></td>
                  <td><input type="number" name="precio[]" class="form-control precio" value="<?= $item['precio_con_igv'] ?>" step="0.01" min="0" onchange="calcularLinea(this)"></td>
                  <td class="text-center"><input type="checkbox" name="incluye_igv[]" class="incluye_igv" <?= ($item['precio_unitario'] != $item['precio_con_igv']) ? 'checked' : '' ?> onchange="calcularLinea(this)"></td>
                  <td><input type="text" class="form-control valor_neto" value="<?= $item['precio_unitario'] * $item['cantidad'] ?>" readonly></td>
                  <td><input type="text" class="form-control igv_linea" value="<?= $item['igv'] ?>" readonly></td>
                  <td><input type="text" class="form-control total_linea" value="<?= $item['total'] ?>" readonly></td>
                  <td>
                    <?php if ($item['requiere_serie']): ?>
                      <button type="button" class="btn btn-info btn-sm" onclick="ingresarSeries(this)">Series</button>
                      <input type="hidden" name="series[]" class="series_input" value='<?= json_encode($item['series']) ?>'>
                    <?php else: ?>
                      <input type="hidden" name="series[]" value="">
                    <?php endif; ?>
                  </td>
                  <td><button type="button" class="btn btn-danger btn-sm" onclick="eliminarFila(this)">-</button></td>
                </tr>
                <?php endforeach; ?>
              <?php endif; ?>
            </tbody>
            <tfoot>
              <tr>
                <th colspan="5" class="text-right">Totales:</th>
                <th><span id="total_gravadas">0.00</span></th>
                <th><span id="total_igv">0.00</span></th>
                <th><span id="total_general">0.00</span></th>
                <th colspan="2"></th>
              </tr>
            </tfoot>
          </table>

          <div class="form-group">
            <label>Observaciones</label>
            <textarea name="observaciones" class="form-control" rows="3"><?= htmlspecialchars($compra['observaciones'] ?? '') ?></textarea>
          </div>
        </div>

        <div class="card-footer">
          <button type="submit" class="btn btn-primary"><i class="fas fa-save"></i> Guardar</button>
          <button type="button" class="btn btn-default" onclick="AbrirCompras()">Cancelar</button>
        </div>
      </form>
    </div>
  </div>
</section>

<!-- Modal para búsqueda de productos -->
<div class="modal fade" id="modalProductos" tabindex="-1" role="dialog">
  <div class="modal-dialog modal-lg" role="document">
    <div class="modal-content">
      <div class="modal-header">
        <h5 class="modal-title">Seleccionar Producto</h5>
        <button type="button" class="close" data-dismiss="modal">&times;</button>
      </div>
      <div class="modal-body">
        <div class="form-group">
          <input type="text" id="buscarProductoModal" class="form-control" placeholder="Buscar por descripción, código interno o código...">
        </div>
        <div class="table-responsive">
          <table class="table table-bordered table-hover table-sm">
                        <thead>
              <tr>
                <th style="width:90px;">Código</th>
                <th style="width:110px;">Cód. interno</th>
                <th>Nombre</th>
                <th style="width:100px;">Precio Venta</th>
                <th style="width:90px;">Acción</th>
              </tr>
            </thead>
            <tbody id="resultadosProductos">
              <!-- Resultados cargados vía AJAX -->
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
</div>

<!-- Modal para ingresar series -->
<div class="modal fade" id="modalSeries" tabindex="-1" role="dialog">
  <div class="modal-dialog" role="document">
    <div class="modal-content">
      <div class="modal-header">
        <h5 class="modal-title">Ingresar números de serie</h5>
        <button type="button" class="close" data-dismiss="modal">&times;</button>
      </div>
      <div class="modal-body">
        <div id="seriesInputs"></div>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-primary" onclick="guardarSeries()">Guardar Series</button>
      </div>
    </div>
  </div>
</div>

<!-- Modal para selección de proveedores -->
<div class="modal fade" id="modalProveedores" tabindex="-1" role="dialog">
  <div class="modal-dialog modal-lg" role="document">
    <div class="modal-content">
      <div class="modal-header">
        <h5 class="modal-title">Seleccionar Proveedor</h5>
        <button type="button" class="close" data-dismiss="modal">&times;</button>
      </div>
      <div class="modal-body">
        <div class="form-group">
          <input type="text" id="buscarProveedorModal" class="form-control" placeholder="Buscar por nombre o documento...">
        </div>
        <div class="table-responsive">
          <table class="table table-bordered table-hover table-sm">
            <thead>
              <tr>
                <th>Documento</th>
                <th>Nombre</th>
                <th>Acción</th>
              </tr>
            </thead>
            <tbody id="resultadosProveedores">
              <!-- Resultados cargados vía AJAX -->
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
</div>

<script>
var filaActual = null;
var filaParaAgregar = null;
var esEdicion = <?= $id ? 'true' : 'false' ?>;
var productosData = []; // Almacena los productos listados en el modal
var seleccionando = false; // Bandera para evitar duplicación por doble clic
var modalAbierto = false;  // Bandera para evitar apertura múltiple del modal

// Prevenir envío con Enter en campo de búsqueda de proveedor
$('#proveedor_buscar').on('keydown', function(e) {
    if (e.key === 'Enter') {
        e.preventDefault();
        buscarProveedor();
    }
});

// Al presionar Enter en el campo de búsqueda de productos
$('#producto_buscar').on('keypress', function(e) {
    if (e.which === 13) {
        e.preventDefault();
        let filtro = $(this).val().trim();
        abrirModalProductos(filtro);
    }
});

function abrirModalProductos(filtro) {
    if (modalAbierto) return; // Evita abrir el modal si ya está visible
    if (filtro === undefined) filtro = $('#producto_buscar').val().trim();

    let tipo = $('select[name="tipo_documento"]').val();
    let serie = $('#serie').val().trim();
    let numero = $('#numero').val().trim();
    let proveedorId = $('#proveedor_id').val();

    // 🔥 CORRECCIÓN: Si es StockInicial o PendienteFactura, no validar que el usuario haya buscado el proveedor
    let esAutocompletado = (tipo === 'StockInicial' || tipo === 'PendienteFactura');

    if (!tipo || !serie || !numero || (!esAutocompletado && !proveedorId)) {
        alert('Debe completar los datos del proveedor, tipo, serie y número antes de buscar productos.');
        return;
    }

    $.ajax({
        url: '/allmex/ApiFacturacion/controlador/controlador.php',
        method: 'POST',
        data: {
            accion: 'VERIFICAR_COMPRA_DUPLICADA',
            tipo_documento: tipo,
            serie: serie,
            numero: numero,
            proveedor_doc: $('#proveedor_doc').val().trim(),
            id: esEdicion ? <?= $id ?? 0 ?> : 0
        },
        success: function(response) {
            let data = JSON.parse(response);
            if (data.existe) {
                alert('Ya existe una compra con el mismo proveedor, tipo, serie y número. No puede agregar productos.');
            } else {
                $('#buscarProductoModal').val(filtro);
                $('#modalProductos').modal('show');
                modalAbierto = true;
                $('#modalProductos').on('hidden.bs.modal', function() {
                    modalAbierto = false;
                });
                $('#modalProductos').one('shown.bs.modal', function() {
                    buscarProductosModal();
                });
            }
        },
        error: function() {
            alert('Error al verificar duplicado.');
        }
    });
}

$('#buscarProductoModal').on('keyup', function() {
    buscarProductosModal();
});

function buscarProductosModal() {
    let filtro = $('#buscarProductoModal').val();
    $('#resultadosProductos').html('<tr><td colspan="5" class="text-center">Buscando...</td></tr>');
    $.ajax({
        url: '/allmex/ApiFacturacion/controlador/controlador.php',
        method: 'POST',
        data: { 
            accion: 'BUSCAR_PRODUCTO_COMPRA', 
            filtro: filtro 
        },
        success: function(response) {
            try {
                let productos = JSON.parse(response);
                productosData = productos; 
                let html = '';
                if (productos.length === 0) {
                    html = '<tr><td colspan="5" class="text-center">No se encontraron productos</td></tr>';
                } else {
                    productos.forEach((p, idx) => {
                        html += `<tr data-producto-index="${idx}">
    <td>${escapeHtml(String(p.codigo))}</td>
    <td>${escapeHtml(String(p.codigointerno || ''))}</td>
    <td>${escapeHtml(String(p.nombre))}</td>
    <td>${p.precio}</td>
    <td><button class="btn btn-primary btn-sm btn-seleccionar-producto" data-index="${idx}">Seleccionar</button></td>
  </tr>`;
                    });
                }
                $('#resultadosProductos').html(html);
            } catch(e) {
                console.error('❌ Error al parsear JSON. El servidor devolvió:', response);
                $('#resultadosProductos').html('<tr><td colspan="5" class="text-danger">Error al cargar productos. Ver consola.</td></tr>');
            }
        },
        error: function(xhr, status, error) {
            console.error('❌ Error de conexión o servidor (Status:', status, ')');
            console.error('📄 Respuesta del servidor:', xhr.responseText);
            $('#resultadosProductos').html('<tr><td colspan="5" class="text-danger">Error de servidor (500). Revisa la consola.</td></tr>');
        }
    });
}

// Delegación de eventos para seleccionar producto
$(document).on('click', '.btn-seleccionar-producto', function() {
    let idx = $(this).data('index');
    let p = productosData[idx];
    if (p) {
        seleccionarProducto(p.codigo, p.nombre, p.precio, p.requiere_serie, p.codigoafectacion, p.unidad, p.cantidad_presentacion);
    } else {
        alert('Error: producto no encontrado');
    }
});

function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    str = String(str);
    return str.replace(/[&<>]/g, function(m) {
        if (m === '&') return '&amp;';
        if (m === '<') return '&lt;';
        if (m === '>') return '&gt;';
        return m;
    }).replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, function(c) {
        return c;
    });
}

function seleccionarProducto(codigo, nombre, precio, requiereSerie, codigoafectacion, unidad, factor) {
    if (seleccionando) return; // Evita ejecución múltiple
    seleccionando = true;
    
    // 👇 VERIFICAR SI EL PRODUCTO YA EXISTE EN LA TABLA DE DETALLE
    let existe = false;
    $('#detalle_body tr.fila-producto').each(function() {
        if ($(this).data('id') == codigo) {
            existe = true;
            return false; // rompe el each
        }
    });
    if (existe) {
        alert('El producto ya ha sido agregado al detalle. No se permite duplicar.');
        seleccionando = false;
        return;
    }
    
    // Deshabilitar temporalmente el botón que fue clickeado
    let btn = $('.btn-seleccionar-producto.active');
    if (btn.length === 0) btn = $(document.activeElement).closest('.btn-seleccionar-producto');
    if (btn.length) btn.prop('disabled', true).html('<i class="fas fa-spinner fa-spin"></i>');
    
    try {
        if (filaParaAgregar) {
            filaParaAgregar.find('input[name="producto_id[]"]').val(codigo);
            filaParaAgregar.find('.producto_input').val(nombre);
            filaParaAgregar.find('.precio').val(precio);
            filaParaAgregar.data('requiere-serie', requiereSerie);
            filaParaAgregar.data('afectacion', codigoafectacion);
            filaParaAgregar.attr('data-factor-base', parseInt(factor) || 1).attr('data-precio-base', precio);
            filaParaAgregar.find('td').eq(1).html(selectUnidadHtml(unidad, factor, requiereSerie));
            if (!requiereSerie) {
                filaParaAgregar.find('.series_input').val('');
            }
            filaParaAgregar = null;
        } else {
            let nuevaFila = crearFilaProducto(codigo, nombre, precio, requiereSerie, codigoafectacion, unidad, factor);
            $('#detalle_body').append(nuevaFila);
            let filaAgregada = $('#detalle_body tr.fila-producto').last();
            calcularLinea(filaAgregada.find('.cantidad'));
        }
        $('#modalProductos').modal('hide');
        calcularTotales();
    } finally {
        // Restaurar botón después de un breve retraso
        setTimeout(() => {
            if (btn.length) btn.prop('disabled', false).html('Seleccionar');
            seleccionando = false;
        }, 300);
    }
}

var ETIQUETAS_UNIDAD = { NIU: 'Unidad', BX: 'Caja', DZN: 'Docena', KG: 'Kilogramo', ZZ: 'Servicio' };
function etiquetaUnidad(codigo) { return ETIQUETAS_UNIDAD[codigo] || codigo || 'Unidad'; }

// Unidades en que se puede comprar un producto y su equivalencia en unidades de 1
function opcionesUnidad(unidad, factor, requiereSerie) {
    unidad = unidad || 'NIU'; factor = parseInt(factor) || 1;
    let propia = { codigo: unidad, factor: factor };
    if (requiereSerie) return [propia];               // con serie: solo su unidad
    if (unidad === 'BX')  return [propia, { codigo: 'NIU', factor: 1 }, { codigo: 'DZN', factor: 12 }];
    if (unidad === 'DZN') return [propia, { codigo: 'NIU', factor: 1 }];
    if (unidad === 'NIU') return [propia, { codigo: 'DZN', factor: 12 }];
    return [propia];
}

function selectUnidadHtml(unidad, factor, requiereSerie) {
    unidad = unidad || 'NIU';
    let esSerie = (requiereSerie === true) || (parseInt(requiereSerie) === 1);
    let h = '<select name="unidad[]" class="form-control unidad_sel" onchange="cambiarUnidad(this)">';
    for (let o of opcionesUnidad(unidad, factor, esSerie)) {
        h += '<option value="' + o.codigo + '" data-factor="' + o.factor + '"' + (o.codigo === unidad ? ' selected' : '') + '>' +
             etiquetaUnidad(o.codigo) + (o.factor > 1 ? ' (x' + o.factor + ')' : '') + '</option>';
    }
    return h + '</select>';
}

// Al cambiar la unidad: el precio se recalcula proporcionalmente (precio por unidad de 1 x equivalencia)
function cambiarUnidad(elem) {
    let fila = $(elem).closest('tr');
    let factorSel = parseFloat($(elem).find('option:selected').data('factor')) || 1;
    let factorBase = parseFloat(fila.attr('data-factor-base')) || 1;
    let precioBase = parseFloat(fila.attr('data-precio-base')) || 0;
    fila.find('.precio').val(((precioBase / factorBase) * factorSel).toFixed(2));
    calcularLinea(elem);
}

// Muestra cuántas unidades de 1 equivale la cantidad de la línea
function actualizarEquivalencia(fila) {
    let cant = parseFloat(fila.find('.cantidad').val()) || 0;
    let factor = parseFloat(fila.find('.unidad_sel option:selected').data('factor')) || 1;
    let eq = Math.round(cant * factor * 100) / 100;
    fila.find('.equiv').text(factor !== 1 ? '= ' + eq + ' unid.' : '');
}

function crearFilaProducto(codigo, nombre, precio, requiereSerie, codigoafectacion, unidad, factor) {
    unidad = unidad || 'NIU'; factor = parseInt(factor) || 1;
    let seriesHtml = requiereSerie ? 
        '<button type="button" class="btn btn-info btn-sm" onclick="ingresarSeries(this)">Series</button>' +
        '<input type="hidden" name="series[]" class="series_input" value="">' :
        '<input type="hidden" name="series[]" value="">';
    
    let filaPrincipal = `<tr class="fila-producto" data-id="${codigo}" data-afectacion="${codigoafectacion}" data-factor-base="${factor}" data-precio-base="${precio}">
        <td><input type="hidden" name="producto_id[]" value="${codigo}"><input type="text" class="form-control producto_input" readonly></td>
        <td>${selectUnidadHtml(unidad, factor, requiereSerie)}</td>
        <td><input type="number" name="cantidad[]" class="form-control cantidad" value="1" step="0.01" min="0" onchange="calcularLinea(this)"><small class="text-muted equiv"></small></td>
        <td><input type="number" name="precio[]" class="form-control precio" value="${precio}" step="0.01" min="0" onchange="calcularLinea(this)"></td>
        <td class="text-center"><input type="checkbox" name="incluye_igv[]" class="incluye_igv" checked onchange="calcularLinea(this)"></td>
        <td><input type="text" class="form-control valor_neto" readonly></td>
        <td><input type="text" class="form-control igv_linea" readonly></td>
        <td><input type="text" class="form-control total_linea" readonly></td>
        <td>${seriesHtml}</td>
        <td><button type="button" class="btn btn-danger btn-sm" onclick="eliminarFila(this)">-</button></td>
    </tr>`;
    
    let filaSeries = `<tr class="fila-series" style="display: none;" data-producto="${codigo}">
        <td colspan="10"><div class="series-container"></div></td>
    </tr>`;
    
    let $fila = $(filaPrincipal + filaSeries);
    $fila.find('.producto_input').val(nombre);
    return $fila;
}

function agregarFilaVacia() {
    let filaVacia = `<tr>
        <td><input type="hidden" name="producto_id[]" value=""><input type="text" class="form-control producto_input" placeholder="Seleccione producto" readonly></td>
        <td><input type="hidden" name="unidad[]" value=""></td>
        <td><input type="number" name="cantidad[]" class="form-control cantidad" value="1" step="0.01" min="0" onchange="calcularLinea(this)"></td>
        <td><input type="number" name="precio[]" class="form-control precio" value="0" step="0.01" min="0" onchange="calcularLinea(this)"></td>
        <td class="text-center"><input type="checkbox" name="incluye_igv[]" class="incluye_igv" onchange="calcularLinea(this)"></td>
        <td><input type="text" class="form-control valor_neto" readonly></td>
        <td><input type="text" class="form-control igv_linea" readonly></td>
        <td><input type="text" class="form-control total_linea" readonly></td>
        <td><input type="hidden" name="series[]" class="series_input" value=""></td>
        <td><button type="button" class="btn btn-danger btn-sm" onclick="eliminarFila(this)">-</button></td>
    </tr>`;
    $('#detalle_body').append(filaVacia);
}

function calcularLinea(elemento) {
    let fila = $(elemento).closest('tr.fila-producto');
    let cantidad = parseFloat(fila.find('.cantidad').val()) || 0;
    let precio = parseFloat(fila.find('.precio').val()) || 0;
    let incluyeIgv = fila.find('.incluye_igv').is(':checked');
    let afectacion = fila.data('afectacion') || '10';
    
    let netoUnitario, igvUnitario;
    if (incluyeIgv && afectacion == '10') {
        netoUnitario = precio / 1.18;
        igvUnitario = netoUnitario * 0.18;
    } else {
        netoUnitario = precio;
        igvUnitario = (afectacion == '10') ? netoUnitario * 0.18 : 0;
    }
    let valorNetoTotal = cantidad * netoUnitario;
    let igvTotal = cantidad * igvUnitario;
    let totalLinea = cantidad * (netoUnitario + igvUnitario);
    
    fila.find('.valor_neto').val(valorNetoTotal.toFixed(2));
    fila.find('.igv_linea').val(igvTotal.toFixed(2));
    fila.find('.total_linea').val(totalLinea.toFixed(2));
    actualizarEquivalencia(fila);
    calcularTotales();
}

function calcularTotales() {
    let totalGravadas = 0, totalIgv = 0, totalGeneral = 0;
    $('#detalle_body tr.fila-producto').each(function() {
        totalGravadas += parseFloat($(this).find('.valor_neto').val()) || 0;
        totalIgv += parseFloat($(this).find('.igv_linea').val()) || 0;
        totalGeneral += parseFloat($(this).find('.total_linea').val()) || 0;
    });
    $('#total_gravadas').text(totalGravadas.toFixed(2));
    $('#total_igv').text(totalIgv.toFixed(2));
    $('#total_general').text(totalGeneral.toFixed(2));
}

function eliminarFila(btn) {
    let fila = $(btn).closest('tr.fila-producto');
    let productoId = fila.find('input[name="producto_id[]"]').val();
    $('tr.fila-series[data-producto="' + productoId + '"]').remove();
    fila.remove();
    calcularTotales();
}

function ingresarSeries(btn) {
    filaActual = $(btn).closest('tr');
    let cantidad = parseFloat(filaActual.find('.cantidad').val()) || 1;
    let seriesActuales = filaActual.find('.series_input').val();
    let seriesArray = seriesActuales ? JSON.parse(seriesActuales) : [];
    
    let html = '';
    for (let i = 0; i < cantidad; i++) {
        let valorSerie = seriesArray[i] ? seriesArray[i] : '';
        html += `<div class="form-group">
                    <label>Serie ${i+1}</label>
                    <input type="text" class="form-control serie-input" value="${valorSerie}">
                 </div>`;
    }
    $('#seriesInputs').html(html);
    $('#modalSeries').modal('show');
    $('.serie-input').removeClass('is-invalid');
}

function guardarSeries() {
    let series = [];
    let duplicados = false;
    let valores = [];
    $('.serie-input').each(function() {
        let valor = $(this).val().trim();
        if (valor === '') {
            $(this).addClass('is-invalid');
            duplicados = true;
        } else {
            if (valores.includes(valor)) {
                $(this).addClass('is-invalid');
                duplicados = true;
            } else {
                valores.push(valor);
                series.push(valor);
                $(this).removeClass('is-invalid');
            }
        }
    });
    if (duplicados) {
        alert('Existen series vacías o duplicadas. Por favor, corríjalas.');
        return;
    }
    if (filaActual) {
        filaActual.find('.series_input').val(JSON.stringify(series));
        let productoId = filaActual.find('input[name="producto_id[]"]').val();
        let filaSeries = $('tr.fila-series[data-producto="' + productoId + '"]');
        let seriesHtml = '<strong>Series: </strong>' + series.join(', ');
        filaSeries.find('.series-container').html(seriesHtml);
        filaSeries.show();
        let btn = filaActual.find('.btn-info, .btn-success');
        btn.text('Series (OK)').removeClass('btn-info').addClass('btn-success');
    }
    $('#modalSeries').modal('hide');
}

function buscarProveedor() {
    let filtro = $('#proveedor_buscar').val().trim();
    if (filtro.length < 2) {
        alert('Ingrese al menos 2 caracteres para buscar.');
        return;
    }
    $('#buscarProveedorModal').val(filtro);
    buscarProveedoresModal();
    $('#modalProveedores').modal('show');
}

$('#buscarProveedorModal').on('keyup', function() {
    buscarProveedoresModal();
});

function buscarProveedoresModal() {
    let filtro = $('#buscarProveedorModal').val();
    $.ajax({
        url: '/allmex/ApiFacturacion/controlador/controlador.php',
        method: 'POST',
        data: { accion: 'BUSCAR_PROVEEDOR', filtro: filtro },
        success: function(response) {
            try {
                let proveedores = JSON.parse(response);
                let html = '';
                proveedores.forEach(p => {
                    html += `<tr>
    <td>${escapeHtml(String(p.documento))}</td>
    <td>${escapeHtml(String(p.nombre))}</td>
    <td><button class="btn btn-primary btn-sm" onclick="seleccionarProveedor(${p.id}, '${escapeHtml(String(p.nombre))}', '${escapeHtml(String(p.documento))}')">Seleccionar</button></td>
  </tr>`;
                });
                $('#resultadosProveedores').html(html);
            } catch(e) {
                console.error('Error parseando JSON:', e, response);
            }
        },
        error: function() {
            console.error('Error AJAX');
        }
    });
}

function seleccionarProveedor(id, nombre, documento) {
    $('#proveedor_id').val(id);
    $('#proveedor_nombre').val(nombre);
    $('#proveedor_doc').val(documento);
    $('#modalProveedores').modal('hide');
}

function obtenerCorrelativoCompra(tipo, serie, callback) {
    $.ajax({
        url: '/allmex/ApiFacturacion/controlador/controlador.php',
        method: 'POST',
        data: { accion: 'OBTENER_CORRELATIVO_COMPRA', tipo_documento: tipo, serie: serie },
        success: function(response) {
            callback(response.trim());
        },
        error: function() {
            console.error('Error al obtener correlativo');
        }
    });
}

$(document).ready(function() {
    if (!esEdicion) {
        $('#tipo_documento').trigger('change');
    }

    $('#tipo_documento').on('change', function() {
        let tipo = $(this).val();
        let esStockInicial = (tipo === 'StockInicial' || tipo === 'PendienteFactura');
        
        if (esStockInicial) {
            $('#serie').val('0001').prop('readonly', true);
            $('#numero').prop('readonly', true);
            
            // Deshabilitar búsqueda de proveedor
            $('#proveedor_buscar').prop('disabled', true).val('PROVEEDOR INICIAL');
            $('#proveedor_info .btn-default').prop('disabled', true);
            
            // Autocompletar correlativo y proveedor vía AJAX
            obtenerCorrelativoCompra(tipo, '0001', function(numero) {
                $('#numero').val(numero);
            });
            
            $.ajax({
                url: '/allmex/ApiFacturacion/controlador/controlador.php',
                method: 'POST',
                data: { accion: 'BUSCAR_PROVEEDOR', filtro: '99999999999' },
                success: function(response) {
                    try {
                        let proveedores = JSON.parse(response);
                        if (proveedores.length > 0) {
                            let p = proveedores[0];
                            $('#proveedor_id').val(p.id);
                            $('#proveedor_nombre').val(p.nombre).prop('readonly', true);
                            $('#proveedor_doc').val(p.documento).prop('readonly', true);
                        } else {
                            // Fallback si no está creado en BD
                            $('#proveedor_id').val('1'); 
                            $('#proveedor_nombre').val('PROVEEDOR INICIAL').prop('readonly', true);
                            $('#proveedor_doc').val('99999999999').prop('readonly', true);
                        }
                    } catch(e) {
                        console.error('Error al cargar proveedor genérico:', e);
                    }
                }
            });
        } else {
            $('#serie').prop('readonly', false);
            $('#numero').prop('readonly', false);
            $('#proveedor_buscar').prop('disabled', false).val('');
            $('#proveedor_nombre').prop('readonly', false);
            $('#proveedor_doc').prop('readonly', false);
            $('#proveedor_info .btn-default').prop('disabled', false);
            
            if ($('#proveedor_nombre').val() === 'PROVEEDOR INICIAL' || $('#proveedor_nombre').val() === 'PROVEEDOR') {
                $('#proveedor_id').val('');
                $('#proveedor_nombre').val('');
                $('#proveedor_doc').val('');
            }
        }
    });

        let guardandoCompra = false; // bandera anti doble click

    $('#frmCompra').on('submit', function(e) {
        e.preventDefault();

        // 🔒 Si ya se está guardando, no hacer nada
        if (guardandoCompra) return;

        // Validación previa
        if ($('#detalle_body tr.fila-producto').length === 0) {
            alert('Debe agregar al menos un producto.');
            return;
        }
        let valido = true;
        $('#detalle_body tr.fila-producto').each(function() {
            if ($(this).find('.btn-info, .btn-success').length > 0) {
                let cantidad = parseFloat($(this).find('.cantidad').val()) || 0;
                let cantidadEntera = Math.floor(cantidad);
                let seriesInput = $(this).find('.series_input').val();
                let series = seriesInput ? JSON.parse(seriesInput) : [];
                if (series.length !== cantidadEntera) {
                    alert('Error: El producto "' + $(this).find('.producto_input').val() + '" requiere ' + cantidadEntera + ' números de serie, pero se ingresaron ' + series.length);
                    valido = false;
                    return false;
                }
                for (let i = 0; i < series.length; i++) {
                    if (series[i].trim() === '') {
                        alert('Error: El número de serie ' + (i+1) + ' del producto "' + $(this).find('.producto_input').val() + '" está vacío.');
                        valido = false;
                        return false;
                    }
                }
            }
        });
        if (!valido) return;

        // 🔒 Bloquear el botón Guardar y todos los submit del form
        guardandoCompra = true;
        let $btnGuardar = $(this).find('button[type="submit"]');
        let htmlOriginal = $btnGuardar.html();
        $btnGuardar
            .prop('disabled', true)
            .html('<i class="fas fa-spinner fa-spin"></i> Guardando...');

        // Deshabilitar también el botón Cancelar para evitar navegación accidental
        let $btnCancelar = $(this).find('button[type="button"]').filter(function(){
            return ($(this).attr('onclick') || '').indexOf('AbrirCompras') !== -1;
        });
        $btnCancelar.prop('disabled', true);

        let formData = $(this).serialize();
        $.ajax({
            url: $(this).attr('action'),
            type: 'POST',
            data: formData,
            success: function(response) {
                if (response.trim() === 'ok') {
                    alert('Compra guardada correctamente');
                    AbrirCompras();
                    // No restauramos los botones porque el formulario ya fue reemplazado
                } else {
                    alert('Error al guardar: ' + response);
                    // 🔓 Restaurar botones para permitir corregir y reintentar
                    guardandoCompra = false;
                    $btnGuardar.prop('disabled', false).html(htmlOriginal);
                    $btnCancelar.prop('disabled', false);
                }
            },
            error: function() {
                alert('Error en la petición');
                // 🔓 Restaurar botones
                guardandoCompra = false;
                $btnGuardar.prop('disabled', false).html(htmlOriginal);
                $btnCancelar.prop('disabled', false);
            }
        });
    });

    $('#detalle_body tr.fila-producto').each(function() { actualizarEquivalencia($(this)); });
    calcularTotales();
});
</script>