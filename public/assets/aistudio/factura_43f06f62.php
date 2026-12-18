<?php
if (session_status() === PHP_SESSION_NONE) { session_start(); }
require_once __DIR__ . '/../ApiFacturacion/ado/clsLocal.php';
$objLocalVenta = new clsLocal();
$idLocalVenta = $objLocalVenta->localDeUsuario($_SESSION['usuario_id'] ?? 0);
$localVenta = $idLocalVenta ? $objLocalVenta->obtener($idLocalVenta) : null;

// 🔥 NUEVO: ID de proforma origen (0 = venta directa sin proforma)
$proformaId = (int)($_GET['proforma_id'] ?? 0);

require_once("../ApiFacturacion/ado/clsEmisor.php");
require_once("../ApiFacturacion/ado/clsCompartido.php");
require_once("../ApiFacturacion/ado/clsCliente.php");

$id = null;
$objEmisor = new clsEmisor();
$listado = $objEmisor->consultarListaEmisores();

$objCompartido = new clsCompartido();
$monedas = $objCompartido->listarMonedas();

$comprobantes = $objCompartido->listarComprobantesCodigo('01');
$documentos = $objCompartido->listarTipoDocumento();

$objCliente = new clsCliente();
?>

<style>
/* Loader overlay */
#loader-overlay {
    position: fixed; top: 0; left: 0; width: 100%; height: 100%;
    background: rgba(0,0,0,0.5); z-index: 9999; display: none;
    justify-content: center; align-items: center; flex-direction: column; color: white;
}
.spinner {
    border: 6px solid #f3f3f3; border-top: 6px solid #3498db;
    border-radius: 50%; width: 50px; height: 50px;
    animation: spin 1s linear infinite; margin-bottom: 15px;
}
@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
.loader-text { font-size: 18px; background: rgba(0,0,0,0.7); padding: 8px 16px; border-radius: 8px; }
#tabla_detalle { width: 100%; table-layout: auto; }
#tabla_detalle th:first-child, #tabla_detalle td:first-child { min-width: 300px; width: auto; }
#tabla_detalle .producto_input { width: 100%; white-space: normal; word-wrap: break-word; font-size: 0.9rem; }
#tabla_detalle td { vertical-align: middle; }

/* 🔥 SCROLL PARA LA TABLA DEL MODAL */
#modalProductos .table-responsive {
    max-height: 400px;
    overflow-y: auto;
}
</style>

<section class="content">
  <div class="container-fluid">
    <div class="card card-info">
      <div class="card-header">
        <h3 class="card-title"><i class="fas fa-shopping-cart"></i> FACTURA ELECTRÓNICA</h3>
        <div class="card-tools">
          <?php if ($localVenta): ?>
            <span class="badge badge-light p-2"><i class="fas fa-store"></i> Local: <?= htmlspecialchars($localVenta['nombre']) ?> (de aquí se descuenta el stock)</span>
          <?php else: ?>
            <span class="badge badge-danger p-2"><i class="fas fa-exclamation-triangle"></i> Su usuario no tiene un local asignado: no podrá vender</span>
          <?php endif; ?>
        </div>
      </div>
      <div class="card-body">
        <form id="frmVenta" name="frmVenta" method="post" action="/allmex/ApiFacturacion/controlador/controlador.php">
          <input type="hidden" name="accion" value="GUARDAR_VENTA">
          <input type="hidden" name="usuario_id" value="<?= $_SESSION['usuario_id'] ?? $_SESSION['id'] ?? 1 ?>">

          <!-- 🔥 NUEVO: proforma origen y bandera de no descontar stock -->
          <input type="hidden" name="proforma_id" id="proforma_id" value="<?= $proformaId ?>">
          <input type="hidden" name="no_descontar_stock" id="no_descontar_stock" value="1">

          <!-- Cabecera -->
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
                <label>Forma de Pago</label>
                <select class="form-control" name="forma_pago" id="forma_pago">
                  <option value="Contado">Contado</option>
                  <option value="Credito">Crédito</option>
                </select>
              </div>
            </div>
          </div>
          <div class="row">
            <div class="col-md-4">
              <div class="form-group">
                <label>Tipo Comprobante</label>
                <select class="form-control" name="tipocomp" id="tipocomp" onchange="ConsultarSerie()">
                  <?php while ($fila = $comprobantes->fetch(PDO::FETCH_NAMED)) { ?>
                    <option value="<?php echo $fila['codigo']; ?>" <?php echo $fila['codigo'] == '01' ? 'selected' : ''; ?>>
                      <?php echo $fila['descripcion']; ?>
                    </option>
                  <?php } ?>
                </select>
              </div>
            </div>
            <div class="col-md-4">
              <div class="form-group">
                <label>Serie</label>
                <select class="form-control" name="idserie" id="idserie" onchange="ConsultarCorrelativo()"></select>
              </div>
            </div>
            <div class="col-md-4">
              <div class="form-group">
                <label>Correlativo</label>
                <input class="form-control" type="number" name="correlativo" id="correlativo" value="0" readonly style="background:#e9ecef;" />
              </div>
            </div>
          </div>
          <!-- Emisor oculto -->
          <div style="display: none;">
            <select class="form-control" id="idemisor" name="idemisor">
              <?php while ($fila = $listado->fetch(PDO::FETCH_NAMED)) { ?>
                <option value="<?php echo $fila['id']; ?>"><?php echo $fila['razon_social']; ?></option>
              <?php } ?>
            </select>
          </div>

          <!-- Crédito -->
          <div id="div_credito" style="display: none;">
            <div class="row">
              <div class="col-md-3">
                <div class="form-group">
                  <label>Número de Cuotas</label>
                  <div class="input-group">
                    <input type="number" name="cuotas" id="cuotas" min="1" class="form-control">
                    <div class="input-group-append">
                      <button type="button" class="btn btn-default" onclick="GenerarCuotas()"><i class="fa fa-plus"></i></button>
                    </div>
                  </div>
                </div>
              </div>
              <div class="col-md-3">
                <div id="div_monto_pendiente" class="form-group" style="display: none;">
                  <label>Monto Pendiente</label>
                  <input class="form-control" type="number" name="monto_pendiente" id="monto_pendiente" value="0.0" />
                </div>
              </div>
            </div>
            <div class="row">
              <div class="col-md-6">
                <table class="table table-bordered table-hover table-sm">
                  <thead class="text-center"><th>Cuota</th><th>Fecha</th><th>Monto</th></thead>
                  <tbody id="div_cuotas"></tbody>
                </table>
              </div>
            </div>
          </div>
          <hr>

          <!-- Datos del cliente -->
          <h4>Datos del Cliente</h4>
          <div class="row">
            <div class="col-md-2">
              <div class="form-group">
                <label>Tipo Doc.</label>
                <!-- 🔥 AGREGADO EL ONCHANGE PARA VALIDAR FACTURAS -->
                <select class="form-control" name="tipodoc" id="tipodoc" onchange="validarTipoDocumentoFactura()">
                  <?php while ($fila = $documentos->fetch(PDO::FETCH_NAMED)) { ?>
                    <option value="<?php echo $fila['codigo']; ?>" <?php echo ($fila['codigo'] == '6') ? 'selected' : ''; ?>>
                      <?php echo $fila['descripcion']; ?>
                    </option>
                  <?php } ?>
                </select>
              </div>
            </div>
            <div class="col-md-4">
              <div class="form-group">
                <label>Nro. Documento</label>
                <div class="input-group">
                  <!-- 🔥 AGREGADO maxlength y oninput para validar RUC en tiempo real -->
                  <input class="form-control" type="text" name="nrodoc" id="nrodoc" maxlength="11" oninput="this.value = this.value.replace(/[^0-9]/g, '')" />
                  <div class="input-group-append">
                    <button type="button" class="btn btn-default" onclick="buscarClienteUnificado()" title="Buscar cliente">
                      <i class="fa fa-search"></i>
                    </button>
                  </div>
                </div>
                <div id="cliente_info_msg" class="small text-muted"></div>
              </div>
            </div>
          </div>
          <div class="row">
            <div class="col-md-12"><div class="form-group"><label>Nombre/Razón Social</label><input class="form-control" type="text" name="razon_social" id="razon_social" /></div></div>
          </div>
          <div class="row">
            <div class="col-md-12"><div class="form-group"><label>Dirección</label><input class="form-control" type="text" name="direccion" id="direccion" /></div></div>
          </div>
          <div class="row">
            <div class="col-md-6"><div class="form-group"><label>Teléfono</label><input class="form-control" type="text" name="telefono" id="telefono" /></div></div>
            <div class="col-md-6"><div class="form-group"><label>Email</label><input class="form-control" type="email" name="email" id="email" /></div></div>
          </div>
          <hr>

          <!-- Productos -->
          <h4>Detalle de Productos</h4>
         <div class="row mb-3" id="barra_buscar_producto">
  <div class="col-md-6">
    <div class="input-group">
      <input type="text" id="producto_buscar" class="form-control" placeholder="Buscar producto por nombre o código...">
      <div class="input-group-append">
        <button class="btn btn-default" type="button" onclick="abrirModalProductos()"><i class="fas fa-search"></i></button>
      </div>
    </div>
  </div>
