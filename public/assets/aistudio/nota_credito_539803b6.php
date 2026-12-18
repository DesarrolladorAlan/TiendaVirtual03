<?php
// nota_credito.php
if (session_status() === PHP_SESSION_NONE) { session_start(); }
require_once __DIR__ . '/../ApiFacturacion/ado/clsLocal.php';
$objLocalNC = new clsLocal();
$idLocalNC = $objLocalNC->localDeUsuario($_SESSION['usuario_id'] ?? 0);
$localNC = $idLocalNC ? $objLocalNC->obtener($idLocalNC) : null;
require_once("../ApiFacturacion/ado/clsEmisor.php");
require_once("../ApiFacturacion/ado/clsCompartido.php");
require_once("../ApiFacturacion/ado/clsCliente.php");
require_once("../ApiFacturacion/ado/clsVenta.php"); // Para buscar ventas

$id = null;
$objEmisor = new clsEmisor();
$listado = $objEmisor->consultarListaEmisores();

$objCompartido = new clsCompartido();
$monedas = $objCompartido->listarMonedas();

// Solo notas de crédito (código 07)
$comprobantes = $objCompartido->listarComprobantesCodigo('07');
$comprobantes = $comprobantes->fetchAll(PDO::FETCH_NAMED);

// Tipos de comprobante para referencia (facturas y boletas)
$comprobantesNotas = $objCompartido->listarComprobantesNotas();
$comprobantesNotas = $comprobantesNotas->fetchAll(PDO::FETCH_NAMED);

$documentos = $objCompartido->listarTipoDocumento();

$motivos = $objCompartido->listarTablaParametrica("C");
$motivos = $motivos->fetchAll(PDO::FETCH_NAMED);

$objCliente = new clsCliente();
$objVenta = new clsVenta(); // Para consultar ventas
?>

