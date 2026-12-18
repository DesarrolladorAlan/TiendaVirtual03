<?php
if (session_status() === PHP_SESSION_NONE) { session_start(); }
require_once __DIR__ . '/../ApiFacturacion/ado/clsLocal.php';
$objLocalVenta = new clsLocal();
$idLocalVenta = $objLocalVenta->localDeUsuario($_SESSION['usuario_id'] ?? 0);
$localVenta = $idLocalVenta ? $objLocalVenta->obtener($idLocalVenta) : null;
// proforma.php - Documento pre-venta (proforma) sin envío a SUNAT
require_once("../ApiFacturacion/ado/clsEmisor.php");
require_once("../ApiFacturacion/ado/clsCompartido.php");
require_once("../ApiFacturacion/ado/clsCliente.php");

$objEmisor = new clsEmisor();
$listado = $objEmisor->consultarListaEmisores();

$objCompartido = new clsCompartido();
$monedas = $objCompartido->listarMonedas();

$documentos = $objCompartido->listarTipoDocumento();
$objCliente = new clsCliente();
?>

<style>
/* Loader overlay */
#loader-overlay {
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: rgba(0,0,0,0.5);
    z-index: 9999;
    display: none;
    justify-content: center;
    align-items: center;
    flex-direction: column;
    color: white;
}
.spinner {
    border: 6px solid #f3f3f3;
    border-top: 6px solid #3498db;
    border-radius: 50%;
    width: 50px;
    height: 50px;
    animation: spin 1s linear infinite;
    margin-bottom: 15px;
}
@keyframes spin {
    0% { transform: rotate(0deg); }
    100% { transform: rotate(360deg); }
}
.loader-text {
    font-size: 18px;
    background: rgba(0,0,0,0.7);
    padding: 8px 16px;
    border-radius: 8px;
}

/* Estilos base de la tabla */
#tabla_detalle {
    width: 100%;
    table-layout: auto;
}
#tabla_detalle th:first-child,
#tabla_detalle td:first-child {
    min-width: 250px;
    width: auto;
}
#tabla_detalle .producto_input {
    width: 100%;
    white-space: normal;
    word-wrap: break-word;
    font-size: 0.9rem;
}
#tabla_detalle td {
    vertical-align: middle;
}
.modal-body .table-scroll {
    max-height: 400px;
    overflow-y: auto;
}
#modalProductos .table-responsive {
    max-height: 400px;
    overflow-y: auto;
}
#buscarSerieModal { display: none !important; }

/* ============================================================
   RESPONSIVIDAD PARA CELULARES (Diseño de Tarjetas)
   ============================================================ */
@media (max-width: 768px) {
    /* 1. Hacemos que el contenedor principal no tenga padding para ganar espacio */
    .content-wrapper .content { padding: 10px 5px; }
    .card-body { padding: 10px; }

    /* 2. Ajustamos los botones de acción principales para que sean grandes */
    .card-body .btn { padding: 0.5rem 1rem; font-size: 0.9rem; }
    
    /* 3. Transformamos la tabla de productos en Tarjetas */
    #tabla_detalle thead { display: none; /* Ocultamos los títulos de la tabla */ }
    #tabla_detalle tbody, #tabla_detalle tr, #tabla_detalle td { 
        display: block; 
        width: 100%; 
    }
    
    #tabla_detalle tr.fila-producto {
        border: 1px solid #dee2e6;
        border-radius: 8px;
        margin-bottom: 15px;
        padding: 10px;
        background: #fff;
        box-shadow: 0 2px 4px rgba(0,0,0,0.05);
    }
    
    #tabla_detalle td {
        border: none;
        padding: 5px 0 !important;
        display: flex;
        align-items: center;
        justify-content: space-between;
        text-align: right;
    }

    /* Ocultamos campos que no aportan mucho visualmente en celular */
    #tabla_detalle td:nth-child(5), /* Incluye IGV (checkbox) */
    #tabla_detalle td:nth-child(6), /* Valor Neto */
    #tabla_detalle td:nth-child(7)  /* IGV */ {
        display: none; 
    }

    #tabla_detalle td .producto_input {
        text-align: right;
        border: none;
        font-weight: bold;
        background: transparent;
        padding: 0;
        height: auto;
        font-size: 1rem;
    }
    
    /* Añadimos las etiquetas (Labels) a la izquierda de cada dato */
    #tabla_detalle td:nth-child(1)::before { content: "Producto:"; font-weight: bold; width: 40%; text-align: left; color: #666; }
    #tabla_detalle td:nth-child(2)::before { content: "Unidad:"; font-weight: bold; width: 40%; text-align: left; color: #666; }
    #tabla_detalle td:nth-child(3)::before { content: "Cant:"; font-weight: bold; width: 40%; text-align: left; color: #666; }
    #tabla_detalle td:nth-child(4)::before { content: "Precio:"; font-weight: bold; width: 40%; text-align: left; color: #666; }
    #tabla_detalle td:nth-child(8)::before { content: "Total:"; font-weight: bold; width: 40%; text-align: left; color: #666; }
    #tabla_detalle td:nth-child(9)::before { content: "Series:"; font-weight: bold; width: 40%; text-align: left; color: #666; }
    
    #tabla_detalle td input, #tabla_detalle td select {
        width: 60% !important;
        text-align: right;
        height: 35px;
    }

    /* Botón de eliminar producto */
    #tabla_detalle td:last-child {
        justify-content: center;
        margin-top: 10px;
        padding-top: 10px !important;
        border-top: 1px solid #eee;
    }
    #tabla_detalle td:last-child::before { display: none; }
    #tabla_detalle td:last-child .btn { width: 100%; }

    /* Footer de totales */
    #tabla_detalle tfoot tr { display: flex; flex-wrap: wrap; }
    #tabla_detalle tfoot th { display: block; width: 100%; text-align: right; border: none; padding: 5px 0; }
    #tabla_detalle tfoot th:first-child { display: none; } /* Ocultamos "Totales:" */
    
    /* Formas de pago: tabla a tarjetas */
    #div_formas_pago .table-responsive { border: none; }
    #formas_pago_body tr.fila-pago {
        display: block;
        border: 1px solid #ddd;
        border-radius: 8px;
        margin-bottom: 10px;
        padding: 10px;
    }
    #formas_pago_body td { display: block; border: none; padding: 5px 0; text-align: right; }
    #formas_pago_body td::before { font-weight: bold; color: #666; float: left; margin-top: 5px; }
    #formas_pago_body td:nth-child(1)::before { content: "Forma Pago:"; }
    #formas_pago_body td:nth-child(2)::before { content: "Monto:"; }
    #formas_pago_body td:nth-child(3)::before { content: "N. Operación:"; }
    #formas_pago_body td:nth-child(4)::before { content: "Comprobante:"; }
    #formas_pago_body td:nth-child(5) { text-align: center; padding-top: 10px; border-top: 1px solid #eee; margin-top: 5px; }
    
    /* Ajuste del Modal en celular */
    .modal-dialog { margin: 0; width: 100%; max-width: 100%; height: 100%; }
    .modal-content { height: 100%; border-radius: 0; }
}
</style>