</div>
          <div class="table-responsive">
            <table class="table table-bordered table-hover" id="tabla_detalle">
              <thead>
                <tr><th>Producto</th><th>Unidad</th><th>Cantidad</th><th>Precio</th><th>Incluye IGV</th><th>Valor Neto</th><th>IGV</th><th>Total</th><th>Series</th><th id="th_btn_mas"><button type="button" class="btn btn-success btn-sm" onclick="agregarFilaVacia()">+</button></th></tr>
              </thead>
              <tbody id="detalle_body"></tbody>
              <tfoot>
                <tr><th colspan="5" class="text-right">Totales:</th><th><span id="total_gravadas">0.00</span></th><th><span id="total_igv">0.00</span></th><th><span id="total_general">0.00</span></th><th colspan="2"></th></tr>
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

<!-- Modales -->
<div class="modal fade" id="modalProductos" tabindex="-1" role="dialog">
  <div class="modal-dialog modal-xl" role="document">
    <div class="modal-content">
      <div class="modal-header"><h5 class="modal-title">Seleccionar Producto</h5><button type="button" class="close" data-dismiss="modal">&times;</button></div>
      <div class="modal-body">
        <div class="row">
          <div class="col-md-6"><input type="text" id="buscarProductoModal" class="form-control" placeholder="Nombre o código"></div>
          <div class="col-md-6"><input type="text" id="buscarSerieModal" class="form-control" placeholder="Número de serie"></div>
        </div>
        <div class="table-responsive">
          <table class="table table-bordered table-hover table-sm">
            <thead><tr><th>Código</th><th>Nombre</th><th>Precio</th><th>Stock</th><th>Serie</th><th>Acción</th></tr></thead>
            <tbody id="resultadosProductos"></tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
</div>

<div class="modal fade" id="modalClientes" tabindex="-1" role="dialog">
  <div class="modal-dialog modal-lg" role="document">
    <div class="modal-content">
      <div class="modal-header bg-info text-white"><h5 class="modal-title"><i class="fas fa-users"></i> Seleccionar Cliente</h5><button type="button" class="close text-white" data-dismiss="modal">&times;</button></div>
      <div class="modal-body">
        <div class="row mb-3">
          <div class="col-md-10"><input type="text" id="buscarClienteModal" class="form-control" placeholder="Buscar por nombre, RUC o DNI... (mínimo 2 caracteres)"></div>
          <div class="col-md-2"><button class="btn btn-primary w-100" onclick="buscarClientesModal()"><i class="fas fa-search"></i> Buscar</button></div>
        </div>
        <div class="table-responsive">
          <table class="table table-bordered table-hover table-sm align-middle">
            <thead class="thead-light"><tr><th style="width:25%">Documento</th><th style="width:55%">Nombre / Razón Social</th><th style="width:20%">Acción</th></tr></thead>
            <tbody id="resultadosClientes"><tr><td colspan="3" class="text-center text-muted">Escriba para buscar...</td></tr></tbody>
          </table>
        </div>
      </div>
      <div class="modal-footer"><button type="button" class="btn btn-secondary" data-dismiss="modal">Cerrar</button></div>
    </div>
  </div>
</div>

<div class="modal fade" id="modalSeries" tabindex="-1" role="dialog">
  <div class="modal-dialog" role="document">
    <div class="modal-content">
      <div class="modal-header"><h5 class="modal-title">Elegir números de serie</h5><button type="button" class="close" data-dismiss="modal">&times;</button></div>
      <div class="modal-body"><div id="seriesInputs"></div></div>
      <div class="modal-footer"><button type="button" class="btn btn-primary" onclick="guardarSeries()">Guardar Series</button></div>
    </div>
  </div>
</div>

<div id="loader-overlay"><div class="spinner"></div><div class="loader-text">Generando Factura Electrónica, espere por favor...</div></div>

