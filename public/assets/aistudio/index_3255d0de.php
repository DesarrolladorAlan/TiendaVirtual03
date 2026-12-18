<?php
require_once 'ApiFacturacion/config.php';
require_once 'ApiFacturacion/session_helper.php';

verificarAcceso();

$rol = $_SESSION['rol'] ?? 'vendedor';
$nombreUsuario = $_SESSION['usuario_nombre'] ?? 'Usuario';
?>
<!DOCTYPE html>
<!--
Sistema de Facturación Electrónica - NEXTISI
Mejorado con módulos de Productos, Compras y Proveedores
-->
<html lang="en">

<style>
    /* Menú lateral más angosto (por defecto AdminLTE usa 250px) */
    .main-sidebar, .main-sidebar::before {
        width: 200px !important; /* Ajusta a tu gusto (200px a 220px) */
    }
    .content-wrapper, .main-footer {
        margin-left: 200px !important;
    }
    /* Ajuste para móviles */
    @media (max-width: 991px) {
        .main-sidebar, .main-sidebar::before { width: 250px !important; }
        .content-wrapper, .main-footer { margin-left: 0 !important; }
    }
</style>

<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>FE | SISTEMA DE FACTURACION ELECTRONICA</title>

    <!-- Google Font: Source Sans Pro -->
    <link rel="stylesheet" href="https://fonts.googleapis.com/css?family=Source+Sans+Pro:300,400,400i,700&display=fallback">
    <!-- Font Awesome Icons -->
    <link rel="stylesheet" href="plugins/fontawesome-free/css/all.min.css">
    <!-- Theme style -->
    <link rel="stylesheet" href="dist/css/adminlte.min.css">

    <!-- DataTables CSS (se mantiene en el head) -->
    <link rel="stylesheet" href="https://cdn.datatables.net/1.13.4/css/dataTables.bootstrap4.min.css">

    <link href="https://cdn.jsdelivr.net/npm/select2@4.1.0-rc.0/dist/css/select2.min.css" rel="stylesheet" />

</head>