<section class="content">
  <div class="container-fluid">
    <div class="card card-info">
      <div class="card-header">
        <h3 class="card-title"><i class="fas fa-file-invoice"></i> NOTA DE CRÉDITO ELECTRÓNICA</h3>
        <div class="card-tools">
          <?php if ($localNC): ?>
            <span class="badge badge-light p-2"><i class="fas fa-store"></i> Local: <?= htmlspecialchars($localNC['nombre']) ?> (la serie y el stock son de este local)</span>
          <?php else: ?>
            <span class="badge badge-danger p-2"><i class="fas fa-exclamation-triangle"></i> Su usuario no tiene un local asignado: no podrá emitir</span>
          <?php endif; ?>
        </div>
      </div>
      <div class="card-body">
        <form id="frmNotaCredito" name="frmNotaCredito" method="post" action="/allmex/ApiFacturacion/controlador/controlador.php">
          <input type="hidden" name="accion" value="GUARDAR_NC">
          <input type="hidden" name="usuario_id" value="<?= $_SESSION['usuario_id'] ?? $_SESSION['id'] ?? 1 ?>">

          <!-- Fila 1: Fecha, Moneda, Tipo Comprobante -->
          <div class="row">
            <div class="col-md-4">
              <div class="form-group">
                <label>Fecha Emisión</label>
                <input class="form-control" type="date" name="fecha_emision" id="fecha_emision" value="<?php echo date('Y-m-d'); ?>" />
              </div>
            </div>
            <div class="col-md-4">
              <div class="form-group">
                <label>Moneda</label>
                <select class="form-control" name="moneda" id="moneda">
                  <?php while ($fila = $monedas->fetch(PDO::FETCH_NAMED)) { ?>
                    <option value="<?php echo $fila['codigo']; ?>"><?php echo $fila['descripcion']; ?></option>
                  <?php } ?>
                </select>
              </div>
            </div>
            <div class="col-md-4">
              <div class="form-group">
                <label>Tipo Comprobante</label>
                <select class="form-control" name="tipocomp" id="tipocomp" onchange="ConsultarSerie()">
                  <?php foreach ($comprobantes as $fila) { ?>
                    <option value="<?php echo $fila['codigo']; ?>" <?php echo $fila['codigo'] == '07' ? 'selected' : ''; ?>>
                      <?php echo $fila['descripcion']; ?>
                    </option>
                  <?php } ?>
                </select>
              </div>
            </div>
          </div>

          <!-- Fila 2: Serie, Correlativo -->
          <div class="row">
            <div class="col-md-4">
              <div class="form-group">
                <input type="hidden" name="venta_ref_id" id="venta_ref_id" value="">
                <label>Serie</label>
                <select class="form-control" name="idserie" id="idserie" onchange="ConsultarCorrelativo()">
                </select>
              </div>
            </div>
            <div class="col-md-4">
              <div class="form-group">
                <label>Correlativo</label>
                <input class="form-control" type="number" name="correlativo" id="correlativo" readonly />
              </div>
            </div>
            <div class="col-md-4">
              <!-- vacío -->
            </div>
          </div>

          <!-- Campo oculto para emisor -->
          <div style="display: none;">
            <select class="form-control" id="idemisor" name="idemisor">
              <?php while ($fila = $listado->fetch(PDO::FETCH_NAMED)) { ?>
                <option value="<?php echo $fila['id']; ?>"><?php echo $fila['razon_social']; ?></option>
              <?php } ?>
            </select>
          </div>

          <hr>

          <!-- Sección de documento de referencia (ahora primero) -->
          <h4>Documento de Referencia</h4>
          <div class="row">
            <div class="col-md-3">
              <div class="form-group">
                <label>Tipo</label>
                <select class="form-control" name="tipocomp_ref" id="tipocomp_ref">
                  <?php foreach ($comprobantesNotas as $fila) { ?>
                    <option value="<?php echo $fila['codigo']; ?>"><?php echo $fila['descripcion']; ?></option>
                  <?php } ?>
                </select>
              </div>
            </div>
            <div class="col-md-3">
              <div class="form-group">
                <label>Serie</label>
                <input type="text" class="form-control" name="serie_ref" id="serie_ref" />
              </div>
            </div>
            <div class="col-md-3">
              <div class="form-group">
                <label>Correlativo</label>
                <div class="input-group">
                  <input class="form-control" type="number" name="correlativo_ref" id="correlativo_ref" />
                  <div class="input-group-append">
                    <button class="btn btn-default" type="button" onclick="buscarComprobanteReferencia()" title="Buscar comprobante">
                      <i class="fa fa-search"></i>
                    </button>
                  </div>
                </div>
              </div>
            </div>
            <div class="col-md-3">
              <div class="form-group">
                <label>Motivo</label>
                <select class="form-control" name="motivo" id="motivo">
                  <?php foreach ($motivos as $fila) { ?>
                    <option value="<?php echo $fila['codigo']; ?>"><?php echo $fila['descripcion']; ?></option>
                  <?php } ?>
                </select>
              </div>
            </div>
          </div>

          <hr>

          <!-- Sección de datos del cliente (se cargará automáticamente) -->
          <h4>Datos del Cliente</h4>
          <div class="row">
            <div class="col-md-2">
              <div class="form-group">
                <label>Tipo Doc.</label>
                <select class="form-control" name="tipodoc" id="tipodoc">
                  <?php while ($fila = $documentos->fetch(PDO::FETCH_NAMED)) { ?>
                    <option value="<?php echo $fila['codigo']; ?>"><?php echo $fila['descripcion']; ?></option>
                  <?php } ?>
                </select>
              </div>
            </div>
            <div class="col-md-3">
              <div class="form-group">
                <label>Nro. Documento</label>
                <input class="form-control" type="text" name="nrodoc" id="nrodoc" readonly />
              </div>
            </div>
            <div class="col-md-4">
              <div class="form-group">
                <label>Nombre/Razón Social</label>
                <input class="form-control" type="text" name="razon_social" id="razon_social" readonly />
              </div>
            </div>
            <div class="col-md-3">
              <div class="form-group">
                <label>Dirección</label>
                <input class="form-control" type="text" name="direccion" id="direccion" readonly />
              </div>
            </div>
          </div>

          <hr>
          
          <!-- Sección de productos (se cargará el detalle del comprobante original) -->
          <h4>Detalle de Productos (Devolución)</h4>
          <div class="row mb-3">
            <div class="col-md-6">
              <div class="input-group">
                <input type="text" id="producto_buscar" class="form-control" placeholder="Buscar producto adicional (opcional)...">
                <div class="input-group-append">
                  <button class="btn btn-default" type="button" onclick="abrirModalProductos()"><i class="fas fa-search"></i></button>
                </div>
              </div>
            </div>
          </div>

          <div class="table-responsive">
            <table class="table table-bordered table-hover" id="tabla_detalle">
              <thead>
                <tr>
                  <th>Producto</th>
                  <th>Cantidad</th>
                  <th>Precio</th>
                  <th>Incluye IGV</th>
                  <th>Valor Neto</th>
                  <th>IGV</th>
                  <th>Total</th>
                  <th>Series</th>
                </tr>
              </thead>
              <tbody id="detalle_body">
                <!-- Las filas se agregarán dinámicamente -->
              </tbody>
              <tfoot>
                <tr>
                  <th colspan="4" class="text-right">Totales:</th>
                  <th><span id="total_gravadas">0.00</span></th>
                  <th><span id="total_igv">0.00</span></th>
                  <th><span id="total_general">0.00</span></th>
                  <th></th>
                </tr>
              </tfoot>
            </table>
          </div>

          <div class="row">
            <div class="col-md-12 text-right">
              <button type="submit" class="btn btn-primary"><i class="fa fa-save"></i> Guardar</button>
              <button type="button" class="btn btn-danger" onclick="CancelarVenta();"><i class="far fa-trash-alt"></i> Cancelar</button>
            </div>
          </div>
        </form>
      </div>
    </div>
  </div>