<!-- Modal OBLIGATORIO de tipo de pago (sin X, no cierra con ESC ni backdrop) -->
<div class="modal fade" id="modalTipoPago" tabindex="-1" role="dialog" aria-labelledby="modalTipoPagoLabel" aria-hidden="true"
     data-backdrop="static" data-keyboard="false">
  <div class="modal-dialog" role="document">
    <div class="modal-content">
      <div class="modal-header bg-warning">
        <h5 class="modal-title" id="modalTipoPagoLabel">
          <i class="fas fa-exclamation-triangle"></i> Registrar Pago — Obligatorio
        </h5>
      </div>
      <div class="modal-body">
        <div class="alert alert-info py-2">
          Debe seleccionar <strong>Contado</strong> o <strong>Crédito</strong> para completar la factura.
        </div>
        <p class="text-muted">¿Cómo desea registrar el pago de esta venta?</p>
        <div class="row">
          <div class="col-md-6"><button id="btnContado" class="btn btn-success btn-block"><i class="fas fa-money-bill"></i> Contado</button></div>
          <div class="col-md-6"><button id="btnCredito" class="btn btn-primary btn-block"><i class="fas fa-calendar-alt"></i> Crédito</button></div>
        </div>
      </div>
    </div>
  </div>
</div>

<script>
// Variables globales
var filaParaAgregar = null, esEdicion = false, filaActual = null, clienteIdActual = null, procesandoPago = false;

// Función para escapar HTML
function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/[&<>]/g, function(m) {
        if (m === '&') return '&amp;';
        if (m === '<') return '&lt;';
        if (m === '>') return '&gt;';
        return m;
    }).replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, function(c) { return c; })
      .replace(/'/g, '&#39;').replace(/"/g, '&quot;');
}

// 🔥 NUEVA FUNCIÓN: Validar que si es Factura, el documento sea RUC (6)
function validarTipoDocumentoFactura() {
    let tipodoc = $('#tipodoc').val();
    if (tipodoc !== '6') {
        alert('⚠️ Para emitir una FACTURA, el cliente debe tener RUC (Tipo Doc 6).');
        $('#tipodoc').val('6');
        $('#nrodoc').val('').focus();
        $('#razon_social').val('');
        $('#cliente_info_msg').html('<span class="text-danger">Debe ingresar un RUC válido.</span>');
    } else {
        // Si es RUC, nos aseguramos que el maxlength sea 11
        $('#nrodoc').attr('maxlength', '11');
    }
}

// ---------- FUNCIÓN UNIFICADA PARA CONSULTAR API EXTERNA (DNI, RUC, CE) ----------
function consultarAPIExterna(tipo, numero) {
    return new Promise((resolve, reject) => {
        let accion = '';
        let data = {};
        if (tipo == '1') { accion = 'CONSULTA_DNI'; data = { accion: accion, dni: numero }; }
        else if (tipo == '6') { accion = 'CONSULTA_RUC'; data = { accion: accion, ruc: numero }; }
        else if (tipo == '4') { accion = 'CONSULTA_CE'; data = { accion: accion, ce: numero }; }
        else { reject('Tipo de documento no soportado'); return; }
        
        $.ajax({ method: "POST", url: '/allmex/ApiFacturacion/consulta_api.php', data: data, dataType: 'json' })
        .done(function(resp) {
            if (resp.success === true && resp.data) resolve(resp.data);
            else reject(resp.message || resp.error || 'Documento no encontrado');
        }).fail(function() { reject('Error de conexión con la API'); });
    });
}

// ---------- BÚSQUEDA UNIFICADA: PRIMERO BD LOCAL, LUEGO API EXTERNA ----------
function buscarClienteUnificado() {
    let nrodoc = $('#nrodoc').val().trim();
    let tipodoc = $('#tipodoc').val();
    
    // 🛑 NUEVA VALIDACIÓN: RUC debe tener 11 dígitos exactos
    if (tipodoc === '6' && nrodoc.length !== 11) {
        $('#cliente_info_msg').html('<span class="text-danger">El RUC debe tener exactamente 11 dígitos.</span>');
        return;
    }
    if (tipodoc === '1' && nrodoc.length !== 8) {
        $('#cliente_info_msg').html('<span class="text-danger">El DNI debe tener exactamente 8 dígitos.</span>');
        return;
    }

    if (nrodoc === '') { $('#cliente_info_msg').html('<span class="text-warning">Ingrese un número de documento.</span>'); return; }
    $('#cliente_info_msg').html('<i class="fas fa-spinner fa-spin"></i> Buscando cliente...');
    
    $.ajax({
        url: '/allmex/ApiFacturacion/controlador/controlador.php',
        method: 'POST',
        data: { accion: 'BUSCAR_CLIENTE_COMPLETO', nrodoc: nrodoc, tipodoc: tipodoc },
        dataType: 'json',
        success: function(resp) {
            if (resp.existe) {
                clienteIdActual = resp.id;
                $('#razon_social').val(resp.razon_social);
                $('#direccion').val(resp.direccion || '');
                $('#telefono').val(resp.telefono || '');
                $('#email').val(resp.email || '');
                $('#cliente_info_msg').html('<span class="text-success"><i class="fas fa-check-circle"></i> Cliente encontrado en BD.</span>');
            } else {
                $('#cliente_info_msg').html('<i class="fas fa-spinner fa-spin"></i> Consultando API externa...');
                consultarAPIExterna(tipodoc, nrodoc).then(data => {
                    if (tipodoc == '1') {
                        let nombreCompleto = (data.nombres || '') + ' ' + (data.apellido_paterno || '') + ' ' + (data.apellido_materno || '');
                        $('#razon_social').val(nombreCompleto.trim());
                        $('#direccion').val(data.direccion || '');
                    } else if (tipodoc == '6') {
                        $('#razon_social').val(data.nombre_o_razon_social || data.razon_social || '');
                        $('#direccion').val(data.direccion || '');
                    } else if (tipodoc == '4') {
                        let nombreCompleto = (data.nombres || '') + ' ' + (data.apellido_paternno || '') + ' ' + (data.apellido_maternno || '');
                        $('#razon_social').val(nombreCompleto.trim());
                        $('#direccion').val('');
                    }
                    $('#telefono, #email').val('');
                    $('#cliente_info_msg').html('<span class="text-info">Datos de API cargados. Complete teléfono/email si desea.</span>');
                    clienteIdActual = null;
                }).catch(error => {
                    $('#razon_social, #direccion, #telefono, #email').val('');
                    $('#cliente_info_msg').html('<span class="text-warning">' + error + ' - Ingrese datos manualmente.</span>');
                    clienteIdActual = null;
                });
            }
        },
        error: function() { $('#cliente_info_msg').html('<span class="text-danger">Error al buscar cliente en BD.</span>'); }
    });
}

function autoBuscarCliente(nrodoc, tipodoc) { buscarClienteUnificado(); }