<section class="content">
  <div class="container-fluid">
    <div class="card card-info">
      <div class="card-header">
        <h3 class="card-title"><i class="fas fa-file-invoice"></i> PROFORMA</h3>
        <div class="card-tools">
          <?php if ($localVenta): ?>
            <span class="badge badge-light p-2"><i class="fas fa-store"></i> Local: <?= htmlspecialchars($localVenta['nombre']) ?></span>
          <?php else: ?>
            <span class="badge badge-danger p-2"><i class="fas fa-exclamation-triangle"></i> Sin local asignado</span>
          <?php endif; ?>
        </div>
      </div>
      <div class="card-body">
        <form id="frmProforma" name="frmProforma" method="post" action="/allmex/ApiFacturacion/controlador/controlador.php">
          <input type="hidden" name="accion" value="GUARDAR_PROFORMA">
          <input type="hidden" name="usuario_id" value="<?= $_SESSION['usuario_id'] ?? $_SESSION['id'] ?? 1 ?>">
          <input type="hidden" name="es_proforma" value="1">
          <input type="hidden" name="tipocomp" value="10">

          <!-- Cabecera -->
          <div class="row">
            <div class="col-md-4 col-12">
              <div class="form-group">
                <label>Fecha Emisión</label>
                <input class="form-control" type="date" name="fecha_emision" id="fecha_emision" value="<?= date('Y-m-d') ?>" />
              </div>
            </div>
            <div class="col-md-4 col-12">
              <div class="form-group">
                <label>Moneda</label>
                <select class="form-control" name="moneda">
                  <?php while ($fila = $monedas->fetch(PDO::FETCH_NAMED)): ?>
                    <option value="<?= $fila['codigo'] ?>"><?= $fila['descripcion'] ?></option>
                  <?php endwhile; ?>
                </select>
              </div>
            </div>
            <div class="col-md-4 col-12">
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
            <div class="col-md-4 col-12">
              <div class="form-group">
                <label>Tipo Comprobante Destino</label>
                <input type="text" class="form-control" value="PROFORMA" readonly disabled>
                <input type="hidden" name="tipo_destino" value="10">
              </div>
            </div>
            <div class="col-md-4 col-12">
              <div class="form-group">
                <label>Serie</label>
                <select class="form-control" name="idserie" id="idserie" onchange="ConsultarCorrelativo()"></select>
              </div>
            </div>
            <div class="col-md-4 col-12">
              <div class="form-group">
                <label>Correlativo</label>
                <input class="form-control" type="number" name="correlativo" id="correlativo" readonly />
              </div>
            </div>
          </div>
          
          <div style="display: none;">
            <select class="form-control" name="idemisor">
              <?php while ($fila = $listado->fetch(PDO::FETCH_NAMED)): ?>
                <option value="<?= $fila['id'] ?>"><?= $fila['razon_social'] ?></option>
              <?php endwhile; ?>
            </select>
          </div>

          <!-- Crédito -->
          <div id="div_credito" style="display: none;">
            <div class="row">
              <div class="col-md-3 col-12">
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
              <div class="col-md-3 col-12">
                <div id="div_monto_pendiente" class="form-group" style="display: none;">
                  <label>Monto Pendiente</label>
                  <input class="form-control" type="number" name="monto_pendiente" id="monto_pendiente" value="0.0" />
                </div>
              </div>
            </div>
            <div class="row">
              <div class="col-md-6 col-12">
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
            <div class="col-md-2 col-4">
              <div class="form-group">
                <label>Tipo Doc.</label>
                <select class="form-control" name="tipodoc" id="tipodoc">
                  <?php while ($fila = $documentos->fetch(PDO::FETCH_NAMED)): ?>
                    <option value="<?= $fila['codigo'] ?>"><?= $fila['descripcion'] ?></option>
                  <?php endwhile; ?>
                </select>
              </div>
            </div>
            <div class="col-md-4 col-8">
              <div class="form-group">
                <label>Nro. Documento</label>
                <div class="input-group">
                  <input class="form-control" type="text" name="nrodoc" id="nrodoc" />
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
            <div class="col-md-12 col-12"><div class="form-group"><label>Nombre/Razón Social</label><input class="form-control" type="text" name="razon_social" id="razon_social" /></div></div>
          </div>
          <div class="row">
            <div class="col-md-12 col-12"><div class="form-group"><label>Dirección</label><input class="form-control" type="text" name="direccion" id="direccion" /></div></div>
          </div>
          <div class="row">
            <div class="col-md-6 col-12"><div class="form-group"><label>Teléfono</label><input class="form-control" type="text" name="telefono" id="telefono" /></div></div>
            <div class="col-md-6 col-12"><div class="form-group"><label>Email</label><input class="form-control" type="email" name="email" id="email" /></div></div>
          </div>
          <hr>

          <!-- Productos -->
          <h4>Detalle de Productos</h4>
          <div class="row mb-3">
            <div class="col-md-6 col-12">
              <div class="input-group">
                <input type="text" id="producto_buscar" class="form-control" placeholder="Buscar producto...">
                <div class="input-group-append">
                  <button class="btn btn-default" type="button" onclick="abrirModalProductos()"><i class="fas fa-search"></i></button>
                </div>
              </div>
            </div>
          </div>
          <div class="table-responsive">
            <table class="table table-bordered table-hover" id="tabla_detalle">
              <thead><tr><th>Producto</th><th>Unidad</th><th>Cantidad</th><th>Precio</th><th>Incluye IGV</th><th>Valor Neto</th><th>IGV</th><th>Total</th><th>Series</th><th><button type="button" class="btn btn-success btn-sm" onclick="agregarFilaVacia()">+</button></th></tr></thead>
              <tbody id="detalle_body"></tbody>
              <tfoot><tr><th colspan="5" class="text-right">Totales:</th><th><span id="total_gravadas">0.00</span></th><th><span id="total_igv">0.00</span></th><th><span id="total_general">0.00</span></th><th colspan="2"></th></tr></tfoot>
            </table>
          </div>

          <hr>
          <!-- Forma de entrega -->
          <h4>Forma de entrega</h4>
          <div class="row">
            <div class="col-md-4 col-12">
              <div class="form-group">
                <label>Entrega</label>
                <select class="form-control" name="entrega" id="entrega">
                  <optgroup label="Recoge en el local">
                    <?php foreach ($objLocalVenta->listar(true) as $lEnt): ?>
                      <option value="L:<?= (int)$lEnt['id'] ?>" <?= (int)$lEnt['id'] === (int)$idLocalVenta ? 'selected' : '' ?>><?= htmlspecialchars($lEnt['nombre']) ?></option>
                    <?php endforeach; ?>
                  </optgroup>
                  <option value="DELIVERY">Delivery</option>
                </select>
              </div>
            </div>
            <div class="col-md-8 col-12" id="div_entrega_detalle" style="display:none;">
              <div class="form-group">
                <label>Dirección / referencia de entrega (delivery)</label>
                <input type="text" class="form-control" name="entrega_detalle" id="entrega_detalle" maxlength="255" placeholder="Dirección donde se entregará">
              </div>
            </div>
          </div>

          <!-- Formas de pago (una o más) -->
          <div id="div_formas_pago">
            <h4>Formas de pago</h4>
            <div class="table-responsive">
              <table class="table table-sm table-bordered">
                <thead>
                  <tr>
                    <th style="width:22%;">Forma de pago</th>
                    <th style="width:14%;">Monto</th>
                    <th style="width:22%;">N.º de operación</th>
                    <th>Comprobante (PDF o imagen)</th>
                    <th style="width:50px;"></th>
                  </tr>
                </thead>
                <tbody id="formas_pago_body"></tbody>
                <tfoot>
                  <tr>
                    <td colspan="5">
                      <button type="button" class="btn btn-outline-primary btn-sm" id="btnAgregarFormaPago"><i class="fas fa-plus"></i> Añadir forma de pago</button>
                      <div class="mt-2 text-center">
                        <span>Pagado: <strong id="total_pagado">0.00</strong> de <strong id="total_a_pagar">0.00</strong></span><br>
                        <span id="estado_pago" class="badge ml-2"></span>
                      </div>
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          <div class="row mt-3">
            <div class="col-md-12 text-right">
              <button type="submit" class="btn btn-primary btn-lg btn-block"><i class="fa fa-save"></i> Guardar Proforma</button>
              <button type="button" class="btn btn-danger btn-block mt-2" onclick="CancelarVenta();"><i class="far fa-trash-alt"></i> Cancelar</button>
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
      <div class="modal-header">
        <h5 class="modal-title">Seleccionar Producto</h5>
        <button type="button" class="close" data-dismiss="modal">&times;</button>
      </div>
      <div class="modal-body">
        <div class="row">
          <div class="col-md-6 col-12">
            <div class="input-group mb-2">
              <div class="input-group-prepend">
                <span class="input-group-text"><i class="fas fa-search"></i></span>
              </div>
              <input type="text" id="buscarProductoModal" class="form-control"
                     placeholder="Descripción, código interno o código...">
            </div>
          </div>
          <div class="col-md-6 col-12">
            <div class="input-group">
              <div class="input-group-prepend">
                <span class="input-group-text"><i class="fas fa-barcode"></i></span>
              </div>
              <input type="text" id="buscarSerieModal" class="form-control"
                     placeholder="Número de serie (opcional)...">
            </div>
          </div>
        </div>
        <div class="table-scroll mt-3">
          <table class="table table-bordered table-hover table-sm">
            <thead>
              <tr>
                <th style="width:90px;">Código</th>
                <th style="width:110px;">Cód. interno</th>
                <th>Nombre</th>
                <th>Precio</th>
                <th>Stock</th>
                <th>Serie</th>
                <th>Acción</th>
              </tr>
            </thead>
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
        <div class="row mb-3"><div class="col-md-10 col-12"><input type="text" id="buscarClienteModal" class="form-control" placeholder="Buscar por nombre, RUC o DNI..."></div><div class="col-md-2 col-12 mt-2 mt-md-0"><button class="btn btn-primary w-100" onclick="buscarClientesModal()"><i class="fas fa-search"></i> Buscar</button></div></div>
        <div class="table-responsive"><table class="table table-bordered table-hover table-sm align-middle"><thead class="thead-light"><tr><th style="width:25%">Documento</th><th style="width:55%">Nombre / Razón Social</th><th style="width:20%">Acción</th></tr></thead><tbody id="resultadosClientes"><tr><td colspan="3" class="text-muted">Escriba para buscar...</td></tr></tbody></table></div>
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