</section>

<!-- Modal para búsqueda de productos adicionales -->
<div class="modal fade" id="modalProductos" tabindex="-1" role="dialog">
  <div class="modal-dialog modal-xl" role="document">
    <div class="modal-content">
      <div class="modal-header">
        <h5 class="modal-title">Seleccionar Producto</h5>
        <button type="button" class="close" data-dismiss="modal">&times;</button>
      </div>
      <div class="modal-body">
        <div class="row">
          <div class="col-md-6">
            <div class="form-group">
              <label>Buscar por nombre o código:</label>
              <input type="text" id="buscarProductoModal" class="form-control" placeholder="Ingrese texto...">
            </div>
          </div>
          <div class="col-md-6">
            <div class="form-group">
              <label>Buscar por serie (opcional):</label>
              <input type="text" id="buscarSerieModal" class="form-control" placeholder="Número de serie...">
            </div>
          </div>
        </div>
        <div class="table-responsive">
          <table class="table table-bordered table-hover table-sm">
            <thead>
              <tr>
                <th>Código</th>
                <th>Nombre</th>
                <th>Precio</th>
                <th>Stock</th>
                <th>Serie</th>
                <th>Acción</th>
              </tr>
            </thead>
            <tbody id="resultadosProductos">
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
</div>

<!-- Modal para ingresar series (si se requieren) -->
<div class="modal fade" id="modalSeries" tabindex="-1" role="dialog">
  <div class="modal-dialog" role="document">
    <div class="modal-content">
      <div class="modal-header">
        <h5 class="modal-title">Elegir números de serie</h5>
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

<script>
// Variables globales
var filaParaAgregar = null;
var esEdicion = false;
var filaActual = null;

$(document).ready(function() {
  ConsultarSerie();
  $('#tipocomp_ref').on('change', elegirSerieSegunReferencia);

  $('#motivo').on('change', function() {
    let motivo = $(this).val();
    // Códigos: 01 = Anulación de la operación, 02 = Error en el RUC
    if (motivo === '01' || motivo === '02' || motivo === '04' || motivo === '06') {
        $('#producto_buscar').prop('disabled', true);
        $('.btn-success[onclick*="agregarFilaVacia"]').prop('disabled', true);
        $('#buscarProductoModal, #buscarSerieModal').prop('disabled', true);
        $('.btn-default[onclick="abrirModalProductos()"]').prop('disabled', true);
    } else {
        $('#producto_buscar').prop('disabled', false);
        $('.btn-success[onclick*="agregarFilaVacia"]').prop('disabled', false);
        $('#buscarProductoModal, #buscarSerieModal').prop('disabled', false);
        $('.btn-default[onclick="abrirModalProductos()"]').prop('disabled', false);
    }
  });

  // Al cargar la página, aplicar la regla si el motivo ya está seleccionado
  setTimeout(function() {
      $('#motivo').trigger('change');
  }, 500);
});