// ---------- FUNCIONES DE SERIES Y CORRELATIVO ----------
function ConsultarSerie() {
    $.ajax({
        method: "POST",
        url: '/allmex/ApiFacturacion/controlador/controlador.php',
        data: { "accion": "LISTAR_SERIES", "tipocomp": $("#tipocomp").val() }
    }).done(function(text) {
        try {
            let json = JSON.parse(text), series = json.series, options = '';
            if (json.aviso) { alert(json.aviso); }
            for (let i = 0; i < series.length; i++) options += '<option value="' + series[i].id + '">' + series[i].serie + '</option>';
            $("#idserie").html(options);
            ConsultarCorrelativo();
        } catch(e) { console.error(e); alert('Error al cargar series'); }
    }).fail(function() { alert('Error de conexión'); });
}
function ConsultarCorrelativo() {
    $.ajax({
        method: "POST",
        url: '/allmex/ApiFacturacion/controlador/controlador.php',
        data: { "accion": "OBTENER_CORRELATIVO", "idserie": $("#idserie").val() }
    }).done(function(c) { $("#correlativo").val(c); });
}
function GenerarCuotas() {
    let cuotas = $("#cuotas").val(), listado = '';
    for (let i = 1; i <= cuotas; i++) {
        listado += '<tr><td><input class="form-control input-sm" name="txtCuota' + i + '" type="text" value="Cuota ' + i + '" readonly/></td>' +
                   '<td><input class="form-control input-sm" name="txtFecha' + i + '" type="date"/></td>' +
                   '<td><input class="form-control input-sm" name="txtMonto' + i + '" type="number"/></td></tr>';
    }
    $("#div_cuotas").html(listado);
    if (cuotas > 0) $("#div_monto_pendiente").show();
}

function buscarClientesModal() {
    let filtro = $('#buscarClienteModal').val();
    if (filtro.length < 2) { $('#resultadosClientes').html('<tr><td colspan="3" class="text-center text-muted">Ingrese al menos 2 caracteres...</td></tr>'); return; }
    $.ajax({
        url: '/allmex/ApiFacturacion/controlador/controlador.php',
        method: 'POST',
        data: { accion: 'BUSCAR_CLIENTE', filtro: filtro },
        success: function(response) {
            try {
                let clientes = JSON.parse(response), html = '';
                if (clientes.length === 0) {
                    html = '<tr><td colspan="3" class="text-center">No se encontraron clientes</td></tr>';
                } else {
                    clientes.forEach(c => {
                        let razonSocial = escapeHtml(c.razon_social);
                        let direccion = c.direccion ? escapeHtml(c.direccion) : '';
                        let telefono = c.telefono ? escapeHtml(c.telefono) : '';
                        let email = c.email ? escapeHtml(c.email) : '';
                        let detalles = (direccion || telefono || email) ? `<br><small class="text-muted">${direccion} ${telefono ? '📞 ' + telefono : ''} ${email ? '✉️ ' + email : ''}</small>` : '';
                        html += `<tr>
                            <td class="align-middle">${c.tipodoc} ${c.nrodoc}</td>
                            <td class="align-middle"><strong>${razonSocial}</strong>${detalles}</td>
                            <td class="align-middle text-center"><button class="btn btn-primary btn-sm" onclick="seleccionarCliente('${c.tipodoc}', '${c.nrodoc}', '${razonSocial}', '${c.direccion || ''}', '${c.telefono || ''}', '${c.email || ''}', ${c.id})"><i class="fas fa-check"></i> Seleccionar</button></td>
                        </tr>`;
                    });
                }
                $('#resultadosClientes').html(html);
            } catch(e) { console.error(e); $('#resultadosClientes').html('<tr><td colspan="3" class="text-danger">Error al cargar datos</td></tr>'); }
        },
        error: function() { $('#resultadosClientes').html('<tr><td colspan="3" class="text-danger">Error de conexión</td></tr>'); }
    });
}
function seleccionarCliente(tipodoc, nrodoc, razon_social, direccion, telefono, email, id) {
    // Si es una factura y el cliente seleccionado tiene DNI, avisamos
    if ($('#tipocomp').val() === '01' && tipodoc !== '6') {
        alert('⚠️ El cliente seleccionado no tiene RUC. No se puede emitir Factura. Cambie a Boleta o seleccione otro cliente.');
        return;
    }
    
    // NUEVO: Validar que si es RUC, tenga 11 dígitos
    if (tipodoc === '6' && nrodoc.length !== 11) {
        alert('⚠️ El RUC de este cliente en la base de datos está incompleto (no tiene 11 dígitos). Por favor, corríjalo primero en el módulo de Clientes.');
        return;
    }

    $('#tipodoc').val(tipodoc); $('#nrodoc').val(nrodoc); $('#razon_social').val(razon_social);
    $('#direccion').val(direccion); $('#telefono').val(telefono); $('#email').val(email);
    clienteIdActual = id;
    $('#cliente_info_msg').html('<span class="text-success"><i class="fas fa-check-circle"></i> Cliente seleccionado.</span>');
    $('#modalClientes').modal('hide');
}

// ---------- FUNCIONES DE PRODUCTOS ----------
function abrirModalProductos() {
    $('#buscarProductoModal').val($('#producto_buscar').val());
    $('#resultadosProductos').html('');
    $('#modalProductos').modal('show');
    buscarProductosModal();
}
function buscarProductosModal() {
    let filtro = $('#buscarProductoModal').val(), filtroSerie = $('#buscarSerieModal').val();
    $.ajax({
        url: '/allmex/ApiFacturacion/controlador/controlador.php',
        method: 'POST',
        data: { accion: 'BUSCAR_PRODUCTOS_ACTIVOS', filtro: filtro, filtro_serie: filtroSerie },
        success: function(response) {
            try {
                let productos = JSON.parse(response), html = '';
                for (let p of productos) {
                    let requiereSerie = parseInt(p.requiere_serie);
                    // Forzamos a que stock sea el tamaño del arreglo de series
                    let stock = (p.series && Array.isArray(p.series)) ? p.series.length : 0;
                    let selectSeries = '';
                    
                    if (requiereSerie && stock > 0) {
                        selectSeries = '<select class="form-control form-control-sm serie-select" data-producto="' + p.codigo + '">';
                        for (let s of p.series) {
                            selectSeries += '<option value="' + s.id + '">' + escapeHtml(s.numero_serie) + '</option>';
                        }
                        selectSeries += '</select>';
                    } else if (requiereSerie && stock === 0) {
                        selectSeries = '<span class="text-danger">Sin stock</span>';
                    } else {
                        selectSeries = '<span class="text-muted">No aplica</span>';
                    }
                    
                    let nombreEscapado = escapeHtml(p.nombre);
                    html += '<tr>' +
                        '<td>' + p.codigo + '</td>' +
                        '<td>' + nombreEscapado + '</td>' +
                        '<td>' + p.precio + ' <small class="text-muted">/ ' + etiquetaUnidad(p.unidad) + (parseInt(p.cantidad_presentacion) > 1 ? ' x' + parseInt(p.cantidad_presentacion) : '') + '</small></td>' +
                        '<td>' + (requiereSerie ? stock : (parseFloat(p.stock_actual) || 0)) + '</td>' + // series disponibles, o stock en unidades
                        '<td>' + selectSeries + '</td>' +
                        '<td><button class="btn btn-primary btn-sm btn-agregar-producto" data-codigo="' + p.codigo + '" data-nombre="' + nombreEscapado + '" data-precio="' + p.precio + '" data-requiere-serie="' + requiereSerie + '" data-afectacion="' + p.codigoafectacion + '" data-unidad="' + (p.unidad || 'NIU') + '" data-factor="' + (parseInt(p.cantidad_presentacion) || 1) + '">Agregar</button></td>' +
                    '</tr>';
                }
                $('#resultadosProductos').html(html);
            } catch(e) { 
                console.error(e); 
                alert("Error parseando productos");
            }
        },
        error: function() { alert('Error al buscar productos'); }
    });
}

