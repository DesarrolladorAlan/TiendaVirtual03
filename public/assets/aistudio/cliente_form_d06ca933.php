<?php
require_once __DIR__ . '/../ApiFacturacion/ado/clsCliente.php';
require_once __DIR__ . '/../ApiFacturacion/ado/clsCompartido.php';

$objCliente = new clsCliente();
$objCompartido = new clsCompartido();

$id = isset($_GET['id']) ? intval($_GET['id']) : null;
$cliente = $id ? $objCliente->obtenerCliente($id) : null;

// Obtener catálogo de tipos de documento desde la BD
$documentos = $objCompartido->listarTipoDocumento();
?>

<section class="content">
  <div class="container-fluid">
    <div class="card card-primary">
      <div class="card-header">
        <h3 class="card-title"><?= $id ? 'Editar Cliente' : 'Nuevo Cliente' ?></h3>
      </div>
      <form id="frmCliente" method="post" action="/allmex/ApiFacturacion/controlador/controlador.php">
        <input type="hidden" name="accion" value="<?= $id ? 'ACTUALIZAR_CLIENTE' : 'GUARDAR_CLIENTE' ?>">
        <?php if ($id): ?>
          <input type="hidden" name="id" value="<?= $id ?>">
        <?php endif; ?>

        <div class="card-body">
          <!-- Fila 1: Tipo Documento y Número Documento con botones -->
          <div class="row">
            <div class="col-md-6">
              <div class="form-group">
                <label>Tipo Documento</label>
                <select class="form-control" name="tipodoc" id="tipodoc" required>
                  <?php 
                  // Recorremos el catálogo de documentos desde BD
                  while ($doc = $documentos->fetch(PDO::FETCH_NAMED)): 
                      $selected = '';
                      if (isset($cliente['tipodoc']) && (string)$cliente['tipodoc'] === (string)$doc['codigo']) {
                          $selected = 'selected';
                      }
                  ?>
                    <option value="<?= htmlspecialchars($doc['codigo']) ?>" <?= $selected ?>>
                      <?= htmlspecialchars($doc['descripcion']) ?>
                    </option>
                  <?php endwhile; ?>
                </select>
              </div>
            </div>
            <div class="col-md-6">
              <div class="form-group">
                <label>Número Documento</label>
                <div class="input-group">
                  <input type="text" class="form-control" name="nrodoc" id="nrodoc" value="<?= htmlspecialchars($cliente['nrodoc'] ?? '') ?>" required>
                  <div class="input-group-append">
                    <button type="button" class="btn btn-default" onclick="buscarClienteLocal()" title="Buscar cliente en BD">
                      <i class="fa fa-search"></i>
                    </button>
                    <button type="button" class="btn btn-default" onclick="ObtenerDatosEmpresa()" title="Consultar API externa">
                      <i class="fa fa-globe"></i>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <!-- Fila 2: Razón Social -->
          <div class="row">
            <div class="col-md-12">
              <div class="form-group">
                <label>Razón Social / Nombre</label>
                <input type="text" class="form-control" name="razon_social" id="razon_social" value="<?= htmlspecialchars($cliente['razon_social'] ?? '') ?>" required>
              </div>
            </div>
          </div>
          <!-- Fila 3: Dirección -->
          <div class="row">
            <div class="col-md-12">
              <div class="form-group">
                <label>Dirección</label>
                <input type="text" class="form-control" name="direccion" id="direccion" value="<?= htmlspecialchars($cliente['direccion'] ?? '') ?>">
              </div>
            </div>
          </div>
          <!-- Fila 4: Teléfono y Email -->
          <div class="row">
            <div class="col-md-6">
              <div class="form-group">
                <label>Teléfono</label>
                <input type="text" class="form-control" name="telefono" value="<?= htmlspecialchars($cliente['telefono'] ?? '') ?>">
              </div>
            </div>
            <div class="col-md-6">
              <div class="form-group">
                <label>Email</label>
                <input type="email" class="form-control" name="email" value="<?= htmlspecialchars($cliente['email'] ?? '') ?>">
              </div>
            </div>
          </div>
        </div>

        <div class="card-footer">
          <button type="submit" class="btn btn-primary"><i class="fas fa-save"></i> Guardar</button>
          <button type="button" class="btn btn-default" onclick="AbrirClientes()">Cancelar</button>
        </div>
      </form>
    </div>
  </div>