// Funciones para series y correlativo
function ConsultarSerie() {
  $.ajax({
    method: "POST",
    url: '/allmex/ApiFacturacion/controlador/controlador.php',
    data: {
      "accion": "LISTAR_SERIES",
      "tipocomp": $("#tipocomp").val()
    }
  }).done(function(text) {
    try {
      let json = JSON.parse(text);
      let series = json.series;
      if (json.aviso) { alert(json.aviso); }
      let options = '';
      for (let i = 0; i < series.length; i++) {
        options += '<option value="' + series[i].id + '">' + series[i].serie + '</option>';
      }
      $("#idserie").html(options);
      elegirSerieSegunReferencia();
    } catch(e) {
      console.error('Error parseando JSON:', e);
      alert('Error al cargar series.');
    }
  });
}

// La serie de una nota de crédito debe empezar con F si modifica una factura y con B si modifica una boleta
function elegirSerieSegunReferencia() {
  let letra = $("#tipocomp_ref").val() === '03' ? 'B' : 'F';
  let $op = $("#idserie option").filter(function() { return $(this).text().trim().charAt(0) === letra; }).first();
  if ($op.length) { $("#idserie").val($op.val()); }
  ConsultarCorrelativo();
}

function ConsultarCorrelativo() {
  $.ajax({
    method: "POST",
    url: '/allmex/ApiFacturacion/controlador/controlador.php',
    data: {
      "accion": "OBTENER_CORRELATIVO",
      "idserie": $("#idserie").val()
    }
  }).done(function(correlativo) {
    $("#correlativo").val(correlativo);
  });
}

// Se mantiene tu función original buscarComprobanteRef por compatibilidad
function buscarComprobanteRef() {
  let tipoRef = $("#tipocomp_ref").val();
  let serieRef = $("#serie_ref").val().trim();
  let correlativoRef = $("#correlativo_ref").val().trim();

  if (!serieRef || !correlativoRef) {
    alert('Debe ingresar serie y correlativo del comprobante a referenciar.');
    return;
  }

  $.ajax({
    url: '/allmex/ApiFacturacion/controlador/controlador.php',
    method: 'POST',
    data: {
      accion: 'BUSCAR_COMPROBANTE_REFERENCIA',
      tipo: tipoRef,
      serie: serieRef,
      correlativo: correlativoRef
    },
    success: function(response) {
      try {
        let data = JSON.parse(response);
        if (data.error) {
          alert(data.error);
          return;
        }
        $('#tipodoc').val(data.cliente.tipodoc);
        $('#nrodoc').val(data.cliente.nrodoc);
        $('#razon_social').val(data.cliente.razon_social);
        $('#direccion').val(data.cliente.direccion);
        $('#detalle_body').empty();
        data.detalle.forEach(item => {
          let fila = crearFilaProductoDesdeVenta(item);
          $('#detalle_body').append(fila);
        });
        calcularTotales();
      } catch(e) {
        console.error('Error parseando JSON:', e, response);
        alert('Error al procesar la respuesta.');
      }
    },
    error: function(xhr, status, error) {
      console.error('Error AJAX:', error);
      alert('Error en la búsqueda.');
    }
  });
}

// Función para abrir modal de productos adicionales (opcional)
function abrirModalProductos() {
  let filtro = $('#producto_buscar').val();
  $('#buscarProductoModal').val(filtro);
  $('#resultadosProductos').html('');
  $('#modalProductos').modal('show');
  buscarProductosModal();
}

$('#buscarProductoModal').on('keyup', function() {
  buscarProductosModal();
});

$('#buscarSerieModal').on('keyup', function() {
  buscarProductosModal();
});

function buscarProductosModal() {
  let filtro = $('#buscarProductoModal').val();
  let filtroSerie = $('#buscarSerieModal').val();
  $.ajax({
    url: '/allmex/ApiFacturacion/controlador/controlador.php',
    method: 'POST',
    data: {
      accion: 'BUSCAR_PRODUCTOS_ACTIVOS',
      filtro: filtro,
      filtro_serie: filtroSerie
    },
    success: function(response) {
      try {
        let productos = JSON.parse(response);
        let html = '';
        productos.forEach(p => {
          let requiereSerie = parseInt(p.requiere_serie);
          let stock = parseFloat(p.stock_actual) || 0;
          let selectSeries = '';
          if (requiereSerie && p.series && p.series.length > 0) {
            selectSeries = '<select class="form-control form-control-sm serie-select" data-producto="' + p.codigo + '">';
            p.series.forEach(s => {
              selectSeries += '<option value="' + s.id + '">' + s.numero_serie + '</option>';
            });
            selectSeries += '</select>';
          } else if (requiereSerie && p.series && p.series.length === 0) {
            selectSeries = '<span class="text-danger">Sin stock</span>';
          } else {
            selectSeries = '<span class="text-muted">No aplica</span>';
          }
          html += `<tr>
            <td>${p.codigo}</td>
            <td>${p.nombre}</td>
            <td>${p.precio}</td>
            <td>${stock}</td>
            <td>${selectSeries}</td>
            <td><button class="btn btn-primary btn-sm" onclick="seleccionarProductoConSerie(${p.codigo}, '${p.nombre}', ${p.precio}, ${requiereSerie}, '${p.codigoafectacion}')">Agregar</button></td>
          </tr>`;
        });
        $('#resultadosProductos').html(html);
      } catch(e) {
        console.error('Error parseando JSON:', e, response);
      }
    },
    error: function(xhr, status, error) {
      console.error('Error AJAX:', error);
    }
  });
}

