<?php
error_reporting(E_ALL);
ini_set('display_errors', 1);
// guia_form.php
require_once __DIR__ . '/../ApiFacturacion/ado/clsEmisor.php';
require_once __DIR__ . '/../ApiFacturacion/ado/clsCompartido.php';
require_once __DIR__ . '/../ApiFacturacion/ado/clsCliente.php';
require_once __DIR__ . '/../ApiFacturacion/ado/clsProducto.php';
require_once __DIR__ . '/../ApiFacturacion/ado/clsGuiaRemision.php';

$objEmisor = new clsEmisor();
$listado = $objEmisor->consultarListaEmisores();

$objCompartido = new clsCompartido();
$monedas = $objCompartido->listarMonedas(); // no se usa pero por consistencia

// Obtener motivos de traslado (catálogo 20)
$motivos = $objCompartido->listarMotivosTraslado();

$unidadesPeso = [['codigo' => 'KGM', 'descripcion' => 'KILOGRAMO'], ['codigo' => 'TNE', 'descripcion' => 'TONELADA']];

$documentos = $objCompartido->listarTipoDocumento();

$objCliente = new clsCliente();
$objProducto = new clsProducto();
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

/* Optimización de espacios */
.card-body { padding: 1rem !important; }
.form-group { margin-bottom: 0.5rem; }
h4 { font-size: 1.1rem; margin-top: 0.5rem; margin-bottom: 0.5rem; font-weight: bold; color: #0056b3; }
hr { margin-top: 0.8rem; margin-bottom: 0.8rem; border-top: 1px solid #dee2e6; }
#tabla_detalle th, #tabla_detalle td { padding: 0.4rem; vertical-align: middle; }
#tabla_detalle input.form-control, #tabla_detalle select.form-control { height: calc(1.5em + 0.5rem + 2px); padding: 0.25rem 0.5rem; font-size: 0.875rem; }
.form-control-sm { height: calc(1.5em + 0.5rem + 2px); padding: 0.25rem 0.5rem; font-size: 0.875rem; }
</style>

<section class="content">
  <div class="container-fluid">
    <div class="card card-primary">
      <div class="card-header">
        <h3 class="card-title"><i class="fas fa-truck"></i> GUÍA DE REMISIÓN ELECTRÓNICA - REMITENTE</h3>
      </div>
      <div class="card-body">
        <form id="frmGuia" method="post" action="/allmex/ApiFacturacion/controlador/controlador.php">
          <input type="hidden" name="accion" value="GUARDAR_GUIA">
          <input type="hidden" name="usuario_id" value="<?= $_SESSION['usuario_id'] ?? '' ?>">

          <!-- Campos ocultos para emisor -->
          <div style="display: none;">
            <select class="form-control" id="idemisor" name="idemisor">
              <?php while ($fila = $listado->fetch(PDO::FETCH_NAMED)) { ?>
                <option value="<?php echo $fila['id']; ?>"><?php echo $fila['razon_social']; ?></option>
              <?php } ?>
            </select>
          </div>

          <!-- Fila 1: Fechas, Motivo, Modalidad, Serie -->
          <div class="row">
            <div class="col-md-2" style="max-width: 150px;">
              <div class="form-group">
                <label>Fecha Emisión</label>
                <input type="date" name="fecha_emision" id="fecha_emision" class="form-control form-control-sm" value="<?= date('Y-m-d') ?>" required>
              </div>
            </div>
            <div class="col-md-2" style="max-width: 150px;">
              <div class="form-group">
                <label>Fecha Traslado</label>
                <input type="date" name="fecha_traslado" id="fecha_traslado" class="form-control form-control-sm" value="<?= date('Y-m-d') ?>" required>
              </div>
            </div>
            <div class="col-md-3">
              <div class="form-group">
                <label>Motivo de Traslado</label>
                <select name="motivo" id="motivo" class="form-control form-control-sm" required>
                  <option value="">-- Seleccione --</option>
                  <?php foreach ($motivos as $m): ?>
                    <option value="<?= $m['codigo'] ?>"><?= $m['descripcion'] ?></option>
                  <?php endforeach; ?>
                </select>
              </div>
            </div>
            <div class="col-md-2" style="max-width: 130px;">
              <div class="form-group">
                <label>Modalidad</label>
                <select name="modalidad" id="modalidad" class="form-control form-control-sm" required>
                  <option value="PRIVADO">Privado</option>
                  <option value="PUBLICO">Público</option>
                </select>
              </div>
            </div>
            <div class="col-md-1" style="max-width: 80px;">
              <div class="form-group">
                <label>Serie</label>
                <select name="serie" id="serie" class="form-control form-control-sm"></select>
              </div>
            </div>
            <div class="col-md-2" style="max-width: 130px;">
              <div class="form-group">
                <label>Correlativo</label>
                <input type="text" name="correlativo" id="correlativo" class="form-control form-control-sm" readonly style="background-color: #e9ecef;">
              </div>
            </div>
          </div>

          <!-- Documento Relacionado -->
          <hr>
          <h4>Documento Relacionado <small>(opcional, para ventas)</small></h4>
          <div class="row">
            <div class="col-md-3">
              <div class="form-group">
                <label>Tipo</label>
                <select name="doc_ref_tipo" id="doc_ref_tipo" class="form-control form-control-sm">
                  <option value="">-- Ninguno --</option>
                  <option value="01">FACTURA</option>
                  <option value="03">BOLETA</option>
                  <option value="10">PROFORMA</option>
                </select>
              </div>
            </div>
            <div class="col-md-3">
              <div class="form-group">
                <label>Serie</label>
                <input type="text" name="doc_ref_serie" id="doc_ref_serie" class="form-control form-control-sm">
              </div>
            </div>
            <div class="col-md-3">
              <div class="form-group">
                <label>Número</label>
                <div class="input-group input-group-sm">
                  <input type="number" name="doc_ref_numero" id="doc_ref_numero" class="form-control">
                  <div class="input-group-append">
                    <button type="button" class="btn btn-default" onclick="buscarComprobanteReferencia()" title="Cargar datos del comprobante">
                      <i class="fa fa-search"></i>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- Datos del Destinatario -->
          <hr>
          <h4>Datos del Destinatario</h4>
          <div class="row">
            <div class="col-md-2">
              <div class="form-group">
                <label>Doc.</label>
                <select class="form-control form-control-sm" name="tipodoc_destinatario" id="tipodoc_destinatario">
                  <?php while ($fila = $documentos->fetch(PDO::FETCH_NAMED)) { ?>
                    <option value="<?php echo $fila['codigo']; ?>"><?php echo $fila['descripcion']; ?></option>
                  <?php } ?>
                </select>
              </div>
            </div>
            <div class="col-md-3">
              <div class="form-group">
                <label>Nro. Documento</label>
                <div class="input-group input-group-sm">
                  <input class="form-control" type="text" name="nrodoc_destinatario" id="nrodoc_destinatario" />
                  <div class="input-group-append">
                    <button type="button" class="btn btn-default" onclick="buscarClienteUnificado('destinatario')" title="Buscar cliente en BD / API">
                      <i class="fa fa-search"></i>
                    </button>
                  </div>
                </div>
                <div id="cliente_info_msg" class="small text-muted mt-1" style="position: absolute;"></div>
              </div>
            </div>
            <div class="col-md-7">
              <div class="form-group">
                <label>Razón Social</label>
                <input class="form-control form-control-sm" type="text" name="razon_social_destinatario" id="razon_social_destinatario" readonly style="background-color: #e9ecef;" />
              </div>
            </div>
          </div>
          <div class="row mt-2">
            <div class="col-md-12">
              <div class="form-group">
                <label>Dirección</label>
                <input class="form-control form-control-sm" type="text" name="direccion_destinatario" id="direccion_destinatario" readonly style="background-color: #e9ecef;" />
              </div>
            </div>
          </div>

          <!-- Datos del Traslado -->
          <hr>
          <h4>Datos del Traslado</h4>
          <div class="row">
            <div class="col-md-4">
              <div class="form-group">
                <label>Distrito de Partida</label>
                <select class="form-control select2-ubigeo form-control-sm" id="distrito_partida" name="distrito_partida" style="width: 100%;" required></select>
                <input type="hidden" name="ubigeo_partida" id="ubigeo_partida">
              </div>
            </div>
            <div class="col-md-8">
              <div class="form-group">
                <label>Dirección Partida</label>
                <input type="text" name="direccion_partida" id="direccion_partida" class="form-control form-control-sm" required>
              </div>
            </div>
          </div>
          <div class="row">
            <div class="col-md-4">
              <div class="form-group">
                <label>Distrito de Llegada</label>
                <select class="form-control select2-ubigeo form-control-sm" id="distrito_llegada" name="distrito_llegada" style="width: 100%;" required></select>
                <input type="hidden" name="ubigeo_llegada" id="ubigeo_llegada">
              </div>
            </div>
            <div class="col-md-8">
              <div class="form-group">
                <label>Dirección Llegada</label>
                <input type="text" name="direccion_llegada" id="direccion_llegada" class="form-control form-control-sm" required>
              </div>
            </div>
          </div>
          <div class="row">
            <div class="col-md-3">
              <div class="form-group">
                <label>Peso Total</label>
                <input type="number" step="0.01" name="peso_total" id="peso_total" class="form-control form-control-sm" required>
              </div>
            </div>
            <div class="col-md-3">
              <div class="form-group">
                <label>Unidad de Peso</label>
                <select name="unidad_peso" id="unidad_peso" class="form-control form-control-sm" required>
                  <?php foreach ($unidadesPeso as $u): ?>
                    <option value="<?= $u['codigo'] ?>"><?= $u['descripcion'] ?></option>
                  <?php endforeach; ?>
                </select>
              </div>
            </div>
            <div class="col-md-3">
              <div class="form-group">
                <label>Número de Bultos (opcional)</label>
                <input type="number" name="num_bultos" id="num_bultos" class="form-control form-control-sm">
              </div>
            </div>
          </div>

          <!-- Transporte -->
          <hr>
          <h4>Datos del Transporte</h4>

          <!-- Transporte Privado -->
          <div id="transporte_privado" style="display: none;">
            <div class="row">
              <div class="col-md-2" style="max-width: 120px;">
                <div class="form-group">
                  <label>Placa <span class="text-danger">*</span></label>
                  <input type="text" name="vehiculo_placa" id="vehiculo_placa" class="form-control form-control-sm" required>
                </div>
              </div>
              
              <!-- Select2 para buscar conductor -->
              <div class="col-md-5">
                <div class="form-group">
                  <label>Buscar Conductor <span class="text-danger">*</span></label>
                  <select class="form-control select2-conductor form-control-sm" id="select_conductor" style="width: 100%;"></select>
                </div>
              </div>
              
              <!-- Campos ocultos para el conductor -->
              <input type="hidden" name="conductor_tipo_doc" id="conductor_tipo_doc">
              <input type="hidden" name="conductor_nro_doc" id="conductor_nro_doc">
              <input type="hidden" name="conductor_nombre" id="conductor_nombre">
              <input type="hidden" name="conductor_licencia" id="conductor_licencia">

              <!-- Campos visibles de solo lectura -->
              <div class="col-md-3">
                <div class="form-group">
                  <label>Nombres Conductor</label>
                  <input type="text" id="conductor_nombre_visible" class="form-control form-control-sm" readonly style="background:#e9ecef;">
                </div>
              </div>
              <div class="col-md-2">
                <div class="form-group">
                  <label>Licencia</label>
                  <input type="text" id="conductor_licencia_visible" class="form-control form-control-sm" readonly style="background:#e9ecef;">
                </div>
              </div>
            </div>
            
            <div class="row mt-2">
              <div class="col-md-12">
                <button type="button" class="btn btn-outline-secondary btn-sm" onclick="abrirNuevoConductor()">
                  <i class="fas fa-plus"></i> Agregar Nuevo Conductor
                </button>
              </div>
            </div>
          </div>

          <!-- Transporte Público -->
          <div id="transporte_publico" style="display: none;">
            <div class="row">
              <div class="col-md-5">
                <div class="form-group">
                  <label>Buscar Transportista <span class="text-danger">*</span></label>
                  <select class="form-control select2-transportista form-control-sm" id="select_transportista" style="width: 100%;"></select>
                </div>
              </div>
              
              <input type="hidden" name="transportista_ruc" id="transportista_ruc">
              <input type="hidden" name="transportista_razon_social" id="transportista_razon_social">
              <input type="hidden" name="transportista_registro_mtc" id="transportista_registro_mtc">

              <div class="col-md-4">
                <div class="form-group">
                  <label>Razón Social</label>
                  <input type="text" id="transportista_razon_social_visible" class="form-control form-control-sm" readonly style="background:#e9ecef;">
                </div>
              </div>
              <div class="col-md-3">
                <div class="form-group">
                  <label>Registro MTC</label>
                  <input type="text" id="transportista_registro_mtc_visible" class="form-control form-control-sm" readonly style="background:#e9ecef;">
                </div>
              </div>
            </div>
            
            <div class="row mt-2">
              <div class="col-md-12">
                <button type="button" class="btn btn-outline-secondary btn-sm" onclick="abrirNuevoTransportista()">
                  <i class="fas fa-plus"></i> Agregar Nuevo Transportista
                </button>
              </div>
            </div>

            <!-- Datos opcionales del vehículo y conductor -->
            <div class="row mt-3">
              <div class="col-md-3">
                <div class="form-group">
                  <label>Placa del Vehículo <span class="text-muted">(Opcional)</span></label>
                  <input type="text" name="vehiculo_placa_pub" id="vehiculo_placa_pub" class="form-control form-control-sm">
                </div>
              </div>
              <div class="col-md-3">
                <div class="form-group">
                  <label>Conductor(Tipo Doc.) <span class="text-muted">(Opcional)</span></label>
                  <select name="conductor_tipo_doc_pub" id="conductor_tipo_doc_pub" class="form-control form-control-sm">
                    <option value="1">DNI</option>
                    <option value="4">C.E.</option>
                    <option value="6">RUC</option>
                  </select>
                </div>
              </div>
              <div class="col-md-3">
                <div class="form-group">
                  <label>Nro. Doc. Conductor <span class="text-muted">(Opcional)</span></label>
                  <input type="text" name="conductor_nro_doc_pub" id="conductor_nro_doc_pub" class="form-control form-control-sm">
                </div>
              </div>
              <div class="col-md-3">
                <div class="form-group">
                  <label>Nombres Conductor <span class="text-muted">(Opcional)</span></label>
                  <input type="text" name="conductor_nombre_pub" id="conductor_nombre_pub" class="form-control form-control-sm">
                </div>
              </div>
            </div>
            <div class="row">
              <div class="col-md-3">
                <div class="form-group">
                  <label>Licencia <span class="text-muted">(Opcional)</span></label>
                  <input type="text" name="conductor_licencia_pub" id="conductor_licencia_pub" class="form-control form-control-sm">
                </div>
              </div>
            </div>
          </div>

          <!-- Detalle de bienes -->
          <hr>
          <h4>Detalle de Bienes</h4>
          <div class="row mb-3" id="barra_buscar_producto">
            <div class="col-md-6">
              <div class="input-group input-group-sm">
                <input type="text" id="producto_buscar" class="form-control" placeholder="Buscar producto por nombre o código...">
                <div class="input-group-append">
                  <button class="btn btn-default" type="button" onclick="abrirModalProductos()"><i class="fas fa-search"></i></button>
                </div>
              </div>
            </div>
          </div>

          <div class="table-responsive">
            <table class="table table-bordered table-hover table-sm" id="tabla_detalle">
              <thead>
                <tr>
                  <th style="width: 10%;">Código</th>
                  <th style="width: 50%;">Descripción</th>
                  <th style="width: 15%;">Cantidad</th>
                  <th style="width: 20%;">Unidad</th>
                  <th style="width: 5%; text-align: center;" id="th_btn_mas">
                    <button type="button" class="btn btn-success btn-sm" onclick="agregarFilaVacia()" title="Agregar fila manual">
                      <i class="fas fa-plus"></i>
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody id="detalle_body"></tbody>
              <tfoot>
                <tr>
                  <th colspan="2" class="text-right">Cantidad Total:</th>
                  <th><span id="peso_calculado">0.00</span></th>
                  <th></th>
                  <th></th>
                </tr>
              </tfoot>
            </table>
          </div>

          <div class="row mt-3">
            <div class="col-md-12 text-right">
              <button type="submit" class="btn btn-primary"><i class="fa fa-save"></i> Guardar</button>
              <button type="button" class="btn btn-danger" onclick="Cancelar();"><i class="far fa-trash-alt"></i> Cancelar</button>
            </div>
          </div>
        </form>
      </div>
    </div>
  </div>
</section>

<!-- Modales -->
<div class="modal fade" id="modalClientes" tabindex="-1" role="dialog">
  <div class="modal-dialog modal-lg" role="document">
    <div class="modal-content">
      <div class="modal-header">
        <h5 class="modal-title">Seleccionar Cliente</h5>
        <button type="button" class="close" data-dismiss="modal">&times;</button>
      </div>
      <div class="modal-body">
        <div class="form-group">
          <input type="text" id="buscarClienteModal" class="form-control" placeholder="Buscar por nombre o documento...">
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
            <tbody id="resultadosClientes"></tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
</div>

<div class="modal fade" id="modalProductos" tabindex="-1" role="dialog">
  <div class="modal-dialog modal-lg" role="document">
    <div class="modal-content">
      <div class="modal-header">
        <h5 class="modal-title">Seleccionar Producto</h5>
        <button type="button" class="close" data-dismiss="modal">&times;</button>
      </div>
      <div class="modal-body">
        <div class="form-group">
          <input type="text" id="buscarProductoModal" class="form-control" placeholder="Buscar por nombre o código...">
        </div>
        <div class="table-responsive">
          <table class="table table-bordered table-hover table-sm">
            <thead>
              <tr>
                <th>Código</th>
                <th>Nombre</th>
                <th>Unidad</th>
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

<!-- Modal para conductor nuevo -->
<div class="modal fade" id="modalNuevoConductor" tabindex="-1" role="dialog">
  <div class="modal-dialog" role="document">
    <div class="modal-content">
      <div class="modal-header bg-success text-white">
        <h5 class="modal-title"><i class="fas fa-user-plus"></i> Nuevo Conductor</h5>
        <button type="button" class="close text-white" data-dismiss="modal">&times;</button>
      </div>
      <div class="modal-body">
        <div class="form-group">
          <label>Tipo Doc.</label>
          <select id="nc_tipo_doc" class="form-control form-control-sm">
            <option value="1">DNI</option>
            <option value="4">C.E.</option>
            <option value="6">RUC</option>
          </select>
        </div>
        <div class="form-group">
          <label>Nro. Documento</label>
          <div class="input-group input-group-sm">
            <input type="text" id="nc_nro_doc" class="form-control">
            <div class="input-group-append">
              <button type="button" class="btn btn-default" onclick="buscarDNI_Conductor()"><i class="fa fa-search"></i></button>
            </div>
          </div>
        </div>
        <div class="form-group">
          <label>Nombre Completo</label>
          <input type="text" id="nc_nombre" class="form-control form-control-sm">
        </div>
        <div class="form-group">
          <label>Licencia</label>
          <input type="text" id="nc_licencia" class="form-control form-control-sm">
        </div>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-secondary" data-dismiss="modal">Cancelar</button>
        <button type="button" class="btn btn-success" onclick="guardarConductor()">Guardar Conductor</button>
      </div>
    </div>
  </div>
</div>

<!-- Modal para transportista nuevo -->
<div class="modal fade" id="modalNuevoTransportista" tabindex="-1" role="dialog">
  <div class="modal-dialog" role="document">
    <div class="modal-content">
      <div class="modal-header bg-success text-white">
        <h5 class="modal-title"><i class="fas fa-truck"></i> Nuevo Transportista</h5>
        <button type="button" class="close text-white" data-dismiss="modal">&times;</button>
      </div>
      <div class="modal-body">
        <div class="form-group">
          <label>RUC</label>
          <div class="input-group input-group-sm">
            <input type="text" id="nt_ruc" class="form-control" maxlength="11" oninput="this.value = this.value.replace(/[^0-9]/g, '')">
            <div class="input-group-append">
              <button type="button" class="btn btn-default" onclick="buscarRUC_Transportista()"><i class="fa fa-search"></i> SUNAT</button>
            </div>
          </div>
        </div>
        <div class="form-group">
          <label>Razón Social</label>
          <input type="text" id="nt_razon_social" class="form-control form-control-sm">
        </div>
        <div class="form-group">
          <label>Registro MTC</label>
          <div class="input-group input-group-sm">
            <input type="text" id="nt_registro_mtc" class="form-control form-control-sm">
            <div class="input-group-append">
              <button type="button" class="btn btn-info" onclick="abrirConsultaMTC()" title="Consultar Registro MTC en el portal del MTC">
                <i class="fas fa-external-link-alt"></i> Ver MTC
              </button>
            </div>
          </div>
          <small class="form-text text-muted">Consulte su registro en el portal del MTC.</small>
        </div>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-secondary" data-dismiss="modal">Cancelar</button>
        <button type="button" class="btn btn-success" onclick="guardarTransportista()">Guardar Transportista</button>
      </div>
    </div>
  </div>
</div>

<!-- Loader -->
<div id="loader-overlay">
    <div class="spinner"></div>
    <div class="loader-text">Generando Guía de Remisión Remitente, espere por favor...</div>
</div>

<script>
var filaParaAgregar = null, esEdicion = false, filaActual = null, tipoDestinatario = 'destinatario';

$(document).ready(function() {
  cargarSeries();

  $('#modalidad').on('change', function() {
    let modalidad = $(this).val();
    if (modalidad === 'PRIVADO') {
      $('#transporte_privado').show();
      $('#transporte_publico').hide();
      $('#vehiculo_placa').prop('required', true);
      $('#select_conductor').prop('required', true);
      $('#transportista_ruc, #transportista_razon_social, #transportista_registro_mtc').prop('required', false);
    } else {
      $('#transporte_privado').hide();
      $('#transporte_publico').show();
      $('#vehiculo_placa').prop('required', false);
      $('#select_conductor').prop('required', false);
      $('#transportista_ruc, #transportista_razon_social, #transportista_registro_mtc').prop('required', true);
    }
  });
  $('#modalidad').trigger('change');

  // Manejo de Motivo de Traslado y Documento Relacionado
   $('#motivo').on('change', function() {
    let motivo = $(this).val();

    // Si es Venta (01) o Venta sujeta a confirmación del comprador (14 en tu BD)
    if (motivo === '01' || motivo === '14') {
      $('#doc_ref_tipo, #doc_ref_serie, #doc_ref_numero').prop('disabled', false);
      $('#barra_buscar_producto').hide();
      $('#th_btn_mas').hide();

      if (motivo === '14') {
        // Forzar PROFORMA (10) y bloquear el select para que solo busque proforma
        $('#doc_ref_tipo').val('10').prop('disabled', true);
      } else {
        // Venta normal (01): permitir Factura o Boleta
        $('#doc_ref_tipo').prop('disabled', false);
        $('#doc_ref_tipo option[value="10"]').hide(); // ocultar proforma en venta normal
        if ($('#doc_ref_tipo').val() === '10' || $('#doc_ref_tipo').val() === '') {
          $('#doc_ref_tipo').val('01');
        }
      }
    } else {
      // Otros motivos: deshabilitar y limpiar
      $('#doc_ref_tipo, #doc_ref_serie, #doc_ref_numero').prop('disabled', true).val('');
      $('#doc_ref_tipo option[value="10"]').show();
      $('#barra_buscar_producto').show();
      $('#th_btn_mas').show();
    }
  });

  // Select2 para ubigeo
  $('.select2-ubigeo').select2({
    ajax: {
        url: '/allmex/ApiFacturacion/controlador/controlador.php',
        type: 'POST',
        dataType: 'json',
        delay: 250,
        data: function(params) { return { accion: 'BUSCAR_UBIGEO', term: params.term }; },
        processResults: function(data) {
            return {
                results: data.items.map(function(item) {
                    return { id: item.ubigeo, text: item.distrito + ' - ' + item.provincia + ' - ' + item.departamento };
                })
            };
        },
        cache: true
    },
    minimumInputLength: 2,
    placeholder: 'Escriba al menos 2 letras del distrito...'
  });
  $('.select2-ubigeo').on('change', function() {
    var ubigeo = $(this).val();
    var hiddenField = $(this).siblings('input[type="hidden"]');
    if (hiddenField.length) { hiddenField.val(ubigeo); }
  });

  // Select2 Conductores
  $('.select2-conductor').select2({
    ajax: {
        url: '/allmex/ApiFacturacion/controlador/controlador.php',
        type: 'POST',
        dataType: 'json',
        delay: 250,
        cache: false,
        data: function(params) {
            return { 
                accion: 'LISTAR_CONDUCTORES', 
                filtro: params.term 
            };
        },
        processResults: function(data) {
            if (!data || !data.items) {
                return { results: [] };
            }
            return { 
                results: data.items 
            };
        },
        error: function(xhr, status, error) {
            if (status !== 'abort') {
                console.error("Error en AJAX Select2 Conductores:", status, error);
            }
        }
    },
    minimumInputLength: 2,
    placeholder: 'Escriba DNI o Nombre del conductor...',
    language: {
        inputTooShort: function() { return "Ingrese al menos 2 caracteres"; },
        noResults: function() { return "No se encontraron resultados"; },
        searching: function() { return "Buscando..."; }
    }
  });

  $('.select2-conductor').on('select2:select', function(e) {
    let data = e.params.data;
    $('#conductor_tipo_doc').val(data.tipo_doc);
    $('#conductor_nro_doc').val(data.nro_doc);
    $('#conductor_nombre').val(data.nombre);
    $('#conductor_licencia').val(data.licencia);
    $('#conductor_nombre_visible').val(data.nombre);
    $('#conductor_licencia_visible').val(data.licencia);
  });

  // Select2 Transportistas
  $('.select2-transportista').select2({
    ajax: {
        url: '/allmex/ApiFacturacion/controlador/controlador_transportista.php',
        type: 'POST',
        dataType: 'json',
        delay: 250,
        data: function(params) { return { accion: 'LISTAR_TRANSPORTISTA', filtro: params.term }; },
        processResults: function(data) {
            return {
                results: data.data.map(function(t) {
                    return { id: t.ruc, text: t.ruc + ' - ' + t.razon_social, razon_social: t.razon_social, registro_mtc: t.registro_mtc };
                })
            };
        }
    },
    minimumInputLength: 2,
    placeholder: 'Escriba RUC o Razón Social...'
  });

  $('.select2-transportista').on('select2:select', function(e) {
    let data = e.params.data;
    $('#transportista_ruc').val(data.id);
    $('#transportista_razon_social').val(data.razon_social);
    $('#transportista_registro_mtc').val(data.registro_mtc || '');
    $('#transportista_razon_social_visible').val(data.razon_social);
    $('#transportista_registro_mtc_visible').val(data.registro_mtc || '');
  });
});

// Cargar series
function cargarSeries() {
    $.ajax({
        url: '/allmex/ApiFacturacion/controlador/controlador.php',
        method: 'POST',
        data: { accion: 'LISTAR_SERIES', tipocomp: '09' },
        success: function(response) {
            try {
                let json = JSON.parse(response);
                if (json.error) { alert('Error al cargar series: ' + json.error); return; }
                if (json.aviso) { alert(json.aviso); }
                let options = '';
                if (json.series && json.series.length > 0) {
                    json.series.forEach(s => { options += `<option value="${s.serie}">${s.serie}</option>`; });
                } else {
                    options = '<option value="">No hay series</option>';
                }
                $('#serie').html(options);
            } catch(e) { alert('Error al cargar series. Revise la consola.'); }
        }
    });
}

function obtenerCorrelativo() {
    let serie = $('#serie').val();
    $.ajax({
        url: '/allmex/ApiFacturacion/controlador/controlador.php',
        method: 'POST',
        data: { accion: 'OBTENER_CORRELATIVO_GUIA', serie: serie },
        success: function(correlativo) { $('#correlativo').val(correlativo); }
    });
}

function consultarAPIExterna(tipo, numero) {
    return new Promise((resolve, reject) => {
        let data = {};
        if (tipo == '1') data = { accion: 'CONSULTA_DNI', dni: numero };
        else if (tipo == '6') data = { accion: 'CONSULTA_RUC', ruc: numero };
        else if (tipo == '4') data = { accion: 'CONSULTA_CE', ce: numero };
        else { reject('Tipo no soportado'); return; }

        $.ajax({
            method: 'POST',
            url: '/allmex/ApiFacturacion/consulta_api.php',
            data: data,
            dataType: 'json'
        }).done(function(resp) {
            if (resp.success === true && resp.data) resolve(resp.data);
            else reject(resp.message || resp.error || 'Documento no encontrado');
        }).fail(function() { reject('Error de conexión con la API'); });
    });
}

function buscarClienteUnificado(tipo) {
    tipoDestinatario = tipo || 'destinatario';
    let nrodoc = $('#nrodoc_destinatario').val().trim();
    let tipodoc = $('#tipodoc_destinatario').val();
    if (nrodoc === '') { $('#cliente_info_msg').html('<span class="text-warning">Ingrese un número de documento.</span>'); return; }
    $('#cliente_info_msg').html('<i class="fas fa-spinner fa-spin"></i> Buscando cliente...');
    $.ajax({
        url: '/allmex/ApiFacturacion/controlador/controlador.php',
        method: 'POST',
        data: { accion: 'BUSCAR_CLIENTE_COMPLETO', nrodoc: nrodoc, tipodoc: tipodoc },
        dataType: 'json',
        success: function(resp) {
            if (resp && resp.existe) {
                $('#razon_social_destinatario').val(resp.razon_social || '');
                $('#direccion_destinatario').val(resp.direccion || '');
                $('#cliente_info_msg').html('<span class="text-success"><i class="fas fa-check-circle"></i> Cliente encontrado en BD.</span>');
            } else {
                $('#cliente_info_msg').html('<i class="fas fa-spinner fa-spin"></i> Consultando API externa...');
                consultarAPIExterna(tipodoc, nrodoc).then(data => {
                    if (tipodoc == '1') {
                        let nombreCompleto = (data.nombres || '') + ' ' + (data.apellido_paterno || '') + ' ' + (data.apellido_materno || '');
                        $('#razon_social_destinatario').val(nombreCompleto.trim());
                        $('#direccion_destinatario').val(data.direccion || '');
                    } else if (tipodoc == '6') {
                        $('#razon_social_destinatario').val(data.nombre_o_razon_social || data.razon_social || '');
                        $('#direccion_destinatario').val(data.direccion || '');
                    } else if (tipodoc == '4') {
                        let nombreCompleto = (data.nombres || '') + ' ' + (data.apellido_paternno || '') + ' ' + (data.apellido_maternno || '');
                        $('#razon_social_destinatario').val(nombreCompleto.trim());
                        $('#direccion_destinatario').val('');
                    }
                    $('#cliente_info_msg').html('<span class="text-info">Datos cargados desde la API.</span>');
                }).catch(error => {
                    $('#cliente_info_msg').html('<span class="text-warning">' + error + ' - Puede ingresarlo manualmente.</span>');
                });
            }
        },
        error: function() { $('#cliente_info_msg').html('<span class="text-danger">Error al buscar en BD.</span>'); }
    });
}

function abrirConsultaMTC() {
    window.open('https://www.mtc.gob.pe/tramitesenlinea/tweb_tLinea/tw_ConsultaDGTT/ntransporte_pasajeros.aspx', '_blank');
}

$('#buscarClienteModal').on('keyup', function() { buscarClientesModal(); });

function buscarClientesModal() {
    let filtro = $('#buscarClienteModal').val();
    $.ajax({
        url: '/allmex/ApiFacturacion/controlador/controlador.php',
        method: 'POST',
        data: { accion: 'BUSCAR_CLIENTE', filtro: filtro },
        success: function(response) {
            try {
                let clientes = JSON.parse(response);
                let html = '';
                clientes.forEach(c => {
                    let direccion = c.direccion || '';
                    html += `<tr>
                        <td>${c.tipodoc} ${c.nrodoc}</td>
                        <td>${c.razon_social}</td>
                        <td><button class="btn btn-primary btn-sm" onclick="seleccionarCliente('${c.tipodoc}', '${c.nrodoc}', '${c.razon_social}', '${direccion}')">Seleccionar</button></td>
                    </tr>`;
                });
                $('#resultadosClientes').html(html);
            } catch(e) { console.error('Error parseando JSON:', e, response); }
        }
    });
}

function seleccionarCliente(tipodoc, nrodoc, razon_social, direccion) {
    if (tipoDestinatario === 'destinatario') {
        $('#tipodoc_destinatario').val(tipodoc);
        $('#nrodoc_destinatario').val(nrodoc);
        $('#razon_social_destinatario').val(razon_social);
        $('#direccion_destinatario').val(direccion);
    }
    $('#modalClientes').modal('hide');
}

function buscarComprobanteReferencia() {
    let tipo = $('#doc_ref_tipo').val();
    let serie = $('#doc_ref_serie').val().trim();
    let numero = $('#doc_ref_numero').val().trim();
    if (!tipo || !serie || !numero) { alert('Complete tipo, serie y número del comprobante.'); return; }

    $.ajax({
        url: '/allmex/ApiFacturacion/controlador/controlador.php',
        method: 'POST',
        data: { accion: 'BUSCAR_COMPROBANTE_REFERENCIA_GUIA', tipo: tipo, serie: serie, numero: numero },
        success: function(response) {
            try {
                let data = JSON.parse(response);
                if (data.error) { alert(data.error); return; }

                $('#tipodoc_destinatario').val(data.cliente.tipodoc);
                $('#nrodoc_destinatario').val(data.cliente.nrodoc);
                $('#razon_social_destinatario').val(data.cliente.razon_social);
                var direccionCliente = data.cliente.direccion || '';
                $('#direccion_destinatario').val(direccionCliente);

                $('#detalle_body').empty();
                let omitidos = 0;

                data.detalle.forEach(item => {
                    if (item.codigo == 6 || item.codigo === '6' || item.unidad === 'ZZ') {
                        omitidos++;
                        return;
                    }
                    let fila = crearFilaProductoGuia(item.codigo, item.producto_nombre, item.cantidad, item.unidad);
                    $('#detalle_body').append(fila);
                });

                if (omitidos > 0) {
                    alert('⚠️ Se omitieron ' + omitidos + ' producto(s) de tipo servicio porque las guías de remisión solo transportan bienes físicos.');
                }

                calcularPesoTotal();

                var ubigeoPartida = '150101';
                var textoPartida = 'LIMA - LIMA - LIMA';
                var selectPartida = $('#distrito_partida');
                var optionPartida = new Option(textoPartida, ubigeoPartida, true, true);
                selectPartida.append(optionPartida).trigger('change');
                $('#ubigeo_partida').val(ubigeoPartida);
                $('#direccion_partida').val('MZA. K2 LOTE. 4 VALLE SHARON - LIMA LIMA SAN JUAN DE LURIGANCHO');

                $('#direccion_llegada').val(direccionCliente);

                bloquearDetalleBienes();

            } catch(e) {
                console.error('Error parseando JSON:', e, response);
                alert('Error al procesar la respuesta del servidor.');
            }
        },
        error: function(xhr, status, error) { alert('Error en la búsqueda del comprobante.'); }
    });
}

function abrirModalProductos() {
    $('#buscarProductoModal').val('').trigger('keyup');
    $('#modalProductos').modal('show');
}

$('#buscarProductoModal').on('keyup', function() {
    let filtro = $(this).val();
    $.ajax({
        url: '/allmex/ApiFacturacion/controlador/controlador.php',
        method: 'POST',
        data: { accion: 'BUSCAR_PRODUCTOS_ACTIVOS', filtro: filtro },
        success: function(response) {
            try {
                let productos = JSON.parse(response);
                let html = '';
                productos.forEach(p => {
                    if (p.codigo == 6 || p.codigo === '6' || p.unidad === 'ZZ') return;
                    html += `<tr>
                        <td>${p.codigo}</td>
                        <td>${p.nombre}</td>
                        <td>${p.unidad}</td>
                        <td><button class="btn btn-primary btn-sm" onclick="seleccionarProducto('${p.codigo}', '${p.nombre}', '${p.unidad}')">Seleccionar</button></td>
                    </tr>`;
                });
                $('#resultadosProductos').html(html);
            } catch(e) { console.error('Error parseando JSON:', e, response); }
        }
    });
});

function seleccionarProducto(codigo, nombre, unidad) {
    let nuevaFila = crearFilaProductoGuia(codigo, nombre, 1, unidad);
    $('#detalle_body').append(nuevaFila);
    $('#modalProductos').modal('hide');
    calcularPesoTotal();
    bloquearDetalleBienes();
}

function crearFilaProductoGuia(codigo, nombre, cantidad, unidad) {
    return `<tr>
        <td><input type="hidden" name="producto_codigo[]" value="${codigo}">${codigo}</td>
        <td><input type="text" name="producto_desc[]" class="form-control form-control-sm" value="${nombre}" readonly></td>
        <td><input type="number" name="producto_cantidad[]" class="form-control form-control-sm producto-cantidad" value="${cantidad}" step="0.01" min="0" onchange="calcularPesoTotal()"></td>
        <td>
            <select name="producto_unidad[]" class="form-control form-control-sm producto-unidad">
                <option value="NIU" ${unidad=='NIU'?'selected':''}>NIU - Unidad</option>
                <option value="KGM" ${unidad=='KGM'?'selected':''}>KGM - Kilogramo</option>
                <option value="TNE" ${unidad=='TNE'?'selected':''}>TNE - Tonelada</option>
            </select>
        </td>
        <td><button type="button" class="btn btn-danger btn-sm" onclick="eliminarFila(this)">-</button></td>
    </tr>`;
}

function agregarFilaVacia() {
    let filaVacia = `<tr>
        <td><input type="hidden" name="producto_codigo[]" value=""> <span class="text-muted">(seleccione producto)</span></td>
        <td><input type="text" name="producto_desc[]" class="form-control form-control-sm" readonly></td>
        <td><input type="number" name="producto_cantidad[]" class="form-control form-control-sm producto-cantidad" value="1" step="0.01" min="0" onchange="calcularPesoTotal()"></td>
        <td>
            <select name="producto_unidad[]" class="form-control form-control-sm producto-unidad">
                <option value="NIU">NIU - Unidad</option>
                <option value="KGM">KGM - Kilogramo</option>
                <option value="TNE">TNE - Tonelada</option>
            </select>
        </td>
        <td><button type="button" class="btn btn-danger btn-sm" onclick="eliminarFila(this)">-</button></td>
    </tr>`;
    $('#detalle_body').append(filaVacia);
}

function eliminarFila(btn) {
    $(btn).closest('tr').remove();
    calcularPesoTotal();
}

function calcularPesoTotal() {
    let total = 0;
    $('.producto-cantidad').each(function() { total += parseFloat($(this).val()) || 0; });
    $('#peso_calculado').text(total.toFixed(2));
}

function bloquearDetalleBienes() {
    $('#barra_buscar_producto').hide();
    $('#th_btn_mas').hide();
    $('#detalle_body tr').each(function() {
        $(this).find('input[name="producto_cantidad[]"], select[name="producto_unidad[]"]').prop('disabled', true).css('background-color', '#e9ecef');
    });
}

function Cancelar() {
    if (confirm('¿Está seguro de cancelar?')) { AbrirGuias(); }
}

// ==============================================================
// NUEVAS FUNCIONES: CONDUCTOR Y TRANSPORTISTA
// ==============================================================

function abrirNuevoConductor() {
    $('#nc_tipo_doc').val('1');
    $('#nc_nro_doc').val('');
    $('#nc_nombre').val('');
    $('#nc_licencia').val('');
    $('#modalNuevoConductor').modal('show');
}

function buscarDNI_Conductor() {
    let tipo = $('#nc_tipo_doc').val();
    let num = $('#nc_nro_doc').val().trim();
    if (num.length < 8) { alert('Ingrese un documento válido'); return; }

    consultarAPIExterna(tipo, num).then(data => {
        let nombre = '';
        if (tipo == '1') {
            nombre = (data.nombres || '') + ' ' + (data.apellido_paterno || '') + ' ' + (data.apellido_materno || '');
        } else if (tipo == '6') {
            nombre = data.nombre_o_razon_social || data.razon_social || '';
        }
        $('#nc_nombre').val(nombre.trim());
    }).catch(err => {
        alert('No se encontraron datos: ' + err);
    });
}

function guardarConductor() {
    let tipo = $('#nc_tipo_doc').val();
    let num = $('#nc_nro_doc').val().trim();
    let nombre = $('#nc_nombre').val().trim();
    let licencia = $('#nc_licencia').val().trim();

    if (!num || !nombre) { alert('Complete los campos obligatorios'); return; }

    $.ajax({
        url: '/allmex/ApiFacturacion/controlador/controlador.php',
        method: 'POST',
        data: { accion: 'GUARDAR_CONDUCTOR', tipo_doc: tipo, nro_doc: num, nombre: nombre, licencia: licencia },
        dataType: 'json',
        success: function(data) {
            if (data.success === false) {
                alert('⚠️ ' + data.error);
                return;
            }
            if (data.success === true) {
                alert('✅ Conductor guardado correctamente');
                $('#modalNuevoConductor').modal('hide');
                recargarSelectConductores(num);
            }
        },
        error: function(xhr, status, errorThrown) {
            console.error("Error HTTP:", xhr.status);
            console.error("Respuesta cruda:", xhr.responseText);
            alert('❌ Error de conexión con el servidor. Status: ' + xhr.status);
        }
    });
}

function recargarSelectConductores(nro_doc) {
    $('#select_conductor').val(null).trigger('change');
    
    $.ajax({
        url: '/allmex/ApiFacturacion/controlador/controlador.php',
        method: 'POST',
        data: { accion: 'LISTAR_CONDUCTORES', filtro: nro_doc },
        dataType: 'json',
        success: function(data) {
            if (data.items && data.items.length > 0) {
                let item = data.items.find(i => i.nro_doc === nro_doc);
                if (item) {
                    let option = new Option(item.text, item.id, true, true);
                    $('#select_conductor').append(option).trigger('change');
                    
                    $('#conductor_tipo_doc').val(item.tipo_doc);
                    $('#conductor_nro_doc').val(item.nro_doc);
                    $('#conductor_nombre').val(item.nombre);
                    $('#conductor_licencia').val(item.licencia);
                    $('#conductor_nombre_visible').val(item.nombre);
                    $('#conductor_licencia_visible').val(item.licencia);
                    
                    $('#select_conductor').trigger({
                        type: 'select2:select',
                        params: { data: item }
                    });
                }
            }
        }
    });
}

function abrirNuevoTransportista() {
    $('#nt_ruc').val('');
    $('#nt_razon_social').val('');
    $('#nt_registro_mtc').val('');
    $('#modalNuevoTransportista').modal('show');
}

function buscarRUC_Transportista() {
    let ruc = $('#nt_ruc').val().trim();
    if (ruc.length !== 11) { alert('El RUC debe tener 11 dígitos'); return; }
    consultarAPIExterna('6', ruc).then(data => {
        let razon = data.nombre_o_razon_social || data.razon_social || '';
        if (razon) {
            $('#nt_razon_social').val(razon);
        } else {
            alert('SUNAT no devolvió la razón social.');
        }
    }).catch(err => { alert('Error al consultar SUNAT: ' + err); });
}

function guardarTransportista() {
    let ruc = $('#nt_ruc').val().trim();
    let razon = $('#nt_razon_social').val().trim();
    let mtc = $('#nt_registro_mtc').val().trim();

    if (!ruc || !razon) { alert('Complete RUC y Razón Social'); return; }

    $.ajax({
        url: '/allmex/ApiFacturacion/controlador/controlador_transportista.php',
        method: 'POST',
        data: { accion: 'GUARDAR_TRANSPORTISTA', id: 0, ruc: ruc, razon_social: razon, registro_mtc: mtc },
        success: function(resp) {
            try {
                let data = JSON.parse(resp);
                if (data.success) {
                    alert('Transportista guardado correctamente');
                    $('#modalNuevoTransportista').modal('hide');
                    recargarSelectTransportista(ruc);
                } else {
                    alert('Error: ' + (data.error || 'Desconocido'));
                }
            } catch(e) { alert('Error de respuesta'); }
        },
        error: function() { alert('Error de conexión'); }
    });
}

function recargarSelectTransportista(ruc) {
    $('#select_transportista').val(null).trigger('change');
    $.ajax({
        url: '/allmex/ApiFacturacion/controlador/controlador_transportista.php',
        method: 'POST',
        data: { accion: 'LISTAR_TRANSPORTISTA', filtro: ruc },
        dataType: 'json',
        success: function(response) {
            let transportistas = response.data || [];
            let item = transportistas.find(t => t.ruc === ruc);
            if (item) {
                let option = new Option(item.ruc + ' - ' + item.razon_social, item.ruc, true, true);
                $('#select_transportista').append(option).trigger('change');
                $('#transportista_ruc').val(item.ruc);
                $('#transportista_razon_social').val(item.razon_social);
                $('#transportista_registro_mtc').val(item.registro_mtc || '');
                $('#transportista_razon_social_visible').val(item.razon_social);
                $('#transportista_registro_mtc_visible').val(item.registro_mtc || '');
            }
        }
    });
}

// Envío del formulario
$('#frmGuia').on('submit', function(e) {
    e.preventDefault();

    if ($('#detalle_body tr').length === 0) { alert('Debe agregar al menos un producto.'); return; }

    var modalidad = $('#modalidad').val();
    if (modalidad === 'PUBLICO') {
        if (!$('#transportista_ruc').val()) { alert('Debe seleccionar un transportista.'); return; }
    } else {
        if (!$('#conductor_nombre').val() || !$('#conductor_nro_doc').val() || !$('#vehiculo_placa').val()) {
            alert('Debe completar la placa y seleccionar un conductor.');
            return;
        }
    }

    $('#loader-overlay').fadeIn(200);
    let $btnGuardar = $('button[type="submit"]');
    let textoOriginal = $btnGuardar.html();
    $btnGuardar.prop('disabled', true).html('<i class="fa fa-spinner fa-spin"></i> Guardando...');

    // Habilitar temporalmente campos deshabilitados (detalle y doc_ref) para que serialize() los incluya
    let docRefDisabled = $('#doc_ref_tipo').prop('disabled');
    if (docRefDisabled) $('#doc_ref_tipo').prop('disabled', false);
    
    let inputsBloqueados = $('#detalle_body').find(':disabled');
    inputsBloqueados.prop('disabled', false);
    
    let formData = $(this).serialize();
    
    // Restaurar estado deshabilitado
    inputsBloqueados.prop('disabled', true);
    if (docRefDisabled) $('#doc_ref_tipo').prop('disabled', true);

    $.ajax({
        url: $(this).attr('action'),
        type: 'POST',
        data: formData,
        success: function(response) {
            let lines = response.split('\n');
            let okLine = null;
            for (let i = lines.length - 1; i >= 0; i--) {
                if (lines[i].trim().startsWith('ok|')) { okLine = lines[i].trim(); break; }
            }
            if (okLine) {
                let partes = okLine.split('|');
                if (partes[0] === 'ok') {
                    alert('Guía guardada correctamente');
                    AbrirGuias();
                } else {
                    alert('Error al guardar: ' + response);
                }
            } else {
                alert('Error al guardar: ' + response);
            }
        },
        error: function(xhr, status, error) { alert('Error en la petición: ' + error); },
        complete: function() {
            $('#loader-overlay').fadeOut(200);
            $btnGuardar.prop('disabled', false).html(textoOriginal);
        }
    });
});
</script>