function agregarProductoConSerie(codigo, nombre, precio, codigoafectacion, serieId, numeroSerieTexto, unidad, factor) {
    let $detalleBody = $('#detalle_body');
    if (!$detalleBody.length) { alert('Error interno'); return; }
    let yaExiste = false, requiereSerie = (serieId !== null && serieId !== undefined);
    $('#detalle_body tr.fila-producto').each(function() {
        let codigoExistente = $(this).data('id');
        if (codigoExistente == codigo) {
            if (requiereSerie) {
                let seriesVal = $(this).find('.series_input').val();
                if (seriesVal) { let seriesArr = JSON.parse(seriesVal); if (seriesArr.includes(serieId.toString())) { yaExiste = true; return false; } }
            } else { yaExiste = true; return false; }
        }
    });
    if (yaExiste) { alert('Este producto ya fue agregado ' + (requiereSerie ? 'con esta serie.' : 'sin serie.')); $('#modalProductos').modal('hide'); return; }
    
    let nuevaFila = crearFilaProducto(codigo, nombre, precio, codigoafectacion, unidad, factor, requiereSerie);
    $detalleBody.append(nuevaFila);
    let filaAgregada = $detalleBody.find('tr.fila-producto').last();
    
    if (requiereSerie && serieId) {
        filaAgregada.find('.series_input').val(JSON.stringify([serieId]));
        filaAgregada.find('.btn-info, .btn-success').text('Series (OK)').removeClass('btn-info').addClass('btn-success');
        let filaSeries = $('tr.fila-series[data-producto="' + codigo + '"]');
        let textoSerie = numeroSerieTexto || 'Serie ' + serieId;
        if (filaSeries.length) {
            filaSeries.find('.series-container').html('<strong>Serie: </strong>' + textoSerie);
            filaSeries.show();
        } else {
            $detalleBody.append('<tr class="fila-series" style="display: table-row;" data-producto="' + codigo + '"><td colspan="10"><div class="series-container"><strong>Serie: </strong>' + textoSerie + '</div></td></tr>');
        }
    }
    calcularLinea(filaAgregada.find('.cantidad'));
    $('#modalProductos').modal('hide');
    calcularTotales();
}
var ETIQUETAS_UNIDAD = { NIU: 'Unidad', BX: 'Caja', DZN: 'Docena', KG: 'Kilogramo', ZZ: 'Servicio' };
function etiquetaUnidad(codigo) { return ETIQUETAS_UNIDAD[codigo] || codigo || 'Unidad'; }

// Unidades en que se puede vender un producto y su equivalencia en unidades de 1
function opcionesUnidad(unidad, factor, requiereSerie) {
    unidad = unidad || 'NIU'; factor = parseInt(factor) || 1;
    let propia = { codigo: unidad, factor: factor };
    if (requiereSerie) return [propia];               // con serie: solo su unidad
    if (unidad === 'BX')  return [propia, { codigo: 'NIU', factor: 1 }, { codigo: 'DZN', factor: 12 }];
    if (unidad === 'DZN') return [propia, { codigo: 'NIU', factor: 1 }];
    if (unidad === 'NIU') return [propia, { codigo: 'DZN', factor: 12 }];
    return [propia];                                  // KG, ZZ...
}