function seleccionarProductoConSerie(codigo, nombre, precio, requiereSerie, codigoafectacion) {
  let serieId = null;
  if (requiereSerie) {
    let select = $('.serie-select[data-producto="' + codigo + '"]');
    if (select.length > 0) {
      serieId = select.val();
    } else {
      alert('No hay series disponibles para este producto.');
      return;
    }
  }
  agregarProductoConSerie(codigo, nombre, precio, codigoafectacion, serieId);
}

function agregarProductoConSerie(codigo, nombre, precio, codigoafectacion, serieId) {
  let nuevaFila = crearFilaProducto(codigo, nombre, precio, codigoafectacion);
  $('#detalle_body').append(nuevaFila);
  let filaAgregada = $('#detalle_body tr.fila-producto').last();
  if (serieId) {
    filaAgregada.find('.series_input').val(JSON.stringify([serieId]));
    let btn = filaAgregada.find('.btn-info');
    btn.text('Series (OK)').removeClass('btn-info').addClass('btn-success');
    let productoId = codigo;
    let filaSeries = $('tr.fila-series[data-producto="' + productoId + '"]');
    let textoSerie = $('.serie-select option[value="' + serieId + '"]').text();
    filaSeries.find('.series-container').html('<strong>Serie: </strong>' + textoSerie);
    filaSeries.show();
  }
  calcularLinea(filaAgregada.find('.cantidad'));
  $('#modalProductos').modal('hide');
}

function crearFilaProducto(codigo, nombre, precio, codigoafectacion) {
  return `<tr class="fila-producto" data-id="${codigo}" data-afectacion="${codigoafectacion}">
    <td><input type="hidden" name="producto_id[]" value="${codigo}"><input type="text" class="form-control producto_input" value="${nombre}" readonly></td>
    <td><input type="number" name="cantidad[]" class="form-control cantidad" value="1" step="1" min="1" onchange="actualizarCantidad(this)"></td>
    <td><input type="number" name="precio[]" class="form-control precio" value="${precio}" step="0.01" min="0" onchange="calcularLinea(this)"></td>
    <td class="text-center"><input type="checkbox" name="incluye_igv[]" class="incluye_igv" checked onchange="calcularLinea(this)"></td>
    <td><input type="text" class="form-control valor_neto" readonly></td>
    <td><input type="text" class="form-control igv_linea" readonly></td>
    <td><input type="text" class="form-control total_linea" readonly></td>
    <td><button type="button" class="btn btn-info btn-sm" onclick="ingresarSeries(this)">Series</button><input type="hidden" name="series[]" class="series_input" value=""></td>
    <td><button type="button" class="btn btn-danger btn-sm" onclick="eliminarFila(this)">-</button></td>
  </tr><tr class="fila-series" style="display: none;" data-producto="${codigo}"><td colspan="9"><div class="series-container"></div></td></tr>`;
}

function actualizarCantidad(elemento) {
  let fila = $(elemento).closest('tr');
  let cantidad = parseInt(fila.find('.cantidad').val()) || 1;
  let seriesInput = fila.find('.series_input').val();
  let series = seriesInput ? JSON.parse(seriesInput) : [];
  if (series.length > 0 && series.length !== cantidad) {
    fila.find('.series_input').val('');
    fila.find('.btn-info, .btn-success').text('Series').removeClass('btn-success').addClass('btn-info');
    let productoId = fila.find('input[name="producto_id[]"]').val();
    $('tr.fila-series[data-producto="' + productoId + '"]').hide().find('.series-container').empty();
  }
  calcularLinea(elemento);
}