<!-- Modal OBLIGATORIO de tipo de pago -->
<div class="modal fade" id="modalTipoPago" tabindex="-1" role="dialog" aria-labelledby="modalTipoPagoLabel" aria-hidden="true" data-backdrop="static" data-keyboard="false">
  <div class="modal-dialog" role="document">
    <div class="modal-content">
      <div class="modal-header bg-warning">
        <h5 class="modal-title" id="modalTipoPagoLabel">
          <i class="fas fa-exclamation-triangle"></i> Registrar Pago — Obligatorio
        </h5>
      </div>
      <div class="modal-body">
        <div class="alert alert-info py-2">
          Debe seleccionar <strong>Contado</strong> o <strong>Crédito</strong> para completar la proforma.
        </div>
        <p class="text-muted">¿Cómo desea registrar el pago?</p>
        <div class="row">
          <div class="col-md-6 col-12 mb-2 mb-md-0"><button id="btnContado" class="btn btn-success btn-block btn-lg"><i class="fas fa-money-bill"></i> Contado</button></div>
          <div class="col-md-6 col-12"><button id="btnCredito" class="btn btn-primary btn-block btn-lg"><i class="fas fa-calendar-alt"></i> Crédito</button></div>
        </div>
      </div>
    </div>
  </div>
</div>