function crearFilaProducto(codigo, nombre, precio, codigoafectacion, unidad, factor, requiereSerie) {
    unidad = unidad || 'NIU'; factor = parseInt(factor) || 1;
    let opciones = '';
    for (let o of opcionesUnidad(unidad, factor, requiereSerie)) {
        opciones += '<option value="' + o.codigo + '" data-factor="' + o.factor + '"' + (o.codigo === unidad ? ' selected' : '') + '>' +
                    etiquetaUnidad(o.codigo) + (o.factor > 1 ? ' (x' + o.factor + ')' : '') + '</option>';
    }
    return '<tr class="fila-producto" data-id="' + codigo + '" data-afectacion="' + codigoafectacion + '" data-factor-base="' + factor + '" data-precio-base="' + precio + '" data-requiere-serie="' + (requiereSerie ? 1 : 0) + '">' +
        '<td><input type="hidden" name="producto_id[]" value="' + codigo + '"><input type="text" class="form-control producto_input" value="' + escapeHtml(nombre) + '" readonly></td>' +
        '<td><select name="unidad[]" class="form-control unidad_sel" onchange="cambiarUnidad(this)">' + opciones + '</select></td>' +
        '<td><input type="number" name="cantidad[]" class="form-control cantidad" value="1" step="1" min="1" onchange="actualizarCantidad(this)"><small class="text-muted equiv"></small></td>' +
        '<td><input type="number" name="precio[]" class="form-control precio" value="' + precio + '" step="0.01" min="0" onchange="calcularLinea(this)"></td>' +
        '<td class="text-center"><input type="checkbox" name="incluye_igv[]" class="incluye_igv" checked onchange="calcularLinea(this)"></td>' +
        '<td><input type="text" class="form-control valor_neto" readonly></td>' +
        '<td><input type="text" class="form-control igv_linea" readonly></td>' +
        '<td><input type="text" class="form-control total_linea" readonly></td>' +
        '<td>' + (requiereSerie ? '<button type="button" class="btn btn-info btn-sm" onclick="ingresarSeries(this)">Series</button>' : '<span class="text-muted small">No aplica</span>') + '<input type="hidden" name="series[]" class="series_input" value=""></td>' +
        '<td><button type="button" class="btn btn-danger btn-sm" onclick="eliminarFila(this)">-</button></td>' +
    '</tr>';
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
function actualizarCantidad(elem) {
    let fila = $(elem).closest('tr'), cant = parseInt(fila.find('.cantidad').val()) || 1;
    let series = fila.find('.series_input').val(), arr = series ? JSON.parse(series) : [];
    if (arr.length && arr.length !== cant) {
        fila.find('.series_input').val('');
        fila.find('.btn-info, .btn-success').text('Series').removeClass('btn-success').addClass('btn-info');
        let prodId = fila.find('input[name="producto_id[]"]').val();
        $('tr.fila-series[data-producto="' + prodId + '"]').hide().find('.series-container').empty();
    }
    calcularLinea(elem);
}
function agregarFilaVacia() {
    let vacia = '<tr class="fila-producto" data-id="" data-afectacion="10">' +
        '<td><input type="hidden" name="producto_id[]" value=""><input type="text" class="form-control producto_input" placeholder="Seleccione producto" readonly></td>' +
        '<td><input type="hidden" name="unidad[]" value=""></td>' +
        '<td><input type="number" name="cantidad[]" class="form-control cantidad" value="1" step="0.01" onchange="calcularLinea(this)"></td>' +
        '<td><input type="number" name="precio[]" class="form-control precio" value="0" step="0.01" onchange="calcularLinea(this)"></td>' +
        '<td class="text-center"><input type="checkbox" name="incluye_igv[]" class="incluye_igv" onchange="calcularLinea(this)"></td>' +
        '<td><input type="text" class="form-control valor_neto" readonly></td>' +
        '<td><input type="text" class="form-control igv_linea" readonly></td>' +
        '<td><input type="text" class="form-control total_linea" readonly></td>' +
        '<td><button type="button" class="btn btn-danger btn-sm" onclick="eliminarFila(this)">-</button></td>' +
    '</tr>';
    $('#detalle_body').append(vacia);
}
function eliminarFila(btn) { $(btn).closest('tr').remove(); calcularTotales(); }
function calcularLinea(elem) {
    let fila = $(elem).closest('tr');
    let cant = parseFloat(fila.find('.cantidad').val()) || 0, prec = parseFloat(fila.find('.precio').val()) || 0;
    let incluye = fila.find('.incluye_igv').is(':checked'), af = fila.data('afectacion') || '10';
    let netoUnit, igvUnit;
    if (incluye && af == '10') { netoUnit = prec / 1.18; igvUnit = netoUnit * 0.18; }
    else { netoUnit = prec; igvUnit = (af == '10') ? netoUnit * 0.18 : 0; }
    let neto = cant * netoUnit, igv = cant * igvUnit, total = cant * (netoUnit + igvUnit);
    fila.find('.valor_neto').val(neto.toFixed(2));
    fila.find('.igv_linea').val(igv.toFixed(2));
    fila.find('.total_linea').val(total.toFixed(2));
    // Equivalencia en unidades de 1
    let factorLinea = parseFloat(fila.find('.unidad_sel option:selected').data('factor')) || 1;
    let eq = Math.round(cant * factorLinea * 100) / 100;
    fila.find('.equiv').text(factorLinea !== 1 ? '= ' + eq + ' unid.' : '');
    calcularTotales();
}
function calcularTotales() {
    let g=0,i=0,t=0;
    $('#detalle_body tr.fila-producto').each(function() {
        g += parseFloat($(this).find('.valor_neto').val()) || 0;
        i += parseFloat($(this).find('.igv_linea').val()) || 0;
        t += parseFloat($(this).find('.total_linea').val()) || 0;
    });
    $('#total_gravadas').text(g.toFixed(2));
    $('#total_igv').text(i.toFixed(2));
    $('#total_general').text(t.toFixed(2));
}
function CancelarVenta() {
    if (confirm('¿Está seguro de cancelar la venta?')) {
        $.ajax({ method:"POST", url:'/allmex/ApiFacturacion/controlador/controlador.php', data:{accion:"CANCELAR_CARRITO"} }).done(function() { $('#detalle_body').empty(); calcularTotales(); });
    }
}
function ingresarSeries(btn) {
    filaActual = $(btn).closest('tr');
    let prodId = filaActual.find('input[name="producto_id[]"]').val(), cant = parseInt(filaActual.find('.cantidad').val()) || 1;
    let actuales = filaActual.find('.series_input').val(), selec = actuales ? JSON.parse(actuales) : [];
    obtenerSeriesDisponibles(prodId, function(series) {
        if (series.length < cant) { alert('No hay suficientes series. Disponibles: '+series.length); return; }
        let html = '<p>Seleccione exactamente '+cant+' series:</p>';
        series.forEach(s => {
            let chk = selec.includes(s.id) ? 'checked' : '';
            html += `<div class="form-check"><input class="form-check-input serie-check" type="checkbox" value="${s.id}" data-serie="${s.numero_serie}" ${chk}><label class="form-check-label">${s.numero_serie}</label></div>`;
        });
        $('#seriesInputs').html(html);
        $('#modalSeries').data('cantidad', cant);
        $('#modalSeries').modal('show');
    });
}
function guardarSeries() {
    let selec = []; $('.serie-check:checked').each(function() { selec.push({ id: $(this).val(), serie: $(this).data('serie') }); });
    let req = $('#modalSeries').data('cantidad');
    if (selec.length !== req) { alert('Debe seleccionar exactamente '+req+' series.'); return; }
    if (filaActual) {
        let ids = selec.map(s=>s.id);
        filaActual.find('.series_input').val(JSON.stringify(ids));
        let prodId = filaActual.find('input[name="producto_id[]"]').val();
        let filaSeries = $('tr.fila-series[data-producto="'+prodId+'"]');
        filaSeries.find('.series-container').html('<strong>Series: </strong>'+selec.map(s=>s.serie).join(', '));
        filaSeries.show();
        filaActual.find('.btn-info, .btn-success').text('Series (OK)').removeClass('btn-info').addClass('btn-success');
    }
    $('#modalSeries').modal('hide');
}
function obtenerSeriesDisponibles(prodId, callback) {
    $.ajax({ url:'/allmex/ApiFacturacion/controlador/controlador.php', method:'POST', data:{accion:'OBTENER_SERIES_DISPONIBLES', producto_id:prodId}, success:function(r){ try{ callback(JSON.parse(r)); }catch(e){ alert('Error al obtener series'); } }, error:function(){ alert('Error de conexión'); } });
}

// ---------- FUNCIÓN ÚNICA: guarda venta + pago (o solo venta si es crédito) ----------
function guardarVentaConFormaPago(esContado) {
    if (procesandoPago) return;
    procesandoPago = true;

    let $btn = esContado ? $('#btnContado') : $('#btnCredito');
    let original = $btn.html();
    $btn.prop('disabled', true).html('<i class="fa fa-spinner fa-spin"></i> Guardando...');
    $('#loader-overlay').fadeIn(200);

    // ============================================================
    // 🔑 CLAVE: re-habilitar temporalmente los inputs disabled
    //    para que serialize() los incluya (si no, no viajan al backend)
    // ============================================================
    const $disabled = $('#frmVenta').find(':disabled').not('#proforma_id');
    const disabledState = [];
    $disabled.each(function () {
        disabledState.push(this);
        $(this).prop('disabled', false);
    });

    let data = $('#frmVenta').serialize();

    // 🔒 Restaurar el estado disabled inmediatamente después
    disabledState.forEach(function (el) { $(el).prop('disabled', true); });
    // ============================================================

    data += '&registrar_pago_contado=' + (esContado ? '1' : '0');
    data += '&forma_pago=' + (esContado ? 'Contado' : 'Credito');
    if (clienteIdActual) data += '&cliente_id=' + clienteIdActual;

    // ====== LOG 1: ver qué se está enviando ======
    console.group('📤 AJAX GUARDAR_VENTA — ENVIANDO');
    console.log('URL:', $('#frmVenta').attr('action'));
    console.log('DATA:', data);
    console.groupEnd();
    // =============================================

    $.ajax({
        url: $('#frmVenta').attr('action'),
        type: 'POST',
        data: data,
        dataType: 'json',
        success: function(resp, textStatus, xhr) {
            console.group('✅ AJAX GUARDAR_VENTA — RESPUESTA OK');
            console.log('HTTP Status:', xhr.status);
            console.log('Respuesta parseada:', resp);
            console.log('Respuesta cruda:', xhr.responseText);
            console.groupEnd();

            $('#loader-overlay').fadeOut(200);
            $btn.prop('disabled', false).html(original);
            procesandoPago = false;

            if (!resp || !resp.success) {
                alert('❌ Error al guardar la venta: ' + (resp && resp.error ? resp.error : 'desconocido'));
                return;
            }

            $('#modalTipoPago').modal('hide');

            if (esContado) {
                alert('✅ Venta y pago registrados — Total: S/ ' + resp.total);
                window.open('/allmex/ApiFacturacion/pdfFacturaElectronica.php?id=' + resp.id_venta, '_blank');
                if (resp.id_pago) {
                    window.open('/allmex/ApiFacturacion/pdfPagoContado.php?id=' + resp.id_pago, '_blank');
                }
                if (typeof AbrirRegistroBoleta === 'function') AbrirRegistroBoleta();
                else location.reload();
            } else {
                window.location.href = '/allmex/formularios/creditoenventa.php?id_venta=' + resp.id_venta;
            }
        },
        error: function(xhr, status, errorThrown) {
            console.group('❌ AJAX GUARDAR_VENTA — ERROR');
            console.log('HTTP Status:', xhr.status);
            console.log('status jQuery:', status);
            console.log('errorThrown:', errorThrown);
            console.log('--- RESPONSE TEXT ---');
            console.log(xhr.responseText);
            console.log('--- FIN RESPONSE ---');
            console.groupEnd();

            $('#loader-overlay').fadeOut(200);
            $btn.prop('disabled', false).html(original);
            procesandoPago = false;

            let msg = '❌ Error (' + xhr.status + ')\n\n';
            msg += 'status: ' + status + '\n';
            if (errorThrown) msg += 'error: ' + errorThrown + '\n\n';
            if (xhr.responseText) {
                msg += 'Respuesta del servidor:\n' + xhr.responseText.substring(0, 800);
            }
            alert(msg);
        }
    });
}



// ---------- EVENTOS INICIALES Y ENVÍO ----------
$(document).ready(function() {
    ConsultarSerie();
    $('#buscarProductoModal').on('keyup', function() { buscarProductosModal(); });
    $('#buscarSerieModal').on('keyup', function() { buscarProductosModal(); });
    $('#forma_pago').on('change', function() {
        if ($(this).val() === 'Credito') $('#div_credito').show();
        else { $('#div_credito').hide(); $('#div_monto_pendiente').hide(); $('#div_cuotas').empty(); }
    });
    $('#nrodoc').on('blur', function() {
        let nrodoc = $(this).val().trim(), tipodoc = $('#tipodoc').val();
        if (nrodoc !== '') autoBuscarCliente(nrodoc, tipodoc);
    });
    $(document).off('click', '.btn-agregar-producto').on('click', '.btn-agregar-producto', function(e) {
        e.preventDefault();
        let $boton = $(this);
        if ($boton.prop('disabled')) return;
        $boton.prop('disabled', true).text('Agregando...');
        let $fila = $boton.closest('tr');
        let codigo = $boton.data('codigo'), nombre = $boton.data('nombre'), precio = $boton.data('precio');
        let requiereSerie = $boton.data('requiere-serie'), afectacion = $boton.data('afectacion');
        let unidad = $boton.data('unidad') || 'NIU', factor = parseInt($boton.data('factor')) || 1;
        let serieId = null, numeroSerieTexto = null;
        if (requiereSerie) {
            let select = $fila.find('.serie-select');
            if (select.length && select.val()) {
                serieId = select.val();
                numeroSerieTexto = select.find('option:selected').text();
            } else {
                alert('No hay series disponibles o no se seleccionó una.');
                $boton.prop('disabled', false).text('Agregar');
                return;
            }
        }
        agregarProductoConSerie(codigo, nombre, precio, afectacion, serieId, numeroSerieTexto, unidad, factor);
        setTimeout(function() { $boton.prop('disabled', false).text('Agregar'); }, 500);
    });

    // Botones del modal obligatorio
    $('#btnContado').on('click', function(){ guardarVentaConFormaPago(true); });
    $('#btnCredito').on('click', function(){ guardarVentaConFormaPago(false); });
});

// ============================================================
// 🔥 PRECARGA DESDE PROFORMA (si viene proforma_id en la URL)
// ============================================================
$(document).ready(function() {
    const proformaId = parseInt($('#proforma_id').val()) || 0;
    if (proformaId > 0) {
        precargarDesdeProforma(proformaId);
    }
});

function precargarDesdeProforma(proformaId) {
    $.ajax({
        url: '/allmex/ApiFacturacion/controlador/controlador.php',
        method: 'POST',
        data: { accion: 'OBTENER_PROFORMA_PARA_CONVERTIR', id: proformaId },
        dataType: 'json',
        success: function(resp) {
            if (!resp.success) {
                alert('❌ No se pudo cargar la proforma: ' + (resp.error || 'desconocido'));
                return;
            }
            const p = resp.proforma, c = resp.cliente;

            // 1. Datos del cliente
            $('#tipodoc').val(c.tipodoc || '6');
            $('#nrodoc').val(c.nrodoc || '');
            $('#razon_social').val(c.razon_social || '');
            $('#direccion').val(c.direccion || '');
            $('#telefono').val(c.telefono || '');
            $('#email').val(c.email || '');
            clienteIdActual = c.id || null;

            // 2. Cabecera (fecha y moneda de la proforma; forma_pago la decide el modal)
            $('#moneda').val(p.moneda || 'PEN');

            // 3. Detalle de productos
            $('#detalle_body').empty();
            (resp.detalle || []).forEach(function(item) {
                const requiereSerie = parseInt(item.requiere_serie) ? 1 : 0;
                const unidad = item.unidad || item.unidad_producto || 'NIU';
                const factor = parseInt(item.factor_producto) || 1;
                const precioBase = parseFloat(item.precio_base) || parseFloat(item.precio_unitario) || 0;

                const fila = crearFilaProducto(
                    item.codigo,
                    item.nombre,
                    precioBase,
                    item.afectacion,
                    unidad,
                    factor,
                    requiereSerie
                );
                $('#detalle_body').append(fila);

                // 4. Series: rellenar el input hidden con los IDs que trae la proforma
                if (requiereSerie && item.series && item.series.length) {
                    const ids = item.series.map(s => s.id);
                    const $fila = $('#detalle_body tr.fila-producto').last();
                    $fila.find('.series_input').val(JSON.stringify(ids));
                    $fila.find('.btn-info').text('Series (OK)').removeClass('btn-info').addClass('btn-success');

                    const numeros = item.series.map(s => s.numero_serie).join(', ');
                    const $filaSeries = $('tr.fila-series[data-producto="' + item.codigo + '"]');
                    if ($filaSeries.length) {
                        $filaSeries.find('.series-container').html('<strong>Series: </strong>' + numeros).show();
                    } else {
                        $('#detalle_body').append(
                            '<tr class="fila-series" style="display: table-row;" data-producto="' + item.codigo + '">' +
                            '<td colspan="10"><div class="series-container"><strong>Series: </strong>' + numeros + '</div></td></tr>'
                        );
                    }
                }

                // 5. Cantidad y precio reales de la proforma
                const $filaFinal = $('#detalle_body tr.fila-producto').last();
                $filaFinal.find('.cantidad').val(item.cantidad);
                $filaFinal.find('.precio').val(parseFloat(item.precio_unitario) || precioBase);
                calcularLinea($filaFinal.find('.cantidad'));
            });

            calcularTotales();
            $('#cliente_info_msg').html('<span class="text-success">✅ Proforma ' + p.serie_numero + ' cargada. Serie y correlativo se asignan al guardar.</span>');

            // 🔒 Bloquear todo el detalle porque viene de proforma
            bloquearDetallePorProforma();

        },
        error: function(xhr) {
            alert('❌ Error de conexión al cargar la proforma: ' + xhr.status);
        }
    });
}

// ============================================================
// 🔒 BLOQUEA EL DETALLE cuando la venta viene de una proforma
//    (oculta buscador/+, y deshabilita inputs y botón "-")
// ============================================================
function bloquearDetallePorProforma() {
    // 1) Ocultar barra de búsqueda y botón "+"
    $('#barra_buscar_producto').hide();
    $('#th_btn_mas').hide();          // header del botón +
    $('.btn-agregar-producto').prop('disabled', true);

    // 2) Bloquear los inputs de cada fila y el botón "-"
    $('#detalle_body tr.fila-producto').each(function () {
        const $fila = $(this);

        // Inputs editables
        $fila.find('.cantidad, .precio, .incluye_igv, .unidad_sel').prop('disabled', true);

        // Series: no se pueden cambiar tampoco
        $fila.find('button').filter(function () {
            return $(this).text().indexOf('Series') !== -1;
        }).prop('disabled', true);

        // Botón de eliminar fila
        $fila.find('button.btn-danger').prop('disabled', true)
              .attr('title', 'No se puede quitar: viene de una proforma');
    });

    // 3) Feedback visual: inputs grises/readonly
    $('#detalle_body').find('input, select, button').css({
        'background-color': '#e9ecef',
        'cursor': 'not-allowed'
    });

    // 4) Aviso visual arriba de la tabla
    if (!$('#aviso_proforma').length) {
        $('#detalle_body').closest('.table-responsive').before(
            '<div id="aviso_proforma" class="alert alert-warning py-2 mb-2">' +
            '<i class="fas fa-lock"></i> <strong>Detalle bloqueado:</strong> ' +
            'esta Factura proviene de una proforma. No se puede modificar cantidades, precios, IGV ni eliminar productos.' +
            '</div>'
        );
    }
}




// ---------- SUBMIT: solo abre el modal, NO guarda ----------
$('#frmVenta').on('submit', function(e){
    e.preventDefault();

    // 🛑 VALIDACIÓN EXTRA: Evitar enviar factura con DNI u otro documento
    if ($('#tipodoc').val() !== '6') {
        alert('❌ ERROR: No puede emitir una Factura a un cliente con DNI u otro documento. Use RUC o cambie a Boleta.');
        return;
    }

    // 🛑 NUEVA VALIDACIÓN: RUC de 11 dígitos exactos
    let ruc = $('#nrodoc').val().trim();
    if (ruc.length !== 11) {
        alert('❌ ERROR: El RUC ingresado debe tener exactamente 11 dígitos numéricos.');
        return;
    }

    if ($('#detalle_body tr.fila-producto').length === 0) {
        alert('Agregue al menos un producto');
        return;
    }
    if (!$('#razon_social').val().trim()) {
        alert('Ingrese el nombre/razón social del cliente');
        return;
    }

    // 🔒 Si viene de proforma, el detalle NO debe haber sido alterado
    const proformaId = parseInt($('#proforma_id').val()) || 0;
    if (proformaId > 0) {
        // Verificación de integridad: si algún input fue re-habilitado, bloqueamos
        let alterado = false;
        $('#detalle_body tr.fila-producto').each(function () {
            if (!$(this).find('.cantidad').prop('disabled') ||
                !$(this).find('.precio').prop('disabled')) {
                alterado = true;
            }
        });
        if (alterado) {
            alert('❌ El detalle proviene de una proforma y no puede modificarse.');
            return;
        }
    }

    if ($('#forma_pago').val() === 'Credito') {
        if (!$('#cuotas').val() || parseInt($('#cuotas').val()) < 1) {
            alert('Indique el número de cuotas para el crédito');
            return;
        }
    }

    $('#modalTipoPago').modal('show');
});
</script>