<body class="hold-transition sidebar-mini layout-fixed">
    <div class="wrapper">

        <!-- Navbar -->
        <nav class="main-header navbar navbar-expand navbar-white navbar-light">
            <!-- Left navbar links -->
            <ul class="navbar-nav">
                <li class="nav-item">
                    <a class="nav-link" data-widget="pushmenu" href="#" role="button"><i class="fas fa-bars"></i></a>
                </li>
            </ul>
            <!-- Right navbar links: dropdown usuario -->
            <ul class="navbar-nav ml-auto">
                <li class="nav-item dropdown">
                    <a class="nav-link" data-toggle="dropdown" href="#">
                        <i class="fas fa-user"></i> <?= htmlspecialchars($nombreUsuario) ?> <i class="fas fa-caret-down"></i>
                    </a>
                    <div class="dropdown-menu dropdown-menu-right">
                        <a href="logout.php" class="dropdown-item"><i class="fas fa-sign-out-alt"></i> Cerrar sesión</a>
                    </div>
                </li>
            </ul>
        </nav>
        <!-- /.navbar -->

        <!-- Main Sidebar Container -->
        <aside class="main-sidebar sidebar-dark-primary elevation-4">
            <!-- Brand Logo -->
            <a href="#" class="brand-link">
                <img src="dist/img/AdminLTELogo.png" alt="AdminLTE Logo" class="brand-image img-circle elevation-3" style="opacity: .8">
                <span class="brand-text font-weight-light">FE NEXTISI</span>
            </a>

            <!-- Sidebar -->
            <div class="sidebar">
                <!-- Sidebar user panel (optional) -->
                <div class="user-panel mt-3 pb-3 mb-3 d-flex">
                    <div class="image">
                        <img src="dist/img/user2-160x160.jpg" class="img-circle elevation-2" alt="User Image">
                    </div>
                    <div class="info">
                        <a href="#" class="d-block"><?= htmlspecialchars($nombreUsuario) ?></a>
                        <small><?= $rol === 'admin' ? 'Administrador' : 'Vendedor' ?></small>
                    </div>
                </div>

                <!-- SidebarSearch Form -->
                <div class="form-inline">
                    <div class="input-group" data-widget="sidebar-search">
                        <input class="form-control form-control-sidebar" type="search" placeholder="Buscar..." aria-label="Buscar en el menú">
                        <div class="input-group-append">
                            <button class="btn btn-sidebar" title="Buscar" aria-label="Buscar">
                                <i class="fas fa-search fa-fw"></i>
                                <span class="sr-only">Buscar</span>
                            </button>
                        </div>
                    </div>
                </div>

                <!-- Sidebar Menu -->
                <nav class="mt-2">
                    <ul class="nav nav-pills nav-sidebar flex-column" data-widget="treeview" data-accordion="false">
                        <!-- Opciones principales -->
                        <li class="nav-item menu-open">
                            <a href="#" class="nav-link active">
                                <i class="nav-icon fas fa-tachometer-alt"></i>
                                <p>
                                    Opciones
                                    <i class="right fas fa-angle-left"></i>
                                </p>
                            </a>
                            <ul class="nav nav-treeview">
                                <!-- Factura -->
                                
                                <!-- Proforma (nuevo) -->
                                <li class="nav-item">
                                    <a href="#" class="nav-link" onclick="AbrirProforma()">
                                        <i class="fas fa-file-invoice nav-icon"></i>
                                        <p>Proforma</p>
                                    </a>
                                </li>
                                <!-- Nota de Crédito -->
                                <li class="nav-item">
                                    <a href="#" class="nav-link" onclick="AbrirRegistroNC()">
                                        <i class="fas fa-file-invoice nav-icon"></i>
                                        <p>Nota de Crédito</p>
                                    </a>
                                </li>
                                <!-- Guías de Remisión -->
                                <li class="nav-item">
                                    <a href="#" class="nav-link" onclick="AbrirGuias()">
                                        <i class="fas fa-truck nav-icon"></i>
                                        <p>Guías de Remisión</p>
                                    </a>
                                </li>
                                <!-- Ventas -->
                                <li class="nav-item">
                                    <a href="#" class="nav-link" onclick="AbrirVentas()">
                                        <i class="fas fa-file-invoice-dollar nav-icon"></i>
                                        <p>Ventas</p>
                                    </a>
                                </li>

                                <!-- Pagos Recibidos -->
                                <li class="nav-item">
                                    <a href="#" class="nav-link" onclick="AbrirPagosRecibidos()">
                                        <i class="fas fa-hand-holding-usd nav-icon"></i>
                                        <p>Pagos Recibidos</p>
                                    </a>
                                </li>

                                <!-- Módulo Créditos -->
                                <li class="nav-item">
                                    <a href="#" class="nav-link">
                                        <i class="fas fa-money-bill-wave nav-icon"></i>
                                        <p>Créditos <i class="fas fa-angle-left right"></i></p>
                                    </a>
                                    <ul class="nav nav-treeview">
                                        <li class="nav-item">
                                            <a href="#" class="nav-link" onclick="cargarRegistroCredito()">
                                                <i class="fas fa-credit-card nav-icon"></i>
                                                <p>Registro de Crédito</p>
                                            </a>
                                        </li>
                                        <li class="nav-item">
                                            <a href="#" class="nav-link" onclick="cargarPagoCredito()">
                                                <i class="fas fa-hand-holding-usd nav-icon"></i>
                                                <p>Pago de Crédito</p>
                                            </a>
                                        </li>
                                        <li class="nav-item">
                                            <a href="#" class="nav-link" onclick="cargarConsultaCreditos()">
                                                <i class="fas fa-chart-line nav-icon"></i>
                                                <p>Consulta de Créditos</p>
                                            </a>
                                        </li>
                                        <li class="nav-item">
                                            <a href="#" class="nav-link" onclick="cargarReporteVencimientos()">
                                                <i class="fas fa-clock nav-icon"></i>
                                                <p>Reporte de Vencimientos</p>
                                            </a>
                                        </li>
                                    </ul>
                                </li>

                                <!-- Separador visual -->
                                <li class="nav-item">
                                    <hr class="my-2 bg-secondary">
                                </li>

                                <!-- Compras (solo admin) -->
                                <?php if ($rol === 'admin'): ?>
                                <li class="nav-item">
                                    <a href="#" class="nav-link" onclick="AbrirCompras()">
                                        <i class="fas fa-shopping-cart nav-icon"></i>
                                        <p>Compras</p>
                                    </a>
                                </li>
                                <?php endif; ?>

                                <li class="nav-item">
                                    <a href="#" class="nav-link" onclick="cargarReporteStockGeneral()">
                                        <i class="fas fa-boxes nav-icon"></i>
                                        <p>Stock General</p>
                                    </a>
                                </li>

                                <li class="nav-item">
                                    <a href="#" class="nav-link" onclick="AbrirKardex()">
                                        <i class="fas fa-archive nav-icon"></i>
                                        <p>Kardex de Productos</p>
                                    </a>
                                </li>

                                <!-- Productos -->
                                <li class="nav-item">
                                    <a href="#" class="nav-link" onclick="AbrirProductos()">
                                        <i class="fas fa-box nav-icon"></i>
                                        <p>Productos</p>
                                    </a>
                                </li>
                                <!-- Locales (solo admin) -->
                                <?php if ($rol === 'admin'): ?>
                                <li class="nav-item">
                                    <a href="#" class="nav-link" onclick="AbrirLocales()">
                                        <i class="fas fa-store nav-icon"></i>
                                        <p>Locales</p>
                                    </a>
                                </li>
                                <?php endif; ?>

                                <!-- Traslados entre locales -->
                                <li class="nav-item">
                                    <a href="#" class="nav-link" onclick="AbrirTraslados()">
                                        <i class="fas fa-exchange-alt nav-icon"></i>
                                        <p>Traslados</p>
                                    </a>
                                </li>

                                <!-- Clientes -->
                                <li class="nav-item">
                                    <a href="#" class="nav-link" onclick="AbrirClientes()">
                                        <i class="fas fa-user nav-icon"></i>
                                        <p>Clientes</p>
                                    </a>
                                </li>

                                <!-- Proveedores -->
                                <li class="nav-item">
                                    <a href="#" class="nav-link" onclick="AbrirProveedores()">
                                        <i class="fas fa-building nav-icon"></i>
                                        <p>Proveedores</p>
                                    </a>
                                </li>

                                <!-- Transportistas -->
                                <li class="nav-item">
                                    <a href="#" class="nav-link" onclick="AbrirTransportistas()">
                                        <i class="fas fa-truck-moving nav-icon"></i>
                                        <p>Transportistas</p>
                                    </a>
                                </li>

                                <!-- Opción solo para administradores: Crear Usuario -->
                                <?php if ($rol === 'admin'): ?>
                                <li class="nav-item">
                                    <hr class="my-2 bg-secondary">
                                </li>
                                <li class="nav-item">
                                    <a href="#" class="nav-link" onclick="cargarRegistroUsuario()">
                                        <i class="fas fa-user-plus nav-icon"></i>
                                        <p>Crear Usuario</p>
                                    </a>
                                </li>
                                <?php endif; ?>

                                <?php if ($rol === 'admin'): ?>
                                <li class="nav-item">
                                    <a href="#" class="nav-link" onclick="cargarGestionUsuarios()">
                                        <i class="fas fa-users-cog nav-icon"></i>
                                        <p>Gestión de Usuarios</p>
                                    </a>
                                </li>
                                <?php endif; ?>
                            </ul>
                        </li>
                    </ul>
                </nav>
                <!-- /.sidebar-menu -->
            </div>
            <!-- /.sidebar -->
        </aside>

        <!-- Content Wrapper. Contains page content -->
        <div class="content-wrapper">
            <!-- Main content -->
            <div class="content">
                <div class="container-fluid">
                    <div class="row" id="contenido_sistema">
                        <!-- Las vistas se cargarán aquí mediante AJAX -->
                    </div>
                </div>
                <!-- /.container-fluid -->
            </div>
            <!-- /.content -->
        </div>
        <!-- /.content-wrapper -->

        <!-- Control Sidebar -->
        <aside class="control-sidebar control-sidebar-dark">
            <div class="p-3">
                <h5>Información</h5>
                <p>Sistema de Facturación Electrónica</p>
            </div>
        </aside>
        <!-- /.control-sidebar -->

        <!-- Main Footer -->
        <footer class="main-footer">
            <div class="float-right d-none d-sm-inline">
                Desarrollo Web
            </div>
            <strong>Facturación Electrónica Perú <a href="https://www.nextisi.com">NEXTISI</a>.</strong> Todos los derechos reservados.
        </footer>
    </div>
    <!-- ./wrapper -->

    <!-- REQUIRED SCRIPTS (orden correcto) -->
    <!-- jQuery (primero) -->
    <script src="plugins/jquery/jquery.min.js"></script>
    <!-- Bootstrap 4 -->
    <script src="plugins/bootstrap/js/bootstrap.bundle.min.js"></script>
    <!-- AdminLTE App -->
    <script src="dist/js/adminlte.min.js"></script>

    <!-- DataTables JS (después de jQuery) -->
    <script src="https://cdn.datatables.net/1.13.4/js/jquery.dataTables.min.js"></script>
    <script src="https://cdn.datatables.net/1.13.4/js/dataTables.bootstrap4.min.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/select2@4.1.0-rc.0/dist/js/select2.min.js"></script>

    <!-- Funciones AJAX para cargar los módulos -->
    <script>
    // Función para eliminar cualquier overlay o modal residual
    function limpiarOverlays() {
        // Eliminar elementos específicos
        var loader = document.getElementById('loader-overlay');
        if (loader) loader.remove();
        var backdrops = document.querySelectorAll('.modal-backdrop');
        backdrops.forEach(function(b) { b.remove(); });
        // Eliminar cualquier div con clase que pueda estar bloqueando
        document.querySelectorAll('.loader-overlay, .overlay, .block-ui, .ui-widget-overlay').forEach(function(el) { el.remove(); });
        // Restaurar clases y estilos del body
        document.body.classList.remove('modal-open', 'overflow-hidden', 'block-ui');
        document.body.style.overflow = 'auto';
        document.body.style.position = 'relative';
        document.body.style.paddingRight = '0';
        // Eliminar estilos inline que puedan haber sido agregados
        document.body.removeAttribute('style');
        document.body.style.overflow = 'auto';
        console.log('Overlays limpiados');
    }

    window.onerror = function(msg, url, line, col, error) {
        console.error("ERROR GLOBAL:", msg, "en línea", line);
        alert("Error en la página: " + msg + " (línea " + line + "). Revise la consola.");
        return false;
    };

    // Ejecutar al cargar la página y repetir varias veces para asegurar
    $(document).ready(function() {
        limpiarOverlays();
        $('#contenido_sistema').html('<div class="col-12"><div class="alert alert-info text-center mt-3">Seleccione una opción del menú para comenzar.</div></div>');
        // Repetir limpieza cada 500ms durante 5 segundos
        for (var i = 0; i < 10; i++) {
            setTimeout(limpiarOverlays, i * 500);
        }
    });

    // Después de cada petición AJAX, limpiar overlays
    $(document).ajaxComplete(function() {
        limpiarOverlays();
        // También repetir limpieza varias veces
        for (var i = 0; i < 5; i++) {
            setTimeout(limpiarOverlays, i * 200);
        }
    });

    // También interceptar cualquier apertura de modal de Bootstrap para asegurar que no quede backdrop
    $(document).on('shown.bs.modal', function() {
        limpiarOverlays(); // por si acaso
    });
    $(document).on('hidden.bs.modal', function() {
        limpiarOverlays();
    });

    // ---------- Funciones AJAX (todas deben llamar a limpiarOverlays en done y fail) ----------
    function AbrirRegistroFactura() {
        $.ajax({
            method: "POST",
            url: "formularios/factura.php",
            data: {}
        }).done(function(html) {
            $('#contenido_sistema').html(html);
            limpiarOverlays();
        }).fail(function() {
            alert("Error al cargar el módulo de Factura");
            limpiarOverlays();
        });
    }

    function AbrirRegistroBoleta() {
        $.ajax({
            method: "POST",
            url: "formularios/boleta.php",
            data: {}
        }).done(function(html) {
            $('#contenido_sistema').html(html);
            limpiarOverlays();
        }).fail(function() {
            alert("Error al cargar el módulo de Boleta");
            limpiarOverlays();
        });
    }

    // Nueva función para Proforma
    function AbrirProforma() {
        $.ajax({
            method: "POST",
            url: "formularios/proforma.php",
            data: {}
        }).done(function(html) {
            $('#contenido_sistema').html(html);
            limpiarOverlays();
        }).fail(function() {
            alert("Error al cargar el módulo de Proforma");
            limpiarOverlays();
        });
    }

    function AbrirRegistroNC() {
        $.ajax({
            method: "POST",
            url: "formularios/nota_credito.php",
            data: {}
        }).done(function(html) {
            $('#contenido_sistema').html(html);
            limpiarOverlays();
        }).fail(function() {
            alert("Error al cargar el módulo de Nota de Crédito");
            limpiarOverlays();
        });
    }

    function AbrirRegistroND() {
        $.ajax({
            method: "POST",
            url: "formularios/nota_debito.php",
            data: {}
        }).done(function(html) {
            $('#contenido_sistema').html(html);
            limpiarOverlays();
        }).fail(function() {
            alert("Error al cargar el módulo de Nota de Débito");
            limpiarOverlays();
        });
    }

    function AbrirRegistroRC() {
        $.ajax({
            method: "POST",
            url: "formularios/envio_resumen.php",
            data: {}
        }).done(function(html) {
            $('#contenido_sistema').html(html);
            limpiarOverlays();
        }).fail(function() {
            alert("Error al cargar el módulo de Resumen Diario");
            limpiarOverlays();
        });
    }

    function AbrirRegistroRA() {
        $.ajax({
            method: "POST",
            url: "formularios/envio_baja.php",
            data: {}
        }).done(function(html) {
            $('#contenido_sistema').html(html);
            limpiarOverlays();
        }).fail(function() {
            alert("Error al cargar el módulo de Resumen de Bajas");
            limpiarOverlays();
        });
    }

    function AbrirProductos() {
        $.ajax({
            method: "POST",
            url: "formularios/productos.php",
            data: {}
        }).done(function(html) {
            $('#contenido_sistema').html(html);
            limpiarOverlays();
        }).fail(function() {
            alert("Error al cargar el módulo de Productos");
            limpiarOverlays();
        });
    }

    function AbrirClientes() {
        $.ajax({
            method: "POST",
            url: "formularios/clientes.php",
            data: {}
        }).done(function(html) {
            $('#contenido_sistema').html(html);
            limpiarOverlays();
        }).fail(function() {
            alert("Error al cargar el módulo de Clientes");
            limpiarOverlays();
        });
    }

    function AbrirCompras() {
        $.ajax({
            method: "POST",
            url: "formularios/compras.php",
            data: {}
        }).done(function(html) {
            $('#contenido_sistema').html(html);
            limpiarOverlays();
        }).fail(function() {
            alert("Error al cargar el módulo de Compras");
            limpiarOverlays();
        });
    }

    function AbrirProveedores() {
        $.ajax({
            method: "POST",
            url: "formularios/proveedores.php",
            data: {}
        }).done(function(html) {
            $('#contenido_sistema').html(html);
            limpiarOverlays();
        }).fail(function() {
            alert("Error al cargar el módulo de Proveedores");
            limpiarOverlays();
        });
    }

    function AbrirVentas() {
        $.ajax({
            method: "POST",
            url: "formularios/ventas.php",
            data: {}
        }).done(function(html) {
            $('#contenido_sistema').html(html);
            limpiarOverlays();
        }).fail(function() {
            alert("Error al cargar el módulo de Ventas");
            limpiarOverlays();
        });
    }

    function AbrirGuias() {
        $.ajax({
            method: "POST",
            url: "formularios/guias.php",
            data: {}
        }).done(function(html) {
            $('#contenido_sistema').html(html);
            limpiarOverlays();
        }).fail(function() {
            alert("Error al cargar el módulo de Guías");
            limpiarOverlays();
        });
    }

    function AbrirTransportistas() {
        $.ajax({
            method: "POST",
            url: "formularios/transportistas.php",
            data: {}
        }).done(function(html) {
            $('#contenido_sistema').html(html);
            limpiarOverlays();
        }).fail(function() {
            alert("Error al cargar el módulo de Transportistas");
            limpiarOverlays();
        });
    }

    function cargarReporteStockGeneral() {
        $.ajax({
            method: "POST",
            url: "formularios/stock_general.php",
            data: {}
        }).done(function(html) {
            $('#contenido_sistema').html(html);
            limpiarOverlays();
        }).fail(function() {
            alert("Error al cargar el reporte de stock general");
            limpiarOverlays();
        });
    }

    function cargarReporteSeriesStock() {
        $.ajax({
            method: "POST",
            url: "formularios/reporte_series_stock.php",
            data: {}
        }).done(function(html) {
            $('#contenido_sistema').html(html);
            limpiarOverlays();
        }).fail(function() {
            alert("Error al cargar el reporte de series en stock");
            limpiarOverlays();
        });
    }

    function cargarRegistroCredito() {
        $.ajax({
            method: "POST",
            url: "formularios/credito.php",
            data: {}
        }).done(function(html) {
            $('#contenido_sistema').html(html);
            limpiarOverlays();
        }).fail(function() {
            alert("Error al cargar Registro de Crédito");
            limpiarOverlays();
        });
    }

    function cargarPagoCredito() {
        $.ajax({
            method: "POST",
            url: "formularios/pago_credito.php",
            data: {}
        }).done(function(html) {
            $('#contenido_sistema').html(html);
            limpiarOverlays();
        }).fail(function() {
            alert("Error al cargar Pago de Crédito");
            limpiarOverlays();
        });
    }

    function cargarConsultaCreditos() {
        $.ajax({
            method: "POST",
            url: "formularios/consulta_creditos.php",
            data: {}
        }).done(function(html) {
            $('#contenido_sistema').html(html);
            limpiarOverlays();
        }).fail(function() {
            alert("Error al cargar Consulta de Créditos");
            limpiarOverlays();
        });
    }

    function cargarRegistroUsuario() {
        $.ajax({
            method: "POST",
            url: "formularios/registro_usuario.php",
            data: {}
        }).done(function(html) {
            $('#contenido_sistema').html(html);
            limpiarOverlays();
        }).fail(function() {
            alert("Error al cargar el registro de usuarios");
            limpiarOverlays();
        });
    }

    function cargarGestionUsuarios() {
        $.ajax({
            method: "POST",
            url: "formularios/usuarios.php",
            data: {}
        }).done(function(html) {
            $('#contenido_sistema').html(html);
            limpiarOverlays();
        }).fail(function() {
            alert("Error al cargar la gestión de usuarios");
            limpiarOverlays();
        });
    }

    function cargarReporteVencimientos() {
        $.ajax({
            method: "POST",
            url: "formularios/reporte_vencimientos.php",
            data: {}
        }).done(function(html) {
            $('#contenido_sistema').html(html);
            limpiarOverlays();
        }).fail(function() {
            alert("Error al cargar el reporte de vencimientos");
            limpiarOverlays();
        });
    }

    function AbrirPagosRecibidos() {
        $.ajax({
            method: "POST",
            url: "formularios/pagos_recibidos.php",
            data: {}
        }).done(function(html) {
            $('#contenido_sistema').html(html);
            limpiarOverlays();
        }).fail(function() {
            alert("Error al cargar el módulo de Pagos Recibidos");
            limpiarOverlays();
        });
    }

    function verPDFVenta(id_venta, tipocomp) {
        if (!id_venta) {
            alert('No hay venta asociada a este pago.');
            return;
        }
        let url;
        if (tipocomp === '01') {
            url = '/allmex/ApiFacturacion/pdfFacturaElectronica.php';
        } else if (tipocomp === '03') {
            url = '/allmex/ApiFacturacion/pdfBoletaElectronica.php';
        } else {
            url = '/allmex/ApiFacturacion/pdfFacturaElectronica.php';
        }
        window.open(url + '?id=' + id_venta, '_blank');
    }

    function AbrirLocales() {
        $.ajax({
            method: "POST",
            url: "formularios/locales.php",
            data: {}
        }).done(function(html) {
            $('#contenido_sistema').html(html);
            limpiarOverlays();
        }).fail(function() {
            alert("Error al cargar el módulo de Locales");
            limpiarOverlays();
        });
    }

    function AbrirTraslados() {
        $.ajax({
            method: "POST",
            url: "formularios/traslados.php",
            data: {}
        }).done(function(html) {
            $('#contenido_sistema').html(html);
            limpiarOverlays();
        }).fail(function() {
            alert("Error al cargar el módulo de Traslados");
            limpiarOverlays();
        });
    }

    function AbrirKardex() {
        $.ajax({
            method: "POST",
            url: "formularios/kardex.php",
            data: {}
        }).done(function(html) {
            $('#contenido_sistema').html(html);
            limpiarOverlays();
        }).fail(function() {
            alert("Error al cargar el módulo de Kardex");
            limpiarOverlays();
        });
    }
    </script>

</body>

</html>