<div id="loader-overlay"><div class="spinner"></div><div class="loader-text">Guardando Proforma, espere por favor...</div></div>

<script>
var filaParaAgregar = null, esEdicion = false, filaActual = null, clienteIdActual = null, procesandoPago = false;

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

function consultarAPIExterna(tipo, numero) {
    return new Promise((resolve, reject) => {
        let data = {};
        if (tipo == '1') data = { accion: 'CONSULTA_DNI', dni: numero };
        else if (tipo == '6') data = { accion: 'CONSULTA_RUC', ruc: numero };
        else if (tipo == '4') data = { accion: 'CONSULTA_CE', ce: numero };
        else { reject('Tipo de documento no soportado'); return; }
        $.ajax({ method: "POST", url: '/allmex/ApiFacturacion/consulta_api.php', data: data, dataType: 'json' })
            .done(function(resp) { if (resp.success === true && resp.data) resolve(resp.data); else reject(resp.message || resp.error || 'Documento no encontrado'); })
            .fail(function() { reject('Error de conexión con la API'); });
    });
}

function buscarClienteUnificado() {
    let nrodoc = $('#nrodoc').val().trim(), tipodoc = $('#tipodoc').val();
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
                    $('#cliente_info_msg').html('<span class="text-info">Datos de API cargados.</span>');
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

function ConsultarSerie() {
    $.ajax({ method: "POST", url: '/allmex/ApiFacturacion/controlador/controlador.php', data: { "accion": "LISTAR_SERIES", "tipocomp": "10" } })
    .done(function(text) {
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
    $.ajax({ method: "POST", url: '/allmex/ApiFacturacion/controlador/controlador.php', data: { "accion": "OBTENER_CORRELATIVO", "idserie": $("#idserie").val() } })
    .done(function(c) { $("#correlativo").val(c); });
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

function abrirModalProductos() {
    $('#buscarProductoModal').val($('#producto_buscar').val());
    $('#buscarSerieModal').val('');
    $('#resultadosProductos').html('<tr><td colspan="7" class="text-center text-muted">Buscando...</td></tr>');
    $('#modalProductos').modal('show');
    buscarProductosModal();
}

function buscarProductosModal() {
    let filtro = $('#buscarProductoModal').val().trim();
    $('#resultadosProductos').html('<tr><td colspan="7" class="text-center text-muted">Buscando...</td></tr>');

    $.ajax({
        url: '/allmex/ApiFacturacion/controlador/controlador.php',
        method: 'POST',
        data: { accion: 'BUSCAR_PRODUCTOS_ACTIVOS', filtro: filtro },
        dataType: 'json',
        success: function(resp) {
            try {
                let productos = resp;
                if (typeof resp === 'string') {
                    productos = JSON.parse(resp);
                }

                if (productos.error) {
                    $('#resultadosProductos').html('<tr><td colspan="7" class="text-center text-danger">Error: ' + productos.error + '</td></tr>');
                    return;
                }

                if (!productos || productos.length === 0) {
                    $('#resultadosProductos').html('<tr><td colspan="7" class="text-center text-muted">No se encontraron productos.</td></tr>');
                    return;
                }
                
                let html = '';
                for (let p of productos) {
                    let requiereSerie = parseInt(p.requiere_serie);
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

                    let nombreEscapado = escapeHtml(p.nombre || '');
                    let codigoInterno = escapeHtml(p.codigointerno || '');
                    let stockReal = parseFloat(p.stock_actual) || 0;

                    html += '<tr>' +
                        '<td>' + escapeHtml(String(p.codigo)) + '</td>' +
                        '<td>' + (codigoInterno || '<span class="text-muted">—</span>') + '</td>' +
                        '<td>' + nombreEscapado + '</td>' +
                        '<td>' + p.precio + ' <small class="text-muted">/ ' + etiquetaUnidad(p.unidad) + (parseInt(p.cantidad_presentacion) > 1 ? ' x' + parseInt(p.cantidad_presentacion) : '') + '</small></td>' +
                        '<td>' + (requiereSerie ? stock : stockReal) + '</td>' +
                        '<td>' + selectSeries + '</td>' +
                        '<td><button class="btn btn-primary btn-sm btn-agregar-producto" ' +
                            'data-codigo="' + p.codigo + '" ' +
                            'data-nombre="' + nombreEscapado + '" ' +
                            'data-precio="' + p.precio + '" ' +
                            'data-requiere-serie="' + requiereSerie + '" ' +
                            'data-afectacion="' + p.codigoafectacion + '" ' +
                            'data-unidad="' + (p.unidad || 'NIU') + '" ' +
                            'data-factor="' + (parseInt(p.cantidad_presentacion) || 1) + '">Agregar</button></td>' +
                    '</tr>';
                }
                $('#resultadosProductos').html(html);
            } catch (e) {
                console.error("Error al procesar productos:", e, resp);
                $('#resultadosProductos').html('<tr><td colspan="7" class="text-center text-danger">Error interno al leer los productos.</td></tr>');
            }
        },
        error: function(xhr, status, error) {
            console.error("AJAX Error:", status, error, xhr.responseText);
            $('#resultadosProductos').html('<tr><td colspan="7" class="text-center text-danger">Error de conexión o error en el servidor.</td></tr>');
        }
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

function opcionesUnidad(unidad, factor, requiereSerie) {
    unidad = unidad || 'NIU'; 
    factor = parseInt(factor) || 1;
    
    if (requiereSerie) {
        return [{ codigo: unidad, factor: factor }];
    }

    return [
        { codigo: 'NIU', factor: 1 },
        { codigo: 'BX',  factor: factor },
        { codigo: 'DZN', factor: 12 },
        { codigo: 'KG',  factor: 1 },
        { codigo: 'ZZ',  factor: 1 }
    ];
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
    if (typeof actualizarPagos === 'function') { actualizarPagos(); }
}
function CancelarVenta() { if (confirm('¿Cancelar proforma?')) $.ajax({ method:"POST", url:'/allmex/ApiFacturacion/controlador/controlador.php', data:{accion:"CANCELAR_CARRITO"} }).done(function() { $('#detalle_body').empty(); calcularTotales(); }); }
function ingresarSeries(btn) {
    filaActual = $(btn).closest('tr');
    let prodId = filaActual.find('input[name="producto_id[]"]').val(), cant = parseInt(filaActual.find('.cantidad').val()) || 1;
    let actuales = filaActual.find('.series_input').val(), selec = actuales ? JSON.parse(actuales) : [];
    obtenerSeriesDisponibles(prodId, function(series) {
        if (series.length < cant) { alert('No hay suficientes series. Disponibles: '+series.length); return; }
        let html = '<p>Seleccione exactamente '+cant+' series:</p>';
        for (let s of series) {
            let chk = selec.includes(s.id) ? 'checked' : '';
            html += '<div class="form-check"><input class="form-check-input serie-check" type="checkbox" value="' + s.id + '" data-serie="' + escapeHtml(s.numero_serie) + '" ' + chk + '><label class="form-check-label">' + escapeHtml(s.numero_serie) + '</label></div>';
        }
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

// ---------- FORMAS DE PAGO (una o más, con N.º de operación y comprobante) ----------
var FORMAS_PAGO = ['Efectivo', 'Yape', 'Plin', 'Transferencia', 'Tarjeta de crédito', 'Tarjeta de débito', 'Tarjeta crédito visa', 'Factura a 30 días', 'Contado contraentrega', 'Saldo por pagar'];
var ENTREGA_DEFECTO = <?= json_encode($idLocalVenta ? 'L:' . $idLocalVenta : '') ?>;

function totalProforma() { return parseFloat($('#total_general').text()) || 0; }

function sumaPagos() {
    let s = 0;
    $('#formas_pago_body .pago_monto').each(function() { s += parseFloat($(this).val()) || 0; });
    return s;
}

function agregarFormaPago(forma) {
    let $body = $('#formas_pago_body');
    let n = $body.find('tr').length;
    let opciones = FORMAS_PAGO.map(function(f) {
        return '<option value="' + f + '"' + (f === (forma || 'Efectivo') ? ' selected' : '') + '>' + f + '</option>';
    }).join('');
    let monto = n === 0 ? totalProforma() : Math.max(0, totalProforma() - sumaPagos());
    let $tr = $('<tr class="fila-pago"></tr>').data('auto', n === 0);
    
    // Si la forma elegida es "Saldo por pagar", el monto será el restante
    let esSaldo = (forma === 'Saldo por pagar');
    
    $tr.html(
        '<td><select name="pago_forma[]" class="form-control form-control-sm pago_forma">' + opciones + '</select></td>' +
        '<td><input type="number" name="pago_monto[]" class="form-control form-control-sm pago_monto" step="0.01" min="0" value="' + monto.toFixed(2) + '" ' + (esSaldo ? 'readonly' : '') + '></td>' +
        '<td><input type="text" name="pago_operacion[]" class="form-control form-control-sm" maxlength="60" placeholder="Opcional" ' + (esSaldo ? 'disabled' : '') + '></td>' +
        '<td><input type="file" name="pago_archivo[]" class="form-control-file pago_archivo" accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/*" ' + (esSaldo ? 'disabled' : '') + '></td>' +
        '<td class="text-center"><button type="button" class="btn btn-danger btn-sm btn-quitar-pago" title="Retirar"><i class="fas fa-times"></i></button></td>'
    );
    $body.append($tr);
    actualizarPagos();
}

function actualizarPagos() {
    let total = totalProforma();
    let $filas = $('#formas_pago_body tr');
    
    // 1. Si solo hay una fila vacía (auto), le ponemos el total
    if ($filas.length === 1 && $filas.first().data('auto')) {
        let $primeraFila = $filas.first();
        if ($primeraFila.find('.pago_forma').val() !== 'Saldo por pagar') {
            $primeraFila.find('.pago_monto').val(total.toFixed(2));
        }
    }

    // 2. Calcular suma de las formas de pago que NO son "Saldo por pagar"
    let sumaOtros = 0;
    let $filaSaldo = null;

    $filas.each(function() {
        let $fila = $(this);
        let forma = $fila.find('.pago_forma').val();
        let montoInput = $fila.find('.pago_monto');
        
        if (forma === 'Saldo por pagar') {
            $filaSaldo = $fila;
            montoInput.prop('readonly', true).css('background-color', '#e9ecef');
            $fila.find('input[type="text"], input[type="file"]').prop('disabled', true);
        } else {
            montoInput.prop('readonly', false).css('background-color', '');
            $fila.find('input[type="text"], input[type="file"]').prop('disabled', false);
            sumaOtros += parseFloat(montoInput.val()) || 0;
        }
    });

    // 3. Si hay una fila de "Saldo por pagar", calcular su valor (Total - Suma Otros)
    if ($filaSaldo) {
        let saldoCalculado = Math.max(0, total - sumaOtros);
        $filaSaldo.find('.pago_monto').val(saldoCalculado.toFixed(2));
    }

    // 4. Actualizar los textos de resumen (Pagado: X de Y)
    let pagadoTotal = sumaOtros + ($filaSaldo ? (parseFloat($filaSaldo.find('.pago_monto').val()) || 0) : 0);
    
    $('#total_pagado').text(pagadoTotal.toFixed(2));
    $('#total_a_pagar').text(total.toFixed(2));
    
    let dif = Math.round((total - pagadoTotal) * 100) / 100;
    let $b = $('#estado_pago').removeClass('badge-success badge-danger badge-warning');
    
    if ($filas.length === 0) {
        $b.addClass('badge-warning').text('Agregue una forma de pago');
    } else if ($filaSaldo) {
        if (sumaOtros >= total) {
            $b.addClass('badge-danger').text('Los montos ya cubren el total. Quite el saldo por pagar.');
        } else {
            $b.addClass('badge-info').text('Saldo pendiente: S/ ' + dif.toFixed(2));
        }
    } else if (Math.abs(dif) <= 0.01) {
        $b.addClass('badge-success').text('Pago completo');
    } else if (dif > 0) {
        $b.addClass('badge-danger').text('Falta S/ ' + dif.toFixed(2));
    } else {
        $b.addClass('badge-danger').text('Excede S/ ' + Math.abs(dif).toFixed(2));
    }
}

function validarFormasPago() {
    let $filas = $('#formas_pago_body tr');
    if ($filas.length === 0) return 'Agregue al menos una forma de pago.';
    
    let total = totalProforma(), pagado = 0;
    let tieneSaldoPorPagar = false;

    $filas.each(function() {
        let forma = $(this).find('.pago_forma').val();
        let monto = parseFloat($(this).find('.pago_monto').val()) || 0;
        if (forma === 'Saldo por pagar') {
            tieneSaldoPorPagar = true;
        } else {
            pagado += monto;
        }
    });

    if (tieneSaldoPorPagar) {
        if (pagado >= total) {
            return 'Si tiene una forma de pago "Saldo por pagar", los otros montos no deben cubrir el total.';
        }
    } else {
        if (Math.abs(total - pagado) > 0.01) {
            return 'La suma de las formas de pago (S/ ' + pagado.toFixed(2) + ') no coincide con el total (S/ ' + total.toFixed(2) + ').';
        }
    }

    let err = '';
    $('#formas_pago_body .pago_archivo').each(function() {
        let f = this.files && this.files[0];
        if (f && f.size > 5 * 1024 * 1024) { err = 'El archivo "' + f.name + '" supera los 5 MB.'; return false; }
    });
    return err;
}

function validarEntrega() {
    if ($('#entrega').val() === 'DELIVERY' && !$('#entrega_detalle').val().trim()) {
        return 'Ingrese la dirección o referencia de entrega del delivery.';
    }
    return '';
}

// ---------- GUARDAR PROFORMA CON FORMA DE PAGO ----------
function guardarProformaConFormaPago(esContado) {
    if (procesandoPago) return;
    procesandoPago = true;

    let $btn = esContado ? $('#btnContado') : $('#btnCredito');
    let original = $btn.html();
    $btn.prop('disabled', true).html('<i class="fa fa-spinner fa-spin"></i> Guardando...');
    $('#loader-overlay').fadeIn(200);

    let data = new FormData($('#frmProforma')[0]);
    data.set('registrar_pago_contado', esContado ? '1' : '0');
    data.set('forma_pago', esContado ? 'Contado' : 'Credito');
    if (clienteIdActual) data.set('cliente_id', clienteIdActual);

    $.ajax({
        url: $('#frmProforma').attr('action'),
        type: 'POST',
        data: data,
        processData: false,
        contentType: false,
        dataType: 'json',
        success: function(resp) {
            $('#loader-overlay').fadeOut(200);
            $btn.prop('disabled', false).html(original);
            procesandoPago = false;

            if (!resp || !resp.success) {
                alert('❌ Error al guardar la proforma: ' + (resp && resp.error ? resp.error : 'desconocido'));
                return;
            }

            $('#modalTipoPago').modal('hide');

            if (esContado) {
                alert('✅ Proforma y pago registrados — Total: S/ ' + resp.total);
                window.open('/allmex/ApiFacturacion/pdfProforma.php?id=' + resp.id_venta, '_blank');
                if (resp.id_pago) window.open('/allmex/ApiFacturacion/pdfPagoContado.php?id=' + resp.id_pago, '_blank');
                
                $('#detalle_body').empty();
                calcularTotales();
                $('#nrodoc').val('');
                $('#razon_social').val('');
                $('#direccion').val('');
                $('#telefono').val('');
                $('#email').val('');
                $('#cliente_info_msg').html('');
                clienteIdActual = null;
                $('#forma_pago').val('Contado');
                $('#div_credito').hide();
                $('#div_monto_pendiente').hide();
                $('#div_cuotas').empty();
                $('#cuotas').val('');
                $('#fecha_emision').val(new Date().toISOString().slice(0,10));
                $('#formas_pago_body').empty();
                agregarFormaPago('Efectivo');
                $('#entrega').val(ENTREGA_DEFECTO || $('#entrega option:first').val()).trigger('change');
                $('#entrega_detalle').val('');
                ConsultarCorrelativo();
            } else {
                window.location.href = '/allmex/formularios/creditoenventa.php?id_venta=' + resp.id_venta;
            }
        },
        error: function(xhr, status, errorThrown) {
            console.group('❌ AJAX GUARDAR_PROFORMA — ERROR');
            console.log('HTTP Status:', xhr.status);
            console.log('Response:', xhr.responseText);
            console.groupEnd();

            $('#loader-overlay').fadeOut(200);
            $btn.prop('disabled', false).html(original);
            procesandoPago = false;

            let msg = '❌ Error (' + xhr.status + ')\n\n';
            if (xhr.responseText) msg += xhr.responseText.substring(0, 800);
            alert(msg);
        }
    });
}

// ---------- INICIALIZACIÓN Y ENVÍO ----------
$(document).ready(function() {

    let tmrBuscarProd = null;

    $('#buscarProductoModal, #buscarSerieModal').off('keyup').on('keyup', function() {
        clearTimeout(tmrBuscarProd);
        tmrBuscarProd = setTimeout(buscarProductosModal, 350);
    });

    ConsultarSerie();

    if ($('#formas_pago_body tr').length === 0) {
        agregarFormaPago('Efectivo');
    }

    $('#btnAgregarFormaPago').off('click').on('click', function() { agregarFormaPago('Efectivo'); });

    $('#formas_pago_body')
        .off('click', '.btn-quitar-pago')
        .on('click', '.btn-quitar-pago', function() { $(this).closest('tr').remove(); actualizarPagos(); });

    $('#formas_pago_body')
        .off('input change', '.pago_monto')
        .on('input change', '.pago_monto', function() { $(this).closest('tr').data('auto', false); actualizarPagos(); });

    $('#entrega').off('change').on('change', function() {
        let delivery = $(this).val() === 'DELIVERY';
        $('#div_entrega_detalle').toggle(delivery);
        if (delivery && !$('#entrega_detalle').val().trim()) { $('#entrega_detalle').val($('#direccion').val()); }
    });

    $('#forma_pago').off('change').on('change', function() {
        $('#div_formas_pago').toggle($(this).val() !== 'Credito');
        if ($(this).val() === 'Credito') $('#div_credito').show();
        else { $('#div_credito').hide(); $('#div_monto_pendiente').hide(); $('#div_cuotas').empty(); }
    });

    $('#nrodoc').off('blur').on('blur', function() {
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

    // Agregar este bloque DENTRO de $(document).ready(...)
$('#formas_pago_body')
    .off('change', '.pago_forma')
    .on('change', '.pago_forma', function() { 
        actualizarPagos(); 
    });

    $('#btnContado').off('click').on('click', function(){ guardarProformaConFormaPago(true); });
    $('#btnCredito').off('click').on('click', function(){ guardarProformaConFormaPago(false); });

    $('#producto_buscar').off('keypress').on('keypress', function(e) {
        if (e.which === 13) {
            e.preventDefault();
            abrirModalProductos();
        }
    });
});

// ---------- SUBMIT: solo abre el modal, NO guarda ----------
$('#frmProforma').off('submit').on('submit', function(e) {
    e.preventDefault();
    if ($('#detalle_body tr.fila-producto').length === 0) {
        alert('Debe agregar al menos un producto.');
        return;
    }
    if (!$('#razon_social').val().trim()) {
        alert('Ingrese el nombre/razón social del cliente.');
        return;
    }
    if ($('#forma_pago').val() === 'Credito') {
        if (!$('#cuotas').val() || parseInt($('#cuotas').val()) < 1) {
            alert('Indique el número de cuotas para el crédito.');
            return;
        }
    }

    if ($('#forma_pago').val() !== 'Credito') {
        let errPago = validarFormasPago();
        if (errPago) { alert(errPago); return; }
    }
    let errEntrega = validarEntrega();
    if (errEntrega) { alert(errEntrega); return; }

    let errorSeries = false;
    $('#detalle_body tr.fila-producto').each(function() {
        let producto = $(this).find('.producto_input').val();
        let cant = parseFloat($(this).find('.cantidad').val()) || 1;
        let seriesVal = $(this).find('.series_input').val();
        let seriesArr = seriesVal ? JSON.parse(seriesVal) : [];
        let requiereSerie = $(this).attr('data-requiere-serie') === '1';

        if (requiereSerie && seriesArr.length === 0) {
            alert('El producto "' + producto + '" requiere que seleccione al menos una serie (haga clic en el botón "Series").');
            errorSeries = true;
            return false;
        }
        if (requiereSerie && seriesArr.length !== cant) {
            alert('El producto "' + producto + '" requiere ' + cant + ' serie(s), pero solo tiene ' + seriesArr.length + ' seleccionada(s).');
            errorSeries = true;
            return false;
        }
    });

    if (errorSeries) return;

    $('#modalTipoPago').modal('show');
});
</script>