</section>

<script>
// Ajustar validación según el tipo de documento
$('#tipodoc').on('change', function() {
    let tipo = $(this).val();
    if (tipo === '0') { // Sin Documento
        $('#nrodoc').prop('required', false);
    } else {
        $('#nrodoc').prop('required', true);
    }
});
$('#tipodoc').trigger('change');

// Función para buscar cliente en BD local
function buscarClienteLocal() {
    let tipodoc = $('#tipodoc').val();
    let nrodoc = $('#nrodoc').val().trim();
    if (!nrodoc) {
        alert('Ingrese número de documento');
        return;
    }
    $.ajax({
        url: '/allmex/ApiFacturacion/controlador/controlador.php',
        method: 'POST',
        data: { accion: 'BUSCAR_CLIENTE', filtro: nrodoc },
        success: function(response) {
            try {
                let clientes = JSON.parse(response);
                if (clientes.length === 0) {
                    alert('No se encontró cliente con ese documento');
                    return;
                }
                // Buscar coincidencia exacta de documento si hay varias
                let c = clientes.find(x => x.nrodoc === nrodoc) || clientes[0];
                $('#tipodoc').val(c.tipodoc).trigger('change');
                $('#nrodoc').val(c.nrodoc);
                $('#razon_social').val(c.razon_social);
                $('#direccion').val(c.direccion || '');
                $('#telefono').val(c.telefono || '');
                $('#email').val(c.email || '');
                alert('Cliente encontrado. Datos cargados.');
            } catch(e) {
                console.error('Error parseando JSON:', e);
                alert('Error al buscar cliente');
            }
        },
        error: function() { alert('Error en la petición'); }
    });
}

// Consulta API externa (RUC o DNI)
function ObtenerDatosEmpresa() {
    let tipodoc = $("#tipodoc").val();
    if (tipodoc == 1) {
        ObtenerDatosDni();
    } else if (tipodoc == 6) {
        ObtenerDatosRuc();
    } else {
        alert('Solo se puede consultar RUC (6) o DNI (1) en la API externa.');
    }
}

function ObtenerDatosDni() {
    let dni = $("#nrodoc").val().trim();
    if (!dni) { alert('Ingrese DNI'); return; }
    $.ajax({
        method: "POST",
        url: '/allmex/ApiFacturacion/controlador/controlador.php',
        data: { "accion": "CONSULTA_DNI", "dni": dni }
    }).done(function(text) {
        try {
            let json = JSON.parse(text);
            if (json.result) {
                $('#razon_social').val(json.result.Nombre + ' ' + json.result.Paterno + ' ' + json.result.Materno);
                $('#direccion').val('');
            } else {
                alert('No se encontraron datos del DNI');
            }
        } catch(e) {
            alert('Error al procesar la respuesta');
        }
    }).fail(function() {
        alert('Error en la consulta del DNI');
    });
}

function ObtenerDatosRuc() {
    let ruc = $("#nrodoc").val().trim();
    if (!ruc) { alert('Ingrese RUC'); return; }
    $.ajax({
        method: "POST",
        url: '/allmex/ApiFacturacion/controlador/controlador.php',
        data: { "accion": "CONSULTA_RUC", "ruc": ruc }
    }).done(function(jsonx) {
        try {
            let json = JSON.parse(jsonx);
            if (json.result) {
                $('#razon_social').val(json.result.razon_social);
                $('#direccion').val('');
            } else {
                alert('No se encontraron datos del RUC');
            }
        } catch(e) {
            alert('Error al procesar la respuesta');
        }
    }).fail(function() {
        alert('Error en la consulta del RUC');
    });
}

// Envío del formulario
$('#frmCliente').on('submit', function(e) {
    e.preventDefault();
    let tipodoc = $('#tipodoc').val();
    let nrodoc = $('#nrodoc').val().trim();
    
    // Validación: si no es "Sin Documento" (0), exigir número
    if (tipodoc !== '0' && nrodoc === '') {
        alert('El número de documento es obligatorio para este tipo.');
        return;
    }
    
    var formData = $(this).serialize();
    $.ajax({
        url: $(this).attr('action'),
        type: 'POST',
        data: formData,
        success: function(response) {
            if (response.trim() === 'ok') {
                alert('Cliente guardado correctamente');
                AbrirClientes();
            } else {
                alert('Error: ' + response);
            }
        }
    });
});
</script>