function agregarFilaVacia() {
  let filaVacia = `<tr>
    <td><input type="hidden" name="producto_id[]" value=""><input type="text" class="form-control producto_input" placeholder="Seleccione producto" readonly></td>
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

function eliminarFila(btn) {
  $(btn).closest('tr').remove();
  calcularTotales();
}

function calcularLinea(elemento) {
  let fila = $(elemento).closest('tr');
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

function CancelarVenta() {
  if (confirm('¿Está seguro de cancelar la nota de crédito?')) {
    $.ajax({
      method: "POST",
      url: '/allmex/ApiFacturacion/controlador/controlador.php',
      data: { "accion": "CANCELAR_CARRITO" }
    }).done(function() {
      $('#detalle_body').empty();
      calcularTotales();
    });
  }
}

function ingresarSeries(btn) {
  filaActual = $(btn).closest('tr');
  let productoId = filaActual.find('input[name="producto_id[]"]').val();
  let cantidad = parseInt(filaActual.find('.cantidad').val()) || 1;
  let seriesActuales = filaActual.find('.series_input').val();
  let seriesSeleccionadas = seriesActuales ? JSON.parse(seriesActuales) : [];
  obtenerSeriesDisponibles(productoId, function(series) {
    if (series.length < cantidad) {
      alert('No hay suficientes series disponibles. Disponibles: ' + series.length);
      return;
    }
    let html = '<p>Seleccione exactamente <strong>' + cantidad + '</strong> series:</p>';
    for (let i = 0; i < series.length; i++) {
      let checked = seriesSeleccionadas.includes(series[i].id) ? 'checked' : '';
      html += `<div class="form-check">
        <input class="form-check-input serie-check" type="checkbox" value="${series[i].id}" data-serie="${series[i].numero_serie}" ${checked}>
        <label class="form-check-label">${series[i].numero_serie}</label>
      </div>`;
    }
    $('#seriesInputs').html(html);
    $('#modalSeries').data('cantidad', cantidad);
    $('#modalSeries').modal('show');
  });
}

function guardarSeries() {
  let seleccionadas = [];
  $('.serie-check:checked').each(function() {
    seleccionadas.push({ id: $(this).val(), serie: $(this).data('serie') });
  });
  let cantidadRequerida = $('#modalSeries').data('cantidad');
  if (seleccionadas.length !== cantidadRequerida) {
    alert('Debe seleccionar exactamente ' + cantidadRequerida + ' series.');
    return;
  }
  if (filaActual) {
    let ids = seleccionadas.map(s => s.id);
    filaActual.find('.series_input').val(JSON.stringify(ids));
    let productoId = filaActual.find('input[name="producto_id[]"]').val();
    let filaSeries = $('tr.fila-series[data-producto="' + productoId + '"]');
    let seriesHtml = '<strong>Series: </strong>' + seleccionadas.map(s => s.serie).join(', ');
    filaSeries.find('.series-container').html(seriesHtml);
    filaSeries.show();
    let btn = filaActual.find('.btn-info, .btn-success');
    btn.text('Series (OK)').removeClass('btn-info').addClass('btn-success');
  }
  $('#modalSeries').modal('hide');
}

function obtenerSeriesDisponibles(producto_id, callback) {
  $.ajax({
    url: '/allmex/ApiFacturacion/controlador/controlador.php',
    method: 'POST',
    data: { accion: 'OBTENER_SERIES_DISPONIBLES', producto_id: producto_id },
    success: function(response) {
      try {
        let series = JSON.parse(response);
        callback(series);
      } catch(e) {
        console.error('Error parseando JSON:', e, response);
        alert('Error al obtener series: ' + response);
      }
    },
    error: function(xhr, status, error) {
      console.error('Error en la petición:', error);
    }
  });
}

function buscarComprobanteReferencia() {
    let tipo = $('#tipocomp_ref').val();
    let serie = $('#serie_ref').val().trim();
    let numero = $('#correlativo_ref').val().trim();

    if (!serie || !numero) {
        alert('Ingrese serie y número del comprobante.');
        return;
    }

    console.log("🔍 ENVIANDO AL BACKEND:", { tipo: tipo, serie: serie, correlativo: numero });

    $.ajax({
        url: '/allmex/ApiFacturacion/controlador/controlador.php',
        method: 'POST',
        data: {
            accion: 'BUSCAR_COMPROBANTE_REFERENCIA',
            tipo: tipo,
            serie: serie,
            correlativo: numero
        },
        success: function(response) {
            console.log("✅ RESPUESTA CRUDA DEL SERVIDOR:", response);
            try {
                let data = JSON.parse(response);
                if (data.error) {
                    console.warn("⚠️ ERROR DEL BACKEND:", data.error);
                    alert(data.error);
                    return;
                }
                // Llenar datos del cliente
                $('#tipodoc').val(data.cliente.tipodoc);
                $('#nrodoc').val(data.cliente.nrodoc);
                $('#razon_social').val(data.cliente.razon_social);
                $('#direccion').val(data.cliente.direccion);
                $('#venta_ref_id').val(data.venta_id);

                // Limpiar detalle anterior
                $('#detalle_body').empty();

                // Agregar productos
                data.detalle.forEach(item => {
                    let fila = crearFilaProductoDesdeVenta(
                        item.idproducto,
                        item.producto_nombre,
                        item.precio_unitario,
                        item.cantidad,
                        item.codigoafectacion,
                        item.series
                    );
                    $('#detalle_body').append(fila);
                });

                // Calcular totales
                $('#detalle_body tr.fila-producto').each(function() {
                    calcularLinea($(this).find('.cantidad'));
                });

            } catch(e) {
                console.error('❌ ERROR PARSEANDO JSON:', e);
                console.error('El servidor devolvió HTML o texto basura en lugar de JSON. Revisa la pestaña Network (Red) -> Response.');
                alert('Error al procesar la respuesta. Revisa la consola para más detalles.');
            }
        },
        error: function(xhr, status, error) {
            console.error('❌ ERROR AJAX:', error);
            console.error('Respuesta del servidor:', xhr.responseText);
            alert('Error de conexión al buscar el comprobante.');
        }
    });
}

function crearFilaProductoDesdeVenta(codigo, nombre, precio, cantidad, codigoafectacion, series) {
    let seriesHtml = '';
    let seriesNums = [];
    if (series && series.length > 0) {
        seriesHtml = '<span class="badge badge-info">' + series.map(s => s.numero_serie).join(', ') + '</span>';
        seriesNums = series.map(s => s.numero_serie);
    }
    return `<tr class="fila-producto" data-id="${codigo}" data-afectacion="${codigoafectacion}">
        <td><input type="hidden" name="producto_id[]" value="${codigo}"><input type="text" class="form-control producto_input" value="${nombre}" readonly></td>
        <td><input type="number" name="cantidad[]" class="form-control cantidad" value="${cantidad}" step="1" min="0" onchange="calcularLinea(this)"></td>
        <td><input type="number" name="precio[]" class="form-control precio" value="${precio}" step="0.01" min="0" onchange="calcularLinea(this)"></td>
        <td class="text-center"><input type="checkbox" name="incluye_igv[]" class="incluye_igv" checked onchange="calcularLinea(this)"></td>
        <td><input type="text" class="form-control valor_neto" readonly></td>
        <td><input type="text" class="form-control igv_linea" readonly></td>
        <td><input type="text" class="form-control total_linea" readonly></td>
        <td><input type="hidden" name="series[]" class="series_input" value='${JSON.stringify(seriesNums)}'>${seriesHtml}</td>
    </tr>`;
}

// 🔥 ENVÍO DEL FORMULARIO POR AJAX (AHORA ESPERA JSON)
$('#frmNotaCredito').on('submit', function(e) {
  e.preventDefault();

  if ($('#detalle_body tr').length === 0) {
    alert('Debe agregar al menos un producto.');
    return;
  }

  let formData = $(this).serialize();
  $.ajax({
    url: $(this).attr('action'),
    type: 'POST',
    data: formData,
    dataType: 'json',
    success: function(resp) {
      if (resp && resp.success) {
        alert('✅ Nota de crédito guardada correctamente');
        window.open('/allmex/ApiFacturacion/pdfNotaCredito.php?id=' + resp.id_nc, '_blank');
        if (typeof AbrirRegistroNC === 'function') AbrirRegistroNC();
        else location.reload();
      } else {
        alert('❌ Error al guardar: ' + (resp.error || 'desconocido'));
      }
    },
    error: function(xhr, status, error) {
      alert('❌ Error en la petición: ' + error + '\n\n' + xhr.responseText.substring(0, 500));
    }
  });
});
</script>