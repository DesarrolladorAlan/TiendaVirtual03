<?php
// kardex.php - Control de inventario por producto y local
if (session_status() === PHP_SESSION_NONE) { session_start(); }
require_once __DIR__ . '/../ApiFacturacion/ado/clsCompartido.php';
require_once __DIR__ . '/../ApiFacturacion/ado/clsProducto.php';
require_once __DIR__ . '/../ApiFacturacion/ado/clsLocal.php';
$objLocalK = new clsLocal();
$esAdminK = ($_SESSION['rol'] ?? '') === 'admin';
$localesK = $esAdminK ? $objLocalK->listar(true) : [];
$miLocalK = (!$esAdminK && ($idl = $objLocalK->localDeUsuario($_SESSION['usuario_id'] ?? 0))) ? $objLocalK->obtener($idl) : null;
?>

<style>
    .kardex-search-row { display: flex; flex-wrap: wrap; gap: 20px; margin-bottom: 20px; align-items: flex-end; }
    .search-group { flex: 1; min-width: 250px; }
    .search-group label { display: block; margin-bottom: 5px; font-weight: 500; }
    .search-input-group { display: flex; gap: 10px; }
    .search-input-group input { flex: 1; }
    .search-input-group button { white-space: nowrap; }
    @media (max-width: 768px) { .kardex-search-row { flex-direction: column; align-items: stretch; } .search-group { width: 100%; } }
    .table-responsive { overflow-x: auto; }
    .card-kardex { margin-bottom: 25px; }
    .table-success { background-color: #d4edda !important; }
    .table-info { background-color: #d1ecf1 !important; }
</style>

<section class="content">
    <div class="container-fluid">
        <div class="card card-primary">
            <div class="card-header">
                <h3 class="card-title"><i class="fas fa-chart-line"></i> Kardex de Productos</h3>
                <div class="card-tools">
                    <small class="text-white"><i class="fas fa-info-circle"></i> Kardex completo (Compras, Ventas y Traslados)</small>
                </div>
            </div>
            <div class="card-body">
                <div class="kardex-search-row">
                    <div class="search-group">
                        <label>Buscar por código</label>
                        <div class="search-input-group">
                            <input type="text" id="buscar_producto" class="form-control" placeholder="Código...">
                            <button class="btn btn-primary" id="btnBuscarProducto"><i class="fas fa-search"></i> Buscar</button>
                        </div>
                        <div id="sugerencias_producto" class="list-group mt-1" style="position: absolute; z-index: 1000; width: auto; min-width: 200px;"></div>
                    </div>
                    <div class="search-group">
                        <label>Local</label>
                        <?php if ($esAdminK): ?>
                            <select id="kardex_local" class="form-control">
                                <option value="0">Todos los locales</option>
                                <?php foreach ($localesK as $lk): ?>
                                    <option value="<?= (int)$lk['id'] ?>"><?= htmlspecialchars($lk['nombre']) ?></option>
                                <?php endforeach; ?>
                            </select>
                        <?php else: ?>
                            <input type="text" class="form-control" value="<?= htmlspecialchars($miLocalK['nombre'] ?? 'Su local') ?>" readonly>
                        <?php endif; ?>
                    </div>
                </div>
                <hr>
                <div id="resultados_kardex">
                    <div class="alert alert-info text-center">Seleccione un producto para ver su historial de movimientos.</div>
                </div>
            </div>
        </div>
    </div>
</section>

<script>
function escapeHtml(str) {
    if (str === undefined || str === null) return '';
    str = String(str);
    return str.replace(/[&<>]/g, function(m) {
        if (m === '&') return '&amp;';
        if (m === '<') return '&lt;';
        if (m === '>') return '&gt;';
        return m;
    }).replace(/'/g, '&#39;').replace(/"/g, '&quot;');
}

// ---- Unidades de medida ----
var ETIQUETAS_UNIDAD = { NIU: 'Unidad', BX: 'Caja', DZN: 'Docena', KG: 'Kilogramo', ZZ: 'Servicio' };
var ABREV_UNIDAD = { NIU: 'Unid.', KG: 'Kg', ZZ: 'Serv.' };

function fmtNum(n) { return Math.round((parseFloat(n) || 0) * 100) / 100; }

function presentacion(p) {
    var f = parseInt(p.cantidad_presentacion) || 1;
    var e = ETIQUETAS_UNIDAD[p.unidad] || p.unidad || 'Unidad';
    return f > 1 ? e + ' x' + f : e;
}

// Devolvemos la cantidad (ej. 50), la unidad (ej. Caja) y el factor (ej. 100) por separado
function getUnidadData(m) {
    var q = fmtNum(m.cantidad);
    var u = m.unidad || 'NIU';
    var nombre = ETIQUETAS_UNIDAD[u] || u;
    var plural = (u === 'BX' || u === 'DZN') && q !== 1 ? 's' : '';
    var factor = m.cantidad_presentacion || 1; // Si no viene, asumimos 1
    
    return {
        cantidad: q,
        unidad_nombre: nombre + plural,
        factor: factor
    };
}

function stockEnSuUnidad(stock, p) {
    stock = parseFloat(stock) || 0;
    var f = parseInt(p.cantidad_presentacion) || 1;
    if (f <= 1) return fmtNum(stock) + ' ' + (ABREV_UNIDAD[p.unidad] || ETIQUETAS_UNIDAD[p.unidad] || p.unidad || 'Unid.');
    var nombre = ETIQUETAS_UNIDAD[p.unidad] || p.unidad || 'Caja';
    var q = Math.trunc(stock / f);
    var r = fmtNum(stock - q * f);
    var txt = q + ' ' + nombre + (Math.abs(q) === 1 ? '' : 's');
    return r !== 0 ? txt + ' + ' + r + ' Unid.' : txt;
}

function mostrarResultadosKardex(datos) {
    let html = '';

    if (datos.producto && datos.producto.codigo && datos.producto.nombre) {
        html += `<div class="card card-info mb-3">
                    <div class="card-header">
                        <h4>Producto: ${escapeHtml(datos.producto.codigo)} - ${escapeHtml(datos.producto.nombre)}</h4>
                    </div>`;
        if (datos.producto.stock_actual !== undefined) {
            html += `<div class="card-body py-2">
                        Unidad de medida base: <strong>${escapeHtml(presentacion(datos.producto))}</strong>
                        &nbsp;|&nbsp; Stock actual total: <strong>${escapeHtml(stockEnSuUnidad(datos.producto.stock_actual, datos.producto))}</strong>
                        (${escapeHtml(fmtNum(datos.producto.stock_actual))} unidades base)
                     </div>`;
        }
        if (datos.local_nombre) {
            html += `<div class="card-body py-2 border-top">
                        Movimientos de: <strong>${escapeHtml(datos.local_nombre)}</strong>` +
                        (datos.stock_local !== null && datos.stock_local !== undefined
                            ? ` &nbsp;|&nbsp; Stock en este local: <strong>${escapeHtml(stockEnSuUnidad(datos.stock_local, datos.producto))}</strong> (${escapeHtml(fmtNum(datos.stock_local))} unidades base)`
                            : '') +
                     `</div>`;
        }
        html += `</div>`;
    }

    // ENTRADAS (Compras y Traslados recibidos)
    if (datos.entradas && datos.entradas.length) {
        html += `<div class="card card-kardex">
                    <div class="card-header bg-success text-white">
                        <h4><i class="fas fa-arrow-down"></i> ENTRADAS (Compras y Traslados recibidos)</h4>
                    </div>
                    <div class="card-body table-responsive">
                        <table class="table table-bordered table-striped text-center" style="font-size: 0.9rem;">
                            <thead>
                                <tr>
                                    <th>Fecha</th>
                                    <th>Comprobante</th>
                                    <th>Proveedor / Origen</th>
                                    <th>Cantidad</th>
                                    <th>Unidad de Medida</th>
                                    <th>Cant. x Unidad</th>
                                    <th>Cantidad Unitaria</th>
                                    <th>Precio Unit.</th>
                                </tr>
                            </thead>
                            <tbody>`;
        datos.entradas.forEach(e => {
            let esTraslado = e.tipo_movimiento === 'Traslado';
            let claseFila = esTraslado ? 'table-info' : '';
            let proveedor = esTraslado ? `<span class="badge badge-info">Traslado</span> ${escapeHtml(e.proveedor)}` : escapeHtml(e.proveedor);
            let ud = getUnidadData(e);

            html += `<tr class="${claseFila}">
                        <td>${escapeHtml(e.fecha_compra)}</td>
                        <td>${escapeHtml(e.tipocomp)} ${escapeHtml(e.serie)}-${escapeHtml(e.correlativo)}</td>
                        <td class="text-left">${proveedor}</td>
                        <td>${ud.cantidad}</td>
                        <td>${escapeHtml(ud.unidad_nombre)}</td>
                        <td>${ud.factor}</td>
                        <td><strong>${fmtNum(e.cantidad_base)}</strong></td>
                        <td>${e.precio_unitario === null || e.precio_unitario === undefined ? '—' : escapeHtml(e.precio_unitario)}</td>
                      </tr>`;
        });
        html += `</tbody></table></div></div>`;
    } else {
        html += `<div class="alert alert-warning">No se encontraron movimientos de entrada para este producto.</div>`;
    }

    // SALIDAS
    if (datos.salidas && datos.salidas.length) {
        html += `<div class="card card-kardex mt-4">
                    <div class="card-header bg-danger text-white">
                        <h4><i class="fas fa-arrow-up"></i> SALIDAS Y DEVOLUCIONES</h4>
                    </div>
                    <div class="card-body table-responsive">
                        <table class="table table-bordered table-striped text-center" style="font-size: 0.9rem;">
                            <thead>
                                <tr>
                                    <th>Fecha</th>
                                    <th>Comprobante</th>
                                    <th>Tipo</th>
                                    <th>Cliente / Destino</th>
                                    <th>Cantidad</th>
                                    <th>Unidad de Medida</th>
                                    <th>Cant. x Unidad</th>
                                    <th>Cantidad Unitaria</th>
                                    <th>Precio Unit.</th>
                                </tr>
                            </thead>
                            <tbody>`;
        datos.salidas.forEach(s => {
            let esNC = s.tipo_movimiento === 'Nota de Crédito';
            let esTraslado = s.tipo_movimiento === 'Traslado';
            let claseFila = esNC ? 'table-success' : (esTraslado ? 'table-info' : '');
            
            let tipoBadge = '';
            if (s.tipocomp === 'FACTURA') tipoBadge = '<span class="badge badge-primary">Factura</span>';
            else if (s.tipocomp === 'BOLETA') tipoBadge = '<span class="badge badge-info">Boleta</span>';
            else if (s.tipocomp === 'PROFORMA') tipoBadge = '<span class="badge badge-secondary">Proforma</span>';
            else if (s.tipocomp === 'TRASLADO') tipoBadge = '<span class="badge badge-warning">Traslado</span>';
            else if (s.tipocomp === 'NOTA DE CRÉDITO') tipoBadge = '<span class="badge badge-success">Nota de Crédito</span>';
            else tipoBadge = `<span class="badge badge-dark">${escapeHtml(s.tipocomp)}</span>`;

            let clienteODestino = esNC ? `<span class="text-success font-weight-bold">DEVOLUCIÓN:</span> ${escapeHtml(s.cliente)}` : escapeHtml(s.cliente);
            let ud = getUnidadData(s);

            html += `<tr class="${claseFila}">
                        <td>${escapeHtml(s.fecha_venta)}</td>
                        <td>${escapeHtml(s.tipocomp)} ${escapeHtml(s.serie)}-${escapeHtml(s.correlativo)}</td>
                        <td>${tipoBadge}</td>
                        <td class="text-left">${clienteODestino}</td>
                        <td>${ud.cantidad}</td>
                        <td>${escapeHtml(ud.unidad_nombre)}</td>
                        <td>${ud.factor}</td>
                        <td><strong>${fmtNum(s.cantidad_base)}</strong></td>
                        <td>${s.precio_unitario === null || s.precio_unitario === undefined ? '—' : escapeHtml(s.precio_unitario)}</td>
                      </tr>`;
        });
        html += `</tbody></table></div></div>`;
    } else {
        html += `<div class="alert alert-warning">No se encontraron movimientos de salida para este producto.</div>`;
    }

    if ((!datos.entradas || !datos.entradas.length) && (!datos.salidas || !datos.salidas.length)) {
        html = `<div class="alert alert-info">No se encontraron movimientos para el criterio ingresado.</div>`;
    }

    $('#resultados_kardex').html(html);
}

var ultimoCodigoKardex = null;

function cargarKardexProducto(codigo) {
    ultimoCodigoKardex = codigo;
    $('#resultados_kardex').html('<div class="text-center"><i class="fas fa-spinner fa-spin"></i> Calculando kardex y stock real...</div>');
    $.ajax({
        url: '/allmex/ApiFacturacion/controlador/controlador.php',
        method: 'POST',
        data: { accion: 'OBTENER_KARDEX_PRODUCTO', codigo: codigo, local_id: $('#kardex_local').val() || 0 },
        dataType: 'json',
        success: function(resp) {
            if (resp.error) $('#resultados_kardex').html(`<div class="alert alert-danger">Error: ${resp.error}</div>`);
            else mostrarResultadosKardex(resp);
        },
        error: function() {
            $('#resultados_kardex').html('<div class="alert alert-danger">Error de conexión al cargar los datos.</div>');
        }
    });
}

$(document).ready(function() {
    let timeoutId = null;
    $('#kardex_local').on('change', function() { if (ultimoCodigoKardex) { cargarKardexProducto(ultimoCodigoKardex); } });
    $('#buscar_producto').on('keyup', function() {
        let term = $(this).val().trim();
        if (term.length < 2) { $('#sugerencias_producto').html('').hide(); return; }
        clearTimeout(timeoutId);
        timeoutId = setTimeout(function() {
            $.ajax({
                url: '/allmex/ApiFacturacion/controlador/controlador.php',
                method: 'POST',
                data: { accion: 'BUSCAR_PRODUCTOS_SUGERENCIAS', term: term },
                dataType: 'json',
                success: function(resp) {
                    if (resp.data && resp.data.length) {
                        let html = '';
                        resp.data.forEach(p => {
                            html += `<a href="#" class="list-group-item list-group-item-action" data-codigo="${p.codigo}" data-nombre="${escapeHtml(p.nombre)}">
                                        <strong>${escapeHtml(p.codigo)}</strong> - ${escapeHtml(p.nombre)}
                                     </a>`;
                        });
                        $('#sugerencias_producto').html(html).show();
                    } else { $('#sugerencias_producto').html('').hide(); }
                }
            });
        }, 300);
    });
    $(document).on('click', '#sugerencias_producto a', function(e) {
        e.preventDefault();
        let codigo = $(this).data('codigo');
        let nombre = $(this).data('nombre');
        $('#buscar_producto').val(codigo + ' - ' + nombre);
        $('#sugerencias_producto').html('').hide();
        cargarKardexProducto(codigo);
    });
    $('#btnBuscarProducto').click(function() {
        let texto = $('#buscar_producto').val().trim();
        if (texto === '') { alert('Ingrese código de producto'); return; }
        let partes = texto.split(' - ');
        cargarKardexProducto(partes[0]);
    });
});
</script>