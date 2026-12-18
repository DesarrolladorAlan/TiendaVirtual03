<?php
// controlador_ventas.php
// Acciones para el módulo de ventas (factura, boleta, notas, resúmenes)

// Incluir dependencias necesarias
require_once __DIR__ . '/../ado/clsCompartido.php';
require_once __DIR__ . '/../ado/clsEmisor.php';
require_once __DIR__ . '/../ado/clsVenta.php';
require_once __DIR__ . '/../ado/clsNotaCredito.php';
require_once __DIR__ . '/../ado/clsNotaDebito.php';
require_once __DIR__ . '/../ado/clsCliente.php';
require_once __DIR__ . '/../ado/clsProducto.php';
require_once __DIR__ . '/../ado/clsLocal.php';
require_once __DIR__ . '/../xml.php';
require_once __DIR__ . '/../cantidad_en_letras.php';
require_once __DIR__ . '/../ApiFacturacion.php';
require_once __DIR__ . '/../config.php';

// Instanciar objetos comunes
$objCompartido = new clsCompartido();
$objEmisor = new clsEmisor();
$generadoXML = new GeneradorXML();
$api = new ApiFacturacion();
$objVenta = new clsVenta();
$objNC = new clsNotaCredito();
$objND = new clsNotaDebito();
$objCliente = new clsCliente();
$objProducto = new clsProducto();
$objLocal = new clsLocal();

// Obtener la acción (soporta POST y GET)
$accion = $_POST['accion'] ?? $_GET['accion'] ?? '';

// Ejecutar según la acción
switch ($accion) {
    case 'LISTAR_SERIES':
        $tipocomp = $_POST['tipocomp'];
        error_log("LISTAR_SERIES: tipocomp=$tipocomp");
        try {
            if (in_array($tipocomp, ['01', '03', '10', '09', '07'], true)) {
                // Facturas, boletas, proformas, guías y notas de crédito: solo las series del local del usuario
                $localSeries = $objLocal->localDeUsuario($_SESSION['usuario_id'] ?? 0);
                $seriesArray = $localSeries ? $objCompartido->listarSerieDeLocal($tipocomp, $localSeries)->fetchAll(PDO::FETCH_NAMED) : [];
                if (!$seriesArray) {
                    echo json_encode([
                        "series" => [],
                        "aviso" => $localSeries
                            ? "El local de su usuario no tiene series asignadas. Pida al administrador que defina el N.º de serie del local."
                            : "Su usuario no tiene un local asignado."
                    ]);
                    break;
                }
            } else {
                $series = $objCompartido->listarSerie($tipocomp);
                $seriesArray = $series->fetchAll(PDO::FETCH_NAMED);
            }
            error_log("Series encontradas: " . count($seriesArray));
            echo json_encode(["series" => $seriesArray]);
        } catch (Exception $e) {
            error_log("Error en LISTAR_SERIES: " . $e->getMessage());
            echo json_encode(["error" => "Error al obtener series"]);
        }
        break;

    case 'OBTENER_CORRELATIVO':
        $serie = $objCompartido->obtenerSerie($_POST['idserie']);
        $serie = $serie->fetch(PDO::FETCH_NAMED);
        echo $serie['correlativo'] + 1;
        break;

    case 'CONSULTA_RUC':
        $ruc = $_POST['ruc'];
        $ws = "https://consultaruc.win/api/ruc/$ruc?format=json";
        $ch = curl_init();
        curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, 1);
        curl_setopt($ch, CURLOPT_URL, $ws);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_HTTPAUTH, CURLAUTH_ANY);
        curl_setopt($ch, CURLOPT_TIMEOUT, 30);
        curl_setopt($ch, CURLOPT_CAINFO, dirname(__FILE__) . "/../cacert.pem");
        $datos = curl_exec($ch);
        curl_close($ch);
        echo $datos;
        break;

    case 'CONSULTA_DNI':
        $dni = $_POST['dni'];
        $ws = "https://consultaruc.win/api/dni/$dni?format=json";
        $ch = curl_init();
        curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, 1);
        curl_setopt($ch, CURLOPT_URL, $ws);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_HTTPAUTH, CURLAUTH_ANY);
        curl_setopt($ch, CURLOPT_TIMEOUT, 30);
        curl_setopt($ch, CURLOPT_CAINFO, dirname(__FILE__) . "/../cacert.pem");
        $datos = curl_exec($ch);
        curl_close($ch);
        echo $datos;
        break;

    case 'BUSCAR_PRODUCTO':
        $productos = $objCompartido->listarProducto($_POST['filtro']);
        $productos = $productos->fetchAll(PDO::FETCH_NAMED);
        echo json_encode(["productos" => $productos]);
        break;

    case 'ADD_PRODUCTO':
        // No se inicia sesión aquí, ya está iniciada en controlador.php
        $producto = $objCompartido->obtenerProducto($_POST['codigo']);
        $producto = $producto->fetch(PDO::FETCH_NAMED);
        $cantidad_agregar = $_POST['cantidad'] ?? 1;

        if (!isset($_SESSION['carrito'])) {
            $_SESSION['carrito'] = [];
        }
        $carrito = $_SESSION['carrito'];
        $item = count($carrito) + 1;
        $existe = false;
        foreach ($carrito as $k => $v) {
            if ($v['codigo'] == $_POST['codigo']) {
                $item = $k;
                $existe = true;
                break;
            }
        }
        if (!$existe) {
            $carrito[$item] = [
                'codigo' => $producto['codigo'],
                'nombre' => $producto['nombre'],
                'precio' => $producto['precio'],
                'unidad' => $producto['unidad'],
                'codigoafectacion' => $producto['codigoafectacion'],
                'cantidad' => $cantidad_agregar
            ];
        } else {
            $carrito[$item]['cantidad'] += $cantidad_agregar;
        }
        $_SESSION['carrito'] = $carrito;

        // Calcular totales
        $op_gravadas = 0;
        $op_exoneradas = 0;
        $op_inafectas = 0;
        $igv_porcentaje = 0.18;
        foreach ($carrito as $v) {
            if ($v['codigoafectacion'] == '10') {
                $op_gravadas += $v['precio'] * $v['cantidad'];
            } elseif ($v['codigoafectacion'] == '20') {
                $op_exoneradas += $v['precio'] * $v['cantidad'];
            } elseif ($v['codigoafectacion'] == '30') {
                $op_inafectas += $v['precio'] * $v['cantidad'];
            }
        }
        $igv = $op_gravadas * $igv_porcentaje;
        $total = $op_gravadas + $op_exoneradas + $op_inafectas + $igv;

        // Mostrar carrito (HTML)
        echo "<table class='table table-bordered table-hover'>";
        echo "<tr><th>ITEM</th><th>CANT</th><th>UND</th><th>PRODUCTO</th><th>VU</th><th>SUBT</th></tr>";
        foreach ($carrito as $k => $v) {
            echo "<tr>";
            echo "<td>$k</td><td>{$v['cantidad']}</td><td>{$v['unidad']}</td><td>{$v['nombre']}</td><td>{$v['precio']}</td><td>" . ($v['precio'] * $v['cantidad']) . "</td>";
            echo "</tr>";
        }
        echo "<tr><td colspan='5' align='right'>OP. GRAVADAS</td><td>$op_gravadas</td></tr>";
        echo "<tr><td colspan='5' align='right'>IGV(18%)</td><td>$igv</td></tr>";
        echo "<tr><td colspan='5' align='right'>OP. EXONERADAS</td><td>$op_exoneradas</td></tr>";
        echo "<tr><td colspan='5' align='right'>OP. INAFECTAS</td><td>$op_inafectas</td></tr>";
        echo "<tr><td colspan='5' align='right'><b>TOTAL</b></td><td><b>$total</b></td></tr>";
        echo "</table>";
        break;

    case 'CANCELAR_CARRITO':
        unset($_SESSION['carrito']); // solo se limpia el carrito; NO se cierra la sesión del usuario
        break;



            case 'GUARDAR_VENTA':
    // 🔥 1. BLINDAJE CONTRA WARNINGS Y OUTPUT ACCIDENTAL
    while (ob_get_level() > 0) { ob_end_clean(); }
    ob_start();
    ini_set('display_errors', '0');
    header('Content-Type: application/json; charset=utf-8');

    try {
        $usuario_id = $_SESSION['usuario_id'] ?? null;
        if (!$usuario_id) {
            throw new Exception('Usuario no autenticado');
        }

        // 🔥 2. LEER LA BANDERA DEL MODAL
        // Local desde el cual vende el usuario (de ahí se descuenta el stock)
        $localId = $objLocal->localDeUsuario($usuario_id);
        if (!$localId) {
            throw new Exception('Su usuario no tiene un local asignado. Pida al administrador que se lo asigne.');
        }

        $crearPagoContado = intval($_POST['registrar_pago_contado'] ?? 0) === 1;
        $idemisor = $_POST['idemisor'] ?? 0;

        $emisorRow = $objEmisor->obtenerEmisor($idemisor)->fetch(PDO::FETCH_NAMED);
        if (!$emisorRow) {
            throw new Exception('Emisor no encontrado');
        }
        $emisorRow['ruc'] = trim($emisorRow['ruc']);
        $emisorRow['usuario_secundario'] = trim($emisorRow['usuario_secundario']);
        $emisorRow['clave_usuario_secundario'] = trim($emisorRow['clave_usuario_secundario']);
        $emisor = $emisorRow;

        // 🔥 FIX: incluir clave 'ruc' y normalizar con trim
        $cliente = [
            'tipodoc' => $_POST['tipodoc'],
            'nrodoc' => trim($_POST['nrodoc']),
            'ruc'    => trim($_POST['nrodoc']),
            'razon_social' => $_POST['razon_social'],
            'direccion' => $_POST['direccion'],
            'pais' => 'PE'
        ];

        // 🔥 FIX: validar RUC cuando el tipo de documento es 6
        if ($cliente['tipodoc'] === '6' && strlen($cliente['nrodoc']) !== 11) {
            throw new Exception('El RUC del cliente debe tener 11 dígitos.');
        }

        $cliente_existe = $objCliente->consultarCliente($_POST['nrodoc']);
        if ($cliente_existe->rowCount() > 0) {
            $cliente_existe = $cliente_existe->fetch(PDO::FETCH_NAMED);
        } else {
            $objCliente->insertarCliente($cliente);
            $cliente_existe = $objCliente->consultarCliente($_POST['nrodoc'])->fetch(PDO::FETCH_NAMED);
        }
        $idcliente = $cliente_existe['id'];

        $producto_ids = $_POST['producto_id'] ?? [];
        $cantidades = $_POST['cantidad'] ?? [];
        $precios = $_POST['precio'] ?? [];
        $incluye_igv = isset($_POST['incluye_igv']) ? $_POST['incluye_igv'] : [];
        $series_por_fila = isset($_POST['series']) ? $_POST['series'] : [];

        $detalle = [];
        $igv_porcentaje = 0.18;
        $op_gravadas = 0;
        $op_exoneradas = 0;
        $op_inafectas = 0;
        $igv_total = 0;
        $total = 0;

        $productos_con_error = [];
        foreach ($producto_ids as $i => $prod_id) {
            $cant = floatval($cantidades[$i]);
            $precio = floatval($precios[$i]);
            $incluye = isset($incluye_igv[$i]) ? true : false;

            $producto = $objCompartido->obtenerProducto($prod_id)->fetch(PDO::FETCH_NAMED);
            if (!$producto) {
                throw new Exception("Producto no encontrado (ID: $prod_id)");
            }
            $afectacion = $producto['codigoafectacion'];

            if ($incluye && $afectacion == '10') {
                $neto_unitario = $precio / 1.18;
                $igv_unitario = $neto_unitario * 0.18;
            } else {
                $neto_unitario = $precio;
                $igv_unitario = ($afectacion == '10') ? $neto_unitario * 0.18 : 0;
            }

            $valor_total = $cant * $neto_unitario;
            $igv_linea = $cant * $igv_unitario;
            $importe_total = $cant * ($neto_unitario + $igv_unitario);

            // 🔥 FIX: Decodificar series de forma segura
            $series = [];
            if (isset($series_por_fila[$i]) && !empty($series_por_fila[$i])) {
                $decoded = json_decode($series_por_fila[$i], true);
                if (is_array($decoded)) {
                    $series = $decoded;
                }
            }

            $requiere_serie = $producto['requiere_serie'] ? 1 : 0;

            if ($requiere_serie && empty($series)) {
                $productos_con_error[] = $producto['nombre'] . " (código $prod_id) requiere número de serie y no se seleccionó ninguno.";
            }
            if ($requiere_serie && count($series) != $cant) {
                $productos_con_error[] = $producto['nombre'] . " requiere $cant serie(s) pero se seleccionaron " . count($series);
            }

            // Unidad de venta elegida (por defecto, la propia del producto) y su equivalencia en unidades de 1
            $unidades_post = is_array($_POST['unidad'] ?? null) ? $_POST['unidad'] : [];
            $unidad_sel = !empty($unidades_post[$i]) ? $unidades_post[$i] : $producto['unidad'];
            $factor_unidad = $objProducto->factorUnidad($producto, $unidad_sel);
            if ($factor_unidad === null) {
                throw new Exception("«{$producto['nombre']}» no se puede vender en la unidad $unidad_sel.");
            }
            $cantidad_base = round($cant * $factor_unidad, 2);

            $detalle[] = [
                'item' => $i + 1,
                'codigo' => $prod_id,
                'descripcion' => $producto['nombre'],
                'cantidad' => $cant,
                'valor_unitario' => round($neto_unitario, 2),
                'precio_unitario' => round($neto_unitario + $igv_unitario, 2),
                'tipo_precio' => $producto['tipo_precio'],
                'igv' => round($igv_linea, 2),
                'porcentaje_igv' => $igv_porcentaje * 100,
                'valor_total' => round($valor_total, 2),
                'importe_total' => round($importe_total, 2),
                'unidad' => $unidad_sel, 'factor_unidad' => $factor_unidad, 'cantidad_base' => $cantidad_base,
                'codigo_afectacion_alt' => $producto['codigoafectacion'],
                'codigo_afectacion' => $afectacion == '10' ? '1000' : ($afectacion == '20' ? '9997' : '9998'),
                'nombre_afectacion' => $afectacion == '10' ? 'IGV' : ($afectacion == '20' ? 'EXO' : 'INA'),
                'tipo_afectacion' => $afectacion == '10' ? 'VAT' : ($afectacion == '20' ? 'VAT' : 'FRE'),
                'requiere_serie' => $requiere_serie,
                'series' => $series
            ];

            if ($afectacion == '10') {
                $op_gravadas += $valor_total;
            } elseif ($afectacion == '20') {
                $op_exoneradas += $valor_total;
            } elseif ($afectacion == '30') {
                $op_inafectas += $valor_total;
            }
            $igv_total += $igv_linea;
            $total += $importe_total;
        }

        if (!empty($productos_con_error)) {
            throw new Exception(implode("; ", $productos_con_error));
        }

        $idserie = $_POST['idserie'];
        // 🔥 Forzamos forma_pago según la elección del modal
        $forma_pago = $crearPagoContado ? 'Contado' : 'Credito';
        $monto_pendiente = ($forma_pago == 'Credito') ? ($_POST['monto_pendiente'] ?? 0) : 0;
        $cuotas = null;
        if ($forma_pago == 'Credito') {
            $nrocuotas = intval($_POST['cuotas'] ?? 0);
            $cuotas = [];
            for ($i = 1; $i <= $nrocuotas; $i++) {
                $cuotas[] = [
                    'cuota' => 'Cuota' . str_pad($i, 3, "0", STR_PAD_LEFT),
                    'monto' => $_POST['txtMonto' . $i] ?? 0,
                    'fecha' => $_POST['txtFecha' . $i] ?? date('Y-m-d')
                ];
            }
        }

        $db = $objCompartido->getConexion();
        $db->beginTransaction();

        // ---- La factura/boleta se genera DESDE UNA PROFORMA (que ya descontó el stock) ----
        $proformaId = (int)($_POST['proforma_id'] ?? 0);
        if ($proformaId <= 0) {
            throw new Exception('La factura o boleta debe generarse desde una proforma. Busque la proforma primero.');
        }
        $stPf = $db->prepare("SELECT * FROM venta WHERE id = ? AND tipocomp = '10' AND eliminado = 0 FOR UPDATE");
        $stPf->execute([$proformaId]);
        $profRow = $stPf->fetch(PDO::FETCH_ASSOC);
        if (!$profRow) throw new Exception('La proforma no existe o fue eliminada.');
        if (!empty($profRow['venta_convertida_id'])) throw new Exception('La proforma ya fue convertida en un comprobante.');
        if ((int)$profRow['local_id'] !== (int)$localId) throw new Exception('La proforma pertenece a otro local.');

        // Mismos productos, unidades y cantidades que la proforma
        $mapProf = [];
        $stDp = $db->prepare("SELECT d.idproducto, d.cantidad, COALESCE(d.unidad, p.unidad) AS unidad
                              FROM detalle d INNER JOIN producto p ON p.codigo = d.idproducto WHERE d.idventa = ?");
        $stDp->execute([$proformaId]);
        foreach ($stDp->fetchAll(PDO::FETCH_ASSOC) as $rp) {
            $kp = $rp['idproducto'] . '|' . $rp['unidad'];
            $mapProf[$kp] = ($mapProf[$kp] ?? 0) + (float)$rp['cantidad'];
        }
        $mapComp = [];
        foreach ($detalle as $itC) {
            $kc = $itC['codigo'] . '|' . $itC['unidad'];
            $mapComp[$kc] = ($mapComp[$kc] ?? 0) + (float)$itC['cantidad'];
        }
        ksort($mapProf);
        ksort($mapComp);
        $iguales = array_keys($mapProf) === array_keys($mapComp);
        if ($iguales) {
            foreach ($mapProf as $kp => $qp) {
                if (abs($qp - $mapComp[$kp]) > 0.001) { $iguales = false; break; }
            }
        }
        if (!$iguales) throw new Exception('Los productos del comprobante no coinciden con los de la proforma.');
        if (abs(round($total, 2) - round((float)$profRow['total'], 2)) > 0.02) {
            throw new Exception('El total del comprobante (S/ ' . number_format($total, 2) . ') no coincide con el de la proforma (S/ ' . number_format((float)$profRow['total'], 2) . ').');
        }
        // Si la proforma ya tiene un pago al contado registrado, el comprobante debe ser al contado
        $stPg = $db->prepare("SELECT COUNT(*) FROM pagos WHERE id_venta = ? AND estado = 'activo'");
        $stPg->execute([$proformaId]);
        if (!$crearPagoContado && (int)$stPg->fetchColumn() > 0) {
            throw new Exception('La proforma ya tiene un pago al contado registrado: emita el comprobante al contado.');
        }

        // Bloqueo de la serie para evitar correlativos duplicados
        $sql = "SELECT id, serie, correlativo, local_id FROM serie WHERE id = ? FOR UPDATE";
        $stmt = $db->prepare($sql);
        $stmt->execute([$idserie]);
        $serieRow = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$serieRow) {
            throw new Exception("Serie no encontrada");
        }
        if ((int)($serieRow['local_id'] ?? 0) !== (int)$localId) {
            throw new Exception("La serie {$serieRow['serie']} no pertenece a su local. Seleccione una serie de su local.");
        }
        $nuevoCorrelativo = $serieRow['correlativo'] + 1;

        $sqlUpdate = "UPDATE serie SET correlativo = ? WHERE id = ?";
        $stmtUpdate = $db->prepare($sqlUpdate);
        $stmtUpdate->execute([$nuevoCorrelativo, $idserie]);

        $comprobante = [
            'tipodoc' => $_POST['tipocomp'],
            'idserie' => $idserie,
            'serie' => $serieRow['serie'],
            'correlativo' => $nuevoCorrelativo,
            'fecha_emision' => $_POST['fecha_emision'],
            'moneda' => $_POST['moneda'],
            'total_opgravadas' => round($op_gravadas, 2),
            'igv' => round($igv_total, 2),
            'total_opexoneradas' => round($op_exoneradas, 2),
            'total_opinafectas' => round($op_inafectas, 2),
            'total' => round($total, 2),
            'total_texto' => CantidadEnLetra(round($total, 2)),
            'codcliente' => $idcliente,
            'forma_pago' => $forma_pago,
            'monto_pendiente' => $monto_pendiente
        ];

        $nombre = $emisor['ruc'] . '-' . $comprobante['tipodoc'] . '-' . $comprobante['serie'] . '-' . str_pad($comprobante['correlativo'], 8, '0', STR_PAD_LEFT);
        $ruta = "../xml/";

        if ($comprobante['tipodoc'] == '01') {
            $generadoXML->CrearXMLFactura($ruta . $nombre, $emisor, $cliente, $comprobante, $detalle, $cuotas);
        } elseif ($comprobante['tipodoc'] == '03') {
            $generadoXML->CrearXMLFactura($ruta . $nombre, $emisor, $cliente, $comprobante, $detalle);
        }

        $resultado_envio = $api->EnviarComprobanteElectronico($emisor, $nombre, "../", "../xml/", "../cdr/");

        // Insertar venta y obtener ID con lastInsertId
        $comprobante['usuario_id'] = $usuario_id;
        $comprobante['local_id'] = $localId;
        $objVenta->insertarVenta($idemisor, $comprobante);
        $venta_id = $db->lastInsertId();
        if (!$venta_id) {
            throw new Exception("No se pudo obtener el ID de la venta recién creada");
        }

        if ($resultado_envio === 1) {
            $objVenta->actualizarEstado($venta_id, 'aceptada', '1', null, null);
        } else {
            $objVenta->actualizarEstado($venta_id, 'no_recibida', '0', 'ERROR_ENVIO', 'El envío a SUNAT falló');
        }

        $detalle_ids = $objVenta->insertarDetalle($venta_id, $detalle);

        foreach ($detalle as $i => $item) {
            if ($item['requiere_serie']) {
                foreach ($item['series'] as $serie_id) {
                    $sqlCheck = "SELECT id FROM compra_detalle_series WHERE id = ? AND (idventa IS NULL OR idventa = ?) AND local_id = ? FOR UPDATE";
                    $stmtCheck = $db->prepare($sqlCheck);
                    $stmtCheck->execute([$serie_id, $proformaId, $localId]);
                    if (!$stmtCheck->fetch()) {
                        throw new Exception("La serie ID $serie_id no está disponible (ya fue vendida, no existe o está en otro local).");
                    }
                    $sqlUpdateSerie = "UPDATE compra_detalle_series SET idventa = ? WHERE id = ?";
                    $stmtUpdateSerie = $db->prepare($sqlUpdateSerie);
                    $stmtUpdateSerie->execute([$venta_id, $serie_id]);

                    $sqlSerie = "SELECT numero_serie FROM compra_detalle_series WHERE id = ?";
                    $stmtSerie = $db->prepare($sqlSerie);
                    $stmtSerie->execute([$serie_id]);
                    $numSerie = $stmtSerie->fetchColumn();

                    $sqlInsertSerie = "INSERT INTO venta_detalle_series (venta_detalle_id, numero_serie) VALUES (?, ?)";
                    $stmtInsertSerie = $db->prepare($sqlInsertSerie);
                    $stmtInsertSerie->execute([$detalle_ids[$i], $numSerie]);
                }
            }
            // El stock ya lo descontó la proforma: la factura/boleta NO descuenta de nuevo (la nota de crédito sí lo devuelve)
        }

        // 🔥🔥🔥 CLAVE: PAGO EN LA MISMA TRANSACCIÓN 🔥🔥🔥
        // ---- Conversión desde proforma: el comprobante hereda pago, entrega y verificación; la proforma queda convertida ----
        $pagoHeredado = false;
        $id_pago = null;
        $nroComp = $serieRow['serie'] . '-' . $nuevoCorrelativo;
        $db->prepare("UPDATE venta SET proforma_origen_id = ?, pago_verificado = ?, pago_verificado_por = ?, pago_verificado_at = ?,
                             entrega_tipo = ?, entrega_local_id = ?, entrega_detalle = ? WHERE id = ?")
           ->execute([$proformaId, (int)($profRow['pago_verificado'] ?? 0), $profRow['pago_verificado_por'] ?? null, $profRow['pago_verificado_at'] ?? null,
                      $profRow['entrega_tipo'] ?? null, $profRow['entrega_local_id'] ?? null, $profRow['entrega_detalle'] ?? null, $venta_id]);
        $db->prepare("INSERT INTO venta_formas_pago (venta_id, forma, monto, nro_operacion, archivo, archivo_nombre)
                      SELECT ?, forma, monto, nro_operacion, archivo, archivo_nombre FROM venta_formas_pago WHERE venta_id = ?")
           ->execute([$venta_id, $proformaId]);
        $stMov = $db->prepare("UPDATE pagos SET id_venta = ?, comprobante = ? WHERE id_venta = ? AND estado = 'activo'");
        $stMov->execute([$venta_id, $nroComp, $proformaId]);
        if ($stMov->rowCount() > 0) {
            $pagoHeredado = true;
            $stIdp = $db->prepare("SELECT id FROM pagos WHERE id_venta = ? AND estado = 'activo' ORDER BY id LIMIT 1");
            $stIdp->execute([$venta_id]);
            $id_pago = $stIdp->fetchColumn() ?: null;
        }
        $db->prepare("UPDATE venta SET venta_convertida_id = ?, estado_sunat = 'convertida' WHERE id = ?")->execute([$venta_id, $proformaId]);

        if ($crearPagoContado && !$pagoHeredado) {
            $sqlPago = "INSERT INTO pagos (id_venta, fecha_pago, monto, tipo_pago, comprobante, cliente_nombre, cliente_doc, moneda, observacion, estado)
                        VALUES (?, CURDATE(), ?, 'contado', ?, ?, ?, ?, 'Pago contado automático', 'activo')";
            $stmtPago = $db->prepare($sqlPago);
            $stmtPago->execute([
                $venta_id,
                round($total, 2),
                $serieRow['serie'] . '-' . $nuevoCorrelativo,
                $_POST['razon_social'] ?? 'Cliente',
                $_POST['nrodoc'] ?? 'S/D',
                $_POST['moneda'] ?? 'PEN'
            ]);
            $id_pago = $db->lastInsertId();
        }

        $db->commit();
        unset($_SESSION['carrito']); // solo se limpia el carrito; NO se cierra la sesión del usuario

        // 🔥 3. LIMPIAR BUFFER Y RESPONDER JSON LIMPIO
        ob_end_clean();
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode([
            'success'      => true,
            'id_venta'     => $venta_id,
            'id_pago'      => $id_pago,
            'total'        => round($total, 2),
            'serie'        => $serieRow['serie'],
            'correlativo'  => $nuevoCorrelativo,
            'forma_pago'   => $forma_pago
        ]);

    } catch (Exception $e) {
        if (isset($db) && $db->inTransaction()) {
            $db->rollBack();
        }
        if (session_status() === PHP_SESSION_ACTIVE) {
            unset($_SESSION['carrito']); // solo se limpia el carrito; NO se cierra la sesión del usuario
        }
        error_log("Error en GUARDAR_VENTA: " . $e->getMessage());

        // 🔥 LIMPIAR BUFFER Y RESPONDER ERROR EN JSON
        ob_end_clean();
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['success' => false, 'error' => $e->getMessage()]);
    }
    break;

        case 'REENVIAR_VENTA':
        error_log("REENVIAR_VENTA: Iniciado para id_venta=" . ($_POST['id_venta'] ?? 'no_id'));
        $id_venta = $_POST['id_venta'] ?? 0;
        if (!$id_venta) {
            echo json_encode(['success' => false, 'mensaje' => 'ID de venta no proporcionado']);
            break;
        }

        $venta = $objVenta->obtenerVentaPorId($id_venta);
        if (!$venta) {
            error_log("REENVIAR_VENTA: Venta no encontrada id=$id_venta");
            echo json_encode(['success' => false, 'mensaje' => 'Venta no encontrada']);
            break;
        }

        $emisorData = $objEmisor->obtenerEmisor($venta['idemisor'])->fetch(PDO::FETCH_ASSOC);
        if (!$emisorData) {
            echo json_encode(['success' => false, 'mensaje' => 'Emisor no encontrado']);
            break;
        }
        $emisorData['ruc'] = trim($emisorData['ruc']);
        $emisorData['usuario_secundario'] = trim($emisorData['usuario_secundario']);
        $emisorData['clave_usuario_secundario'] = trim($emisorData['clave_usuario_secundario']);

        // 🔥 SE ELIMINÓ LA CONSULTA A SUNAT. VA DIRECTO AL ENVÍO.

        $detalle = $objVenta->obtenerDetalleVenta($id_venta);
        $detalleEnriquecido = [];
        foreach ($detalle as $item) {
            $producto = $objCompartido->obtenerProducto($item['idproducto'])->fetch(PDO::FETCH_ASSOC);
            if (!$producto) continue;
            $afectacion = $producto['codigoafectacion'];
            $detalleEnriquecido[] = [
                'item' => $item['item'],
                'codigo' => $producto['codigo'],
                'descripcion' => $producto['nombre'],
                'cantidad' => $item['cantidad'],
                'valor_unitario' => $item['valor_unitario'],
                'precio_unitario' => $item['precio_unitario'],
                'tipo_precio' => $producto['tipo_precio'],
                'igv' => $item['igv'],
                'porcentaje_igv' => $item['porcentaje_igv'],
                'valor_total' => $item['valor_total'],
                'importe_total' => $item['importe_total'],
                'unidad' => !empty($item['unidad']) ? $item['unidad'] : $producto['unidad'],
                'codigo_afectacion_alt' => $afectacion,
                'codigo_afectacion' => ($afectacion == '10') ? '1000' : (($afectacion == '20') ? '9997' : '9998'),
                'nombre_afectacion' => ($afectacion == '10') ? 'IGV' : (($afectacion == '20') ? 'EXO' : 'INA'),
                'tipo_afectacion' => ($afectacion == '10') ? 'VAT' : (($afectacion == '20') ? 'VAT' : 'FRE'),
            ];
        }

        $cliente = [
            'tipodoc' => $venta['cliente_tipodoc'],
            'nrodoc' => trim($venta['cliente_nrodoc']),
            'ruc'    => trim($venta['cliente_nrodoc']),
            'razon_social' => $venta['cliente_razon_social'],
            'direccion' => $venta['cliente_direccion'],
            'pais' => 'PE'
        ];

        $comprobante = [
            'tipodoc' => $venta['tipocomp'],
            'serie' => $venta['serie'],
            'correlativo' => $venta['correlativo'],
            'fecha_emision' => $venta['fecha_emision'],
            'moneda' => $venta['codmoneda'],
            'total_opgravadas' => $venta['op_gravadas'],
            'total_opexoneradas' => $venta['op_exoneradas'],
            'total_opinafectas' => $venta['op_inafectas'],
            'igv' => $venta['igv'],
            'total' => $venta['total'],
            'total_texto' => CantidadEnLetra(floatval($venta['total'])),
            'forma_pago' => $venta['forma_pago'],
            'monto_pendiente' => $venta['monto_pendiente']
        ];

        // Usamos rutas absolutas para evitar errores de carpetas
        $dir_xml = __DIR__ . '/../xml/';
        $dir_cdr = __DIR__ . '/../cdr/';
        $dir_raiz = __DIR__ . '/../';

        $nombreXML = $venta['emisor_ruc'] . '-' . $venta['tipocomp'] . '-' . $venta['serie'] . '-' . str_pad($venta['correlativo'], 8, '0', STR_PAD_LEFT);
        
        // 1. GENERAR EL XML
        try {
            if ($venta['tipocomp'] == '01') {
                $generadoXML->CrearXMLFactura($dir_xml . $nombreXML, $emisorData, $cliente, $comprobante, $detalleEnriquecido, null);
            } elseif ($venta['tipocomp'] == '03') {
                $generadoXML->CrearXMLFactura($dir_xml . $nombreXML, $emisorData, $cliente, $comprobante, $detalleEnriquecido);
            } else {
                echo json_encode(['success' => false, 'mensaje' => 'Tipo de comprobante no soportado']);
                break;
            }
        } catch (Exception $e) {
            error_log("REENVIAR_VENTA: Error al generar XML - " . $e->getMessage());
            echo json_encode(['success' => false, 'mensaje' => 'Error al generar el XML: ' . $e->getMessage()]);
            break;
        }

        // 2. ENVIAR A SUNAT DIRECTAMENTE
        $resultado = 0;
        $mensaje_error = '';

        try {
            $resultado = $api->EnviarComprobanteElectronico($emisorData, $nombreXML, $dir_raiz, $dir_xml, $dir_cdr);
            error_log("REENVIAR_VENTA: Resultado envío = " . ($resultado === 1 ? '1 (éxito)' : '0 o false'));
        } catch (Throwable $e) {
            error_log("REENVIAR_VENTA: Excepción fatal en envío - " . $e->getMessage());
            $resultado = 0;
            $mensaje_error = $e->getMessage();
        }

        // 3. VERIFICAR SI SE GENERÓ EL CDR (Para confirmar que SUNAT lo recibió)
        $ruta_cdr_xml = $dir_cdr . "R-" . $nombreXML . ".XML";
        $ruta_cdr_zip = $dir_cdr . "R-" . $nombreXML . ".ZIP";
        $cdr_existe = file_exists($ruta_cdr_xml) || file_exists($ruta_cdr_zip);

        if ($resultado === 1 && $cdr_existe) {
            $objVenta->actualizarEstado($id_venta, 'aceptada', '1', null, null);
            echo json_encode(['success' => true, 'estado' => 'aceptada']);
        } else {
            // Si falló, buscamos el motivo
            if ($mensaje_error) {
                $errorMsg = $mensaje_error;
            } elseif (file_exists($ruta_cdr_xml)) {
                $xml_error = @simplexml_load_file($ruta_cdr_xml);
                $cod = $xml_error ? (string)$xml_error->cac_Response->cbc_ResponseCode : 'ERR';
                $msg = $xml_error ? (string)$xml_error->cac_Response->cbc_Description : 'Desconocido';
                $errorMsg = "SUNAT RECHAZÓ [$cod]: $msg";
            } else {
                $errorMsg = "El envío falló. No se generó CDR (posible error de red o certificado).";
            }
            
            if (strlen($errorMsg) > 250) $errorMsg = substr($errorMsg, 0, 250);
            $objVenta->actualizarEstado($id_venta, 'no_recibida', '0', 'ERROR_ENVIO', $errorMsg);
            echo json_encode(['success' => false, 'mensaje' => $errorMsg]);
        }
        break;

                case 'GUARDAR_NC':
    // 🔥 BUFFER PARA EVITAR QUE WARNINGS ROMPAN EL JSON
    while (ob_get_level() > 0) { ob_end_clean(); }
    ob_start();
    ini_set('display_errors', '0');
    header('Content-Type: application/json; charset=utf-8');

    try {
        $usuario_id = $_SESSION['usuario_id'] ?? null;
        if (!$usuario_id) {
            throw new Exception('Usuario no autenticado');
        }
        
        $idemisor = $_POST['idemisor'];
        $emisor = $objEmisor->obtenerEmisor($idemisor)->fetch(PDO::FETCH_NAMED);
        if (!$emisor) throw new Exception('Emisor no encontrado');

        // 🔥 FIX: incluir clave 'ruc' y normalizar con trim
        $cliente = [
            'tipodoc' => $_POST['tipodoc'],
            'nrodoc' => trim($_POST['nrodoc']),
            'ruc'    => trim($_POST['nrodoc']),
            'razon_social' => $_POST['razon_social'],
            'direccion' => $_POST['direccion'],
            'pais' => 'PE'
        ];

        $cliente_existe = $objCliente->consultarCliente($_POST['nrodoc']);
        if ($cliente_existe->rowCount() > 0) {
            $cliente_existe = $cliente_existe->fetch(PDO::FETCH_NAMED);
        } else {
            $objCliente->insertarCliente($cliente);
            $cliente_existe = $objCliente->consultarCliente($_POST['nrodoc'])->fetch(PDO::FETCH_NAMED);
        }
        $idcliente = $cliente_existe['id'];

        $producto_ids = $_POST['producto_id'] ?? [];
        $cantidades = $_POST['cantidad'] ?? [];
        $precios = $_POST['precio'] ?? [];
        $incluye_igv = isset($_POST['incluye_igv']) ? $_POST['incluye_igv'] : [];
        $series_por_fila = isset($_POST['series']) ? $_POST['series'] : [];

        $detalle = [];
        $igv_porcentaje = 0.18;
        $op_gravadas = 0; $op_exoneradas = 0; $op_inafectas = 0; $igv_total = 0; $total = 0;

        foreach ($producto_ids as $i => $prod_id) {
            $cant = floatval($cantidades[$i]);
            $precio = floatval($precios[$i]);
            $incluye = isset($incluye_igv[$i]) ? true : false;

            $producto = $objCompartido->obtenerProducto($prod_id)->fetch(PDO::FETCH_NAMED);
            if (!$producto) throw new Exception("Producto no encontrado (ID: $prod_id)");
            
            $afectacion = $producto['codigoafectacion'];

            if ($incluye && $afectacion == '10') {
                $neto_unitario = $precio / 1.18;
                $igv_unitario = $neto_unitario * 0.18;
            } else {
                $neto_unitario = $precio;
                $igv_unitario = ($afectacion == '10') ? $neto_unitario * 0.18 : 0;
            }

            $valor_total = $cant * $neto_unitario;
            $igv_linea = $cant * $igv_unitario;
            $importe_total = $cant * ($neto_unitario + $igv_unitario);

            // Decodificar series de forma segura
            $series = [];
            if (isset($series_por_fila[$i]) && !empty($series_por_fila[$i])) {
                $decoded = json_decode($series_por_fila[$i], true);
                if (is_array($decoded)) {
                    $series = $decoded;
                }
            }

            $detalle[] = [
                'item' => $i + 1,
                'codigo' => $prod_id,
                'descripcion' => $producto['nombre'],
                'cantidad' => $cant,
                'valor_unitario' => round($neto_unitario, 2),
                'precio_unitario' => round($neto_unitario + $igv_unitario, 2),
                'tipo_precio' => $producto['tipo_precio'],
                'igv' => round($igv_linea, 2),
                'porcentaje_igv' => $igv_porcentaje * 100,
                'valor_total' => round($valor_total, 2),
                'importe_total' => round($importe_total, 2),
                'unidad' => $producto['unidad'],
                'codigo_afectacion_alt' => $producto['codigoafectacion'],
                'codigo_afectacion' => $afectacion == '10' ? '1000' : ($afectacion == '20' ? '9997' : '9998'),
                'nombre_afectacion' => $afectacion == '10' ? 'IGV' : ($afectacion == '20' ? 'EXO' : 'INA'),
                'tipo_afectacion' => $afectacion == '10' ? 'VAT' : ($afectacion == '20' ? 'VAT' : 'FRE'),
                'requiere_serie' => $producto['requiere_serie'] ? 1 : 0,
                'series' => $series
            ];

            if ($afectacion == '10') $op_gravadas += $valor_total;
            elseif ($afectacion == '20') $op_exoneradas += $valor_total;
            elseif ($afectacion == '30') $op_inafectas += $valor_total;
            
            $igv_total += $igv_linea;
            $total += $importe_total;
        }

        $idserie = $_POST['idserie'];

        // La transacción empieza aquí para bloquear la serie y evitar correlativos duplicados (igual que facturas y boletas)
        $db = $objCompartido->getConexion();
        $db->beginTransaction();
        $stmtSerieNC = $db->prepare("SELECT id, serie, correlativo, local_id FROM serie WHERE id = ? FOR UPDATE");
        $stmtSerieNC->execute([$idserie]);
        $seriex = $stmtSerieNC->fetch(PDO::FETCH_ASSOC);
        if (!$seriex) throw new Exception("Serie no encontrada");
        $localNC = $objLocal->localDeUsuario($usuario_id);
        if (!$localNC || (int)($seriex['local_id'] ?? 0) !== (int)$localNC) {
            throw new Exception("La serie {$seriex['serie']} no pertenece a su local. Seleccione una serie de su local.");
        }

        $motivoRow = $objCompartido->getRegistroTablaParametrica('C', $_POST['motivo'])->fetch(PDO::FETCH_NAMED);
        $codmotivo = $motivoRow ? $motivoRow['codigo'] : $_POST['motivo'];

        $comprobante = [
            'tipodoc' => $_POST['tipocomp'],
            'idserie' => $idserie,
            'serie' => $seriex['serie'],
            'correlativo' => $seriex['correlativo'] + 1,
            'fecha_emision' => $_POST['fecha_emision'],
            'moneda' => $_POST['moneda'],
            'total_opgravadas' => round($op_gravadas, 2),
            'igv' => round($igv_total, 2),
            'total_opexoneradas' => round($op_exoneradas, 2),
            'total_opinafectas' => round($op_inafectas, 2),
            'total' => round($total, 2),
            'codcliente' => $idcliente,
            'tipocomp_ref' => $_POST['tipocomp_ref'],
            'serie_ref' => $_POST['serie_ref'],
            'correlativo_ref' => $_POST['correlativo_ref'],
            'codmotivo' => $codmotivo,
            'usuario_id' => $usuario_id
        ];

        // Actualizar correlativo de la serie (la fila ya está bloqueada)
        $objCompartido->actualizarSerie($idserie, $comprobante['correlativo']);

        // Generar y enviar XML
        $nombre = $emisor['ruc'] . '-' . $comprobante['tipodoc'] . '-' . $comprobante['serie'] . '-' . str_pad($comprobante['correlativo'], 8, '0', STR_PAD_LEFT);
        $generadoXML->CrearXMLNotaCredito("../xml/" . $nombre, $emisor, $cliente, $comprobante, $detalle);
        $api->EnviarComprobanteElectronico($emisor, $nombre, "../", "../xml/", "../cdr/");

        // Insertar NC
        $nota_id = $objNC->insertarNotaCredito($idemisor, $comprobante);
        $detalle_ids = $objNC->insertarDetalleNotaCredito($nota_id, $detalle);

        // Si la NC tiene una venta referenciada, liberamos stock y series
        if (isset($_POST['venta_ref_id']) && $_POST['venta_ref_id'] > 0) {
            $venta_ref_id = intval($_POST['venta_ref_id']);
            $stmtLocalRef = $db->prepare("SELECT local_id FROM venta WHERE id = ?");
            $stmtLocalRef->execute([$venta_ref_id]);
            $localVentaRef = $stmtLocalRef->fetchColumn() ?: $objLocal->localDeUsuario($usuario_id);

            // 🔥 ACTUALIZAR EL ESTADO DE LA VENTA ORIGINAL A 'anulada'
            // Esto hace que Proforma ya no la cuente como vendida sin necesidad de borrar el historial.
            $sqlUpdateVenta = "UPDATE venta SET estado_sunat = 'anulada' WHERE id = ?";
            $stmtUpdateVenta = $db->prepare($sqlUpdateVenta);
            $stmtUpdateVenta->execute([$venta_ref_id]);

            // 🔥 SOLUCIÓN AL ERROR DE COLLATION: Leer, unir en PHP y actualizar
            $sqlPagos = "SELECT id, observacion FROM pagos WHERE id_venta = ? AND estado = 'activo'";
            $stmtPagos = $db->prepare($sqlPagos);
            $stmtPagos->execute([$venta_ref_id]);
            $pagosActivos = $stmtPagos->fetchAll(PDO::FETCH_ASSOC);

            $textoAnulacion = " - Anulado por NC " . $comprobante['serie'] . '-' . $comprobante['correlativo'];

            foreach ($pagosActivos as $pago) {
                $nuevaObs = ($pago['observacion'] ?? '') . $textoAnulacion;
                $sqlUpdatePago = "UPDATE pagos SET estado = 'anulado', observacion = ? WHERE id = ?";
                $stmtUpdatePago = $db->prepare($sqlUpdatePago);
                $stmtUpdatePago->execute([$nuevaObs, $pago['id']]);
            }

            // Anular crédito si existía
            $sqlCred = "SELECT id_credito FROM pagos WHERE id_venta = ? AND id_credito IS NOT NULL LIMIT 1";
            $stmtCred = $db->prepare($sqlCred);
            $stmtCred->execute([$venta_ref_id]);
            $credito_id = $stmtCred->fetchColumn();
            if ($credito_id) {
                $db->prepare("UPDATE creditos SET estado = 'anulado' WHERE id = ?")->execute([$credito_id]);
            }

            foreach ($detalle as $i => $item) {
                // El stock vuelve en unidades de 1, según la unidad en que se vendió esa línea
                $stmtFac = $db->prepare("SELECT COALESCE(factor_unidad, 1) FROM detalle WHERE idventa = ? AND idproducto = ? LIMIT 1");
                $stmtFac->execute([$venta_ref_id, $item['codigo']]);
                $factorNC = (float)($stmtFac->fetchColumn() ?: 1);
                $objProducto->incrementarStock($item['codigo'], $item['cantidad'] * $factorNC, $localVentaRef);

                if ($item['requiere_serie'] && !empty($item['series'])) {
                    $series_numeros = $item['series'];
                    foreach ($series_numeros as $numSerie) {
                        
                        // 1. Liberar la serie en compra_detalle_series (idventa = NULL)
                        $sqlFind = "SELECT id FROM compra_detalle_series WHERE numero_serie = ? AND idventa = ?";
                        $stmtFind = $db->prepare($sqlFind);
                        $stmtFind->execute([$numSerie, $venta_ref_id]);
                        $serie_id = $stmtFind->fetchColumn();

                        if ($serie_id) {
                            $sqlUpdate = "UPDATE compra_detalle_series SET idventa = NULL WHERE id = ?";
                            $db->prepare($sqlUpdate)->execute([$serie_id]);
                        }
                    }
                    
                    // Guardamos las series en el detalle de la NC (mantiene el historial intacto)
                    if (!empty($series_numeros) && isset($detalle_ids[$i])) {
                        $objNC->insertarSeries($detalle_ids[$i], $series_numeros);
                    }
                }
            }
        }

        $db->commit();

        // 🔥 RESPONDER JSON LIMPIO
        ob_end_clean();
        echo json_encode(['success' => true, 'id_nc' => $nota_id]);

    } catch (Exception $e) {
        if (isset($db) && $db->inTransaction()) $db->rollBack();
        error_log("Error en GUARDAR_NC: " . $e->getMessage());
        
        ob_end_clean();
        echo json_encode(['success' => false, 'error' => $e->getMessage()]);
    }
    break;

    case 'GUARDAR_ND':
        $idemisor = $_POST['idemisor'];
        $emisor = $objEmisor->obtenerEmisor($idemisor)->fetch(PDO::FETCH_NAMED);

        $cliente = [
            'tipodoc' => $_POST['tipodoc'],
            'nrodoc' => $_POST['nrodoc'],
            'razon_social' => $_POST['razon_social'],
            'direccion' => $_POST['direccion'],
            'pais' => 'PE'
        ];

        $cliente_existe = $objCliente->consultarCliente($_POST['nrodoc']);
        if ($cliente_existe->rowCount() > 0) {
            $cliente_existe = $cliente_existe->fetch(PDO::FETCH_NAMED);
        } else {
            $objCliente->insertarCliente($cliente);
            $cliente_existe = $objCliente->consultarCliente($_POST['nrodoc'])->fetch(PDO::FETCH_NAMED);
        }
        $idcliente = $cliente_existe['id'];

        $carrito = $_SESSION['carrito'];
        $detalle = [];
        $igv_porcentaje = 0.18;
        $op_gravadas = 0;
        $op_exoneradas = 0;
        $op_inafectas = 0;
        $igv = 0;

        foreach ($carrito as $k => $v) {
            $producto = $objCompartido->obtenerProducto($v['codigo'])->fetch(PDO::FETCH_NAMED);
            $afectacion = $objCompartido->obtenerRegistroAfectacion($producto['codigoafectacion'])->fetch(PDO::FETCH_NAMED);

            $igv_detalle = 0;
            $factor_porcentaje = 1;
            if ($producto['codigoafectacion'] == 10) {
                $igv_detalle = $v['precio'] * $v['cantidad'] * $igv_porcentaje;
                $factor_porcentaje = 1 + $igv_porcentaje;
            }

            $itemx = [
                'item' => $k,
                'codigo' => $v['codigo'],
                'descripcion' => $v['nombre'],
                'cantidad' => $v['cantidad'],
                'valor_unitario' => $v['precio'],
                'precio_unitario' => $v['precio'] * $factor_porcentaje,
                'tipo_precio' => $producto['tipo_precio'],
                'igv' => $igv_detalle,
                'porcentaje_igv' => $igv_porcentaje * 100,
                'valor_total' => $v['precio'] * $v['cantidad'],
                'importe_total' => $v['precio'] * $v['cantidad'] * $factor_porcentaje,
                'unidad' => $v['unidad'],
                'codigo_afectacion_alt' => $producto['codigoafectacion'],
                'codigo_afectacion' => $afectacion['codigo_afectacion'],
                'nombre_afectacion' => $afectacion['nombre_afectacion'],
                'tipo_afectacion' => $afectacion['tipo_afectacion']
            ];
            $detalle[] = $itemx;

            if ($itemx['codigo_afectacion_alt'] == 10) {
                $op_gravadas += $itemx['valor_total'];
            } elseif ($itemx['codigo_afectacion_alt'] == 20) {
                $op_exoneradas += $itemx['valor_total'];
            } elseif ($itemx['codigo_afectacion_alt'] == 30) {
                $op_inafectas += $itemx['valor_total'];
            }
            $igv += $igv_detalle;
        }

        $total = $op_gravadas + $op_exoneradas + $op_inafectas + $igv;
        $idserie = $_POST['idserie'];
        $seriex = $objCompartido->obtenerSerie($idserie)->fetch(PDO::FETCH_NAMED);
        $motivo = $objCompartido->getRegistroTablaParametrica('D', $_POST['motivo'])->fetch(PDO::FETCH_NAMED);

        $comprobante = [
            'tipodoc' => $_POST['tipocomp'],
            'idserie' => $idserie,
            'serie' => $seriex['serie'],
            'correlativo' => $seriex['correlativo'] + 1,
            'fecha_emision' => $_POST['fecha_emision'],
            'moneda' => $_POST['moneda'],
            'total_opgravadas' => $op_gravadas,
            'igv' => $igv,
            'total_opexoneradas' => $op_exoneradas,
            'total_opinafectas' => $op_inafectas,
            'total' => $total,
            'total_texto' => CantidadEnLetra($total),
            'codcliente' => $idcliente,
            'tipodoc_ref' => $_POST['tipocomp_ref'],
            'serie_ref' => $_POST['serie_ref'],
            'correlativo_ref' => $_POST['correlativo_ref'],
            'codmotivo' => $_POST['motivo'],
            'descripcion' => $motivo['descripcion']
        ];

        $objCompartido->actualizarSerie($idserie, $comprobante['correlativo']);
        $nombre = $emisor['ruc'] . '-' . $comprobante['tipodoc'] . '-' . $comprobante['serie'] . '-' . $comprobante['correlativo'];
        $generadoXML->CrearXMLNotaDebito("../xml/" . $nombre, $emisor, $cliente, $comprobante, $detalle);
        $api->EnviarComprobanteElectronico($emisor, $nombre, "../", "../xml/", "../cdr/");

        $objND->insertarNotaDebito($idemisor, $comprobante);
        $nd = $objND->obtenerUltimoComprobanteId()->fetch(PDO::FETCH_NAMED);
        $objND->insertarDetalleNotaDebito($nd['id'], $detalle);

        echo "ND REGISTRADA CORRECTA";
        unset($_SESSION['carrito']); // solo se limpia el carrito; NO se cierra la sesión del usuario
        break;

    case 'ENVIO_RESUMEN':
        $idemisor = $_POST['idemisor'];
        $emisor = $objEmisor->obtenerEmisor($idemisor)->fetch(PDO::FETCH_NAMED);

        $serie = date('Ymd');
        $fila_serie = $objCompartido->obtenerSerieResumen('RC')->fetch(PDO::FETCH_NAMED);
        $correlativo = 1;
        if ($fila_serie['serie'] != $serie) {
            $objCompartido->actualizarSerieResumen('RC', $serie);
        } else {
            $correlativo = $fila_serie['correlativo'] + 1;
        }
        $objCompartido->actualizarSerie($fila_serie['id'], $correlativo);

        $cabecera = [
            "tipodoc" => "RC",
            "serie" => $serie,
            "correlativo" => $correlativo,
            "fecha_emision" => date('Y-m-d'),
            "fecha_envio" => date('Y-m-d')
        ];

        $items = [];
        $i = 1;
        foreach ($_POST['documento'] as $v) {
            $boleta = $objVenta->obtenerComprobanteId($v)->fetch(PDO::FETCH_NAMED);
            $items[] = [
                "item" => $i,
                "tipodoc" => $boleta['tipocomp'],
                "serie" => $boleta['serie'],
                "correlativo" => $boleta['correlativo'],
                "condicion" => 1,
                "moneda" => $boleta['codmoneda'],
                "importe_total" => $boleta['total'],
                "valor_total" => $boleta['op_gravadas'],
                "igv_total" => $boleta['igv'],
                "tipo_total" => "01",
                "codigo_afectacion" => "1000",
                "nombre_afectacion" => "IGV",
                "tipo_afectacion" => "VAT"
            ];
            $i++;
        }

        $nombrexml = $emisor['ruc'] . '-' . $cabecera['tipodoc'] . '-' . $cabecera['serie'] . '-' . $cabecera['correlativo'];
        $generadoXML->CrearXMLResumenDocumentos($emisor, $cabecera, $items, "../xml/" . $nombrexml);
        $ticket = $api->EnviarResumenComprobantes($emisor, $nombrexml, "../", "../xml/");
        $api->ConsultarTicket($emisor, $cabecera, $ticket, "../cdr/");
        echo 'envio realizado';
        break;

    case 'ENVIO_BAJAS':
        $idemisor = $_POST['idemisor'];
        $emisor = $objEmisor->obtenerEmisor($idemisor)->fetch(PDO::FETCH_NAMED);

        $serie = date('Ymd');
        $fila_serie = $objCompartido->obtenerSerieResumen('RA')->fetch(PDO::FETCH_NAMED);
        $correlativo = 1;
        if ($fila_serie['serie'] != $serie) {
            $objCompartido->actualizarSerieResumen('RA', $serie);
        } else {
            $correlativo = $fila_serie['correlativo'] + 1;
        }
        $objCompartido->actualizarSerie($fila_serie['id'], $correlativo);

        $cabecera = [
            "tipodoc" => "RA",
            "serie" => $serie,
            "correlativo" => $correlativo,
            "fecha_emision" => date('Y-m-d'),
            "fecha_envio" => date('Y-m-d')
        ];

        $items = [];
        $i = 1;
        foreach ($_POST['documento'] as $v) {
            $factura = $objVenta->obtenerComprobanteId($v)->fetch(PDO::FETCH_NAMED);
            $items[] = [
                "item" => $i,
                "tipodoc" => $factura["tipocomp"],
                "serie" => $factura["serie"],
                "correlativo" => $factura["correlativo"],
                "motivo" => "ERROR EN DOCUMENTO"
            ];
            $i++;
        }

        $nombrexml = $emisor['ruc'] . '-' . $cabecera['tipodoc'] . '-' . $cabecera['serie'] . '-' . $cabecera['correlativo'];
        $generadoXML->CrearXmlBajaDocumentos($emisor, $cabecera, $items, "../xml/" . $nombrexml);
        $ticket = $api->EnviarResumenComprobantes($emisor, $nombrexml, "../", "../xml/");
        $api->ConsultarTicket($emisor, $cabecera, $ticket, "../cdr/");
        echo 'envío realizado';
        break;

    case 'CONSULTAR_DOCUMENTO':
        try {
            $soapUrl = 'https://e-factura.sunat.gob.pe/ol-it-wsconscpegem/billConsultService?wsdl';
            $ruc = "10409869136";
            $tipodoc = "01";
            $serie = "F001";
            $correlativo = "234";
            $usuariosol = "AGRAORE9";
            $clavesol = "Ajog20347";

            $xml_post_string = '<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" 
                xmlns:SOAP-ENV="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ser="http://service.sunat.gob.pe" 
                xmlns:wsse="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-secext-1.0.xsd">
                    <soapenv:Header>
                        <wsse:Security>
                            <wsse:UsernameToken>
                                <wsse:Username>' . $ruc . $usuariosol . '</wsse:Username>
                                <wsse:Password>' . $clavesol . '</wsse:Password>
                            </wsse:UsernameToken>
                        </wsse:Security>
                    </soapenv:Header>
                    <soapenv:Body>
                        <ser:getStatus>
                            <rucComprobante>' . $ruc . '</rucComprobante>
                            <tipoComprobante>' . $tipodoc . '</tipoComprobante>
                            <serieComprobante>' . $serie . '</serieComprobante>
                            <numeroComprobante>' . $correlativo . '</numeroComprobante>
                        </ser:getStatus>
                    </soapenv:Body>
                </soapenv:Envelope>';

            $headers = array(
                "Content-type: text/xml;charset=\"utf-8\"",
                "Accept: text/xml",
                "Cache-Control: no-cache",
                "Pragma: no-cache",
                "SOAPAction: ",
                "Content-length: " . strlen($xml_post_string),
            );

            $ch = curl_init();
            curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, 1);
            curl_setopt($ch, CURLOPT_URL, $soapUrl);
            curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
            curl_setopt($ch, CURLOPT_HTTPAUTH, CURLAUTH_ANY);
            curl_setopt($ch, CURLOPT_TIMEOUT, 30);
            curl_setopt($ch, CURLOPT_POST, true);
            curl_setopt($ch, CURLOPT_POSTFIELDS, $xml_post_string);
            curl_setopt($ch, CURLOPT_HTTPHEADER, $headers);
            curl_setopt($ch, CURLOPT_CAINFO, dirname(__FILE__) . "/../cacert.pem");

            $response = curl_exec($ch);
            curl_close($ch);
            echo "<pre>" . htmlspecialchars(print_r($response, true)) . "</pre>";
        } catch (Exception $e) {
            echo "SUNAT ESTA FUERA SERVICIO: " . $e->getMessage();
        }
        break;

            case 'OBTENER_SERIES_DISPONIBLES':
        $producto_id = $_POST['producto_id'] ?? 0;
        if (!$producto_id) {
            echo json_encode([]);
            break;
        }
        
        $db = $objCompartido->getConexion();
        $localSeries = $objLocal->localDeUsuario($_SESSION['usuario_id'] ?? 0) ?: 0;
        
        $sqlSeries = "SELECT cds.id, cds.numero_serie
                      FROM compra_detalle_series cds
                      INNER JOIN compra_detalle cd ON cd.id = cds.compra_detalle_id
                      WHERE cd.producto_id = ? AND cds.local_id = ?";
        $stmt = $db->prepare($sqlSeries);
        $stmt->execute([$producto_id, $localSeries]);
        $todasLasSeries = $stmt->fetchAll(PDO::FETCH_ASSOC);

        $sqlVendidas = "SELECT DISTINCT vds.numero_serie
                        FROM venta_detalle_series vds
                        INNER JOIN detalle d ON d.id = vds.venta_detalle_id
                        INNER JOIN venta v ON d.idventa = v.id
                        WHERE d.idproducto = ? 
                          AND v.eliminado = 0 
                          AND v.estado_sunat NOT IN ('rechazada', 'anulada_por_nc', 'anulada')";
        $stmt = $db->prepare($sqlVendidas);
        $stmt->execute([$producto_id]);
        $vendidas = $stmt->fetchAll(PDO::FETCH_COLUMN, 0);

        $disponibles = [];
        foreach ($todasLasSeries as $serie) {
            if (!in_array($serie['numero_serie'], $vendidas)) {
                $disponibles[] = $serie;
            }
        }
        
        echo json_encode($disponibles);
        break;

    case 'ELIMINAR_VENTA':
        $id = $_POST['id'];
        $db = $objCompartido->getConexion();
        $db->beginTransaction();
        try {
            // Verificar que la venta exista y no esté ya eliminada
            $venta = $objVenta->obtenerVentaPorId($id);
            if (!$venta || $venta['eliminado'] == 1) {
                throw new Exception("Venta no existe o ya fue eliminada");
            }

            $detalle = $objVenta->obtenerDetalleVenta($id);
            foreach ($detalle as $item) {
                // Restaurar stock
                $objProducto->incrementarStock($item['idproducto'], $item['cantidad_base'] ?? $item['cantidad'], $venta['local_id'] ?? null);
                // Liberar series si el producto las requiere
                if ($item['requiere_serie']) {
                    $sqlSeries = "UPDATE compra_detalle_series SET idventa = NULL WHERE idventa = ?";
                    $stmt = $db->prepare($sqlSeries);
                    $stmt->execute([$id]);
                    // Nota: No se eliminan los registros de venta_detalle_series (quedan como histórico)
                }
            }
            // Marcar venta como eliminada (soft delete)
            $objVenta->eliminarVenta($id);  // Debe actualizar eliminado=1
            $db->commit();
            echo "ok";
        } catch (Exception $e) {
            $db->rollBack();
            echo "error: " . $e->getMessage();
        }
        break;

        case 'BUSCAR_PRODUCTOS_ACTIVOS':
    // 🔥 BLINDAJE PARA EVITAR QUE ERRORES DE PHP ROMPAN EL JSON
    while (ob_get_level() > 0) { ob_end_clean(); }
    ob_start();
    ini_set('display_errors', '0');
    header('Content-Type: application/json; charset=utf-8');

    try {
        $filtro = trim($_POST['filtro'] ?? '');
        $filtro_serie = trim($_POST['filtro_serie'] ?? '');
        $db = $objCompartido->getConexion();
        $localId = $objLocal->localDeUsuario($_SESSION['usuario_id'] ?? 0) ?: 0;

        if ($filtro_serie !== '') {
            // Búsqueda por número de serie
            $sql = "SELECT DISTINCT p.*
                    FROM producto p
                    INNER JOIN compra_detalle cd ON p.codigo = cd.producto_id
                    INNER JOIN compra_detalle_series cds ON cd.id = cds.compra_detalle_id
                    WHERE p.estado = 1
                      AND cds.idventa IS NULL
                      AND cds.local_id = :local
                      AND cds.numero_serie LIKE :serie
                    ORDER BY p.nombre
                    LIMIT 100";
            $stmt = $db->prepare($sql);
            $stmt->bindValue(':local', $localId, PDO::PARAM_INT);
            $stmt->bindValue(':serie', '%' . $filtro_serie . '%');
            $stmt->execute();
            $productos = $stmt->fetchAll(PDO::FETCH_ASSOC);
        } else {
            // Búsqueda normal
            $condiciones = [];
            $params = [];
            if ($filtro !== '') {
                $like = '%' . $filtro . '%';
                $condiciones[] = 'p.nombre LIKE :f_nombre';
                $params[':f_nombre'] = $like;
                $condiciones[] = 'CAST(p.codigo AS CHAR) LIKE :f_codigo';
                $params[':f_codigo'] = $like;
                $condiciones[] = 'p.codigointerno LIKE :f_ci';
                $params[':f_ci'] = $like;
                $condiciones[] = 'p.descripcion LIKE :f_desc';
                $params[':f_desc'] = $like;
            }
            $whereTexto = $condiciones ? '(' . implode(' OR ', $condiciones) . ')' : '1=1';

            $sql = "SELECT p.* FROM producto p
                    WHERE p.estado = 1 AND $whereTexto
                    ORDER BY p.nombre
                    LIMIT 100";
            $stmt = $db->prepare($sql);
            foreach ($params as $k => $v) {
                $stmt->bindValue($k, $v);
            }
            $stmt->execute();
            $productos = $stmt->fetchAll(PDO::FETCH_ASSOC);
        }

        foreach ($productos as &$p) {
            $p['stock_total'] = $p['stock_actual'];
            if ($p['requiere_serie']) {
                // Para productos con serie, contamos las series disponibles
                $sqlTodas = "SELECT cds.id, cds.numero_serie
                             FROM compra_detalle_series cds
                             INNER JOIN compra_detalle cd ON cd.id = cds.compra_detalle_id
                             WHERE cd.producto_id = ? AND cds.local_id = ?";
                $stmtTodas = $db->prepare($sqlTodas);
                $stmtTodas->execute([$p['codigo'], $localId]);
                $todasSeries = $stmtTodas->fetchAll(PDO::FETCH_ASSOC);

                $sqlVend = "SELECT DISTINCT vds.numero_serie
                            FROM venta_detalle_series vds
                            INNER JOIN detalle d ON d.id = vds.venta_detalle_id
                            INNER JOIN venta v ON d.idventa = v.id
                            WHERE d.idproducto = ?
                              AND v.eliminado = 0
                              AND v.estado_sunat NOT IN ('rechazada', 'anulada_por_nc', 'anulada')";
                $stmtVend = $db->prepare($sqlVend);
                $stmtVend->execute([$p['codigo']]);
                $vendidas = $stmtVend->fetchAll(PDO::FETCH_COLUMN, 0);

                $disponibles = [];
                foreach ($todasSeries as $serie) {
                    if (!in_array($serie['numero_serie'], $vendidas)) {
                        $disponibles[] = $serie;
                    }
                }
                $p['series'] = $disponibles;
                $p['stock_actual'] = count($p['series']);
            } else {
                // 🔥 PARA PRODUCTOS SIN SERIE: Calculamos el stock real (Compras - Proformas)
                $p['series'] = [];
                
                // Filtro por local si está seleccionado
                $filtroLocC = $localId > 0 ? " AND c.local_id = $localId" : "";
                $filtroLocV = $localId > 0 ? " AND v.local_id = $localId" : "";
                
                $sqlStockReal = "
                    SELECT 
                        COALESCE((SELECT SUM(COALESCE(cd.cantidad_base, cd.cantidad * COALESCE(cd.factor_unidad, 1))) FROM compra_detalle cd INNER JOIN compra c ON cd.compra_id = c.id WHERE cd.producto_id = ? $filtroLocC), 0)
                        - 
                        COALESCE((SELECT SUM(COALESCE(d.cantidad_base, d.cantidad * COALESCE(d.factor_unidad, 1))) FROM detalle d INNER JOIN venta v ON d.idventa = v.id WHERE d.idproducto = ? AND v.tipocomp = '10' AND v.eliminado = 0 AND COALESCE(v.venta_convertida_id, 0) = 0 $filtroLocV), 0)
                ";
                $stmtStock = $db->prepare($sqlStockReal);
                $stmtStock->execute([$p['codigo'], $p['codigo']]);
                $p['stock_actual'] = (float)$stmtStock->fetchColumn();
            }
        }

        ob_end_clean();
        echo json_encode($productos);

    } catch (Exception $e) {
        ob_end_clean();
        echo json_encode(['error' => $e->getMessage()]);
    }
    break;

            case 'BUSCAR_COMPROBANTE_REFERENCIA':
        // Forzamos a que si hay un error de PHP, nos lo muestre
        ini_set('display_errors', 1);
        error_reporting(E_ALL);

        $tipo = $_POST['tipo'] ?? '';
        $serie = $_POST['serie'] ?? '';
        $numero = $_POST['correlativo'] ?? 0;

        $db = $objCompartido->getConexion();

        // 1. Buscar la venta
        $sqlVenta = "SELECT v.*, 
                            c.tipodoc as cliente_tipodoc, 
                            c.nrodoc as cliente_nrodoc, 
                            c.razon_social as cliente_razon_social, 
                            c.direccion as cliente_direccion
                     FROM venta v
                     INNER JOIN cliente c ON v.codcliente = c.id
                     WHERE v.tipocomp = ? AND v.serie = ? AND v.correlativo = ?";
        $stmtVenta = $db->prepare($sqlVenta);
        $stmtVenta->execute([$tipo, $serie, $numero]);
        $venta = $stmtVenta->fetch(PDO::FETCH_ASSOC);

        if (!$venta) {
            echo json_encode(['error' => 'Comprobante B004-52 no encontrado en la base de datos.']);
            break;
        }

        // 2. Buscar el detalle
        $sqlDetalle = "SELECT d.* FROM detalle d WHERE d.idventa = ?";
        $stmtDetalle = $db->prepare($sqlDetalle);
        $stmtDetalle->execute([$venta['id']]);
        $detalle = $stmtDetalle->fetchAll(PDO::FETCH_ASSOC);

        // 3. Enriquecer el detalle (esto es lo que pudo haber fallado)
        foreach ($detalle as &$item) {
            $prod = $objCompartido->obtenerProducto($item['idproducto'])->fetch(PDO::FETCH_NAMED);
            $item['producto_nombre'] = $prod ? $prod['nombre'] : 'Producto ' . $item['idproducto'];
            $item['codigoafectacion'] = $prod ? $prod['codigoafectacion'] : '10';

            $sqlSeries = "SELECT numero_serie FROM venta_detalle_series WHERE venta_detalle_id = ?";
            $stmtSeries = $db->prepare($sqlSeries);
            $stmtSeries->execute([$item['id']]);
            $item['series'] = $stmtSeries->fetchAll(PDO::FETCH_ASSOC);
        }

        // 4. Responder
        $respuesta = [
            'venta_id' => $venta['id'],
            'cliente' => [
                'tipodoc' => $venta['cliente_tipodoc'],
                'nrodoc' => $venta['cliente_nrodoc'],
                'razon_social' => $venta['cliente_razon_social'],
                'direccion' => $venta['cliente_direccion']
            ],
            'detalle' => $detalle
        ];

        echo json_encode($respuesta);
        break;

        case 'LISTAR_VENTAS_FILTRADO':
        $fecha_desde = $_POST['fecha_desde'] ?? '';
        $fecha_hasta = $_POST['fecha_hasta'] ?? '';
        if (empty($fecha_desde) || empty($fecha_hasta)) {
            echo json_encode(['error' => 'Fechas no válidas']);
            break;
        }
        $ventas = $objVenta->listarVentasYNotasCreditoPorFechas($fecha_desde, $fecha_hasta);
        $esAdmin = ($_SESSION['rol'] ?? '') === 'admin';
        $db = $objCompartido->getConexion();

        // Precargar formas de pago por venta (una sola consulta para todo el listado)
        $formasPorVenta = [];
        $idsVenta = [];
        foreach ($ventas as $c) {
            if (($c['origen'] ?? '') === 'venta') $idsVenta[] = (int)$c['id'];
        }
        if ($idsVenta) {
            $in = implode(',', array_fill(0, count($idsVenta), '?'));
            $stFp = $db->prepare("SELECT venta_id, forma, monto, nro_operacion, archivo, archivo_nombre
                                  FROM venta_formas_pago WHERE venta_id IN ($in) ORDER BY id ASC");
            $stFp->execute($idsVenta);
            foreach ($stFp->fetchAll(PDO::FETCH_ASSOC) as $fp) {
                $formasPorVenta[(int)$fp['venta_id']][] = $fp;
            }
        }

        $data = [];
        foreach ($ventas as $c) {
            $eliminado = !empty($c['eliminado']);
            $esVenta   = ($c['origen'] ?? '') === 'venta';

            // Tipo de comprobante
            if (!$esVenta) {
                $tipo = 'Nota de Crédito';
            } else {
                $tipo = ($c['tipocomp'] == '01') ? 'Factura'
                      : (($c['tipocomp'] == '03') ? 'Boleta'
                      : (($c['tipocomp'] == '10') ? 'Proforma' : $c['tipocomp']));
            }

            // Estado SUNAT
            if ($eliminado) {
                $estado_html = '<span class="badge badge-danger">Eliminado</span>';
            } elseif ($esVenta) {
                $estado = $c['estado_sunat'] ?? 'pendiente';
                $badge = ['aceptada'=>'success','rechazada'=>'danger','no_recibida'=>'warning','convertida'=>'info','anulada'=>'dark'][$estado] ?? 'secondary';
                $estado_html = '<span class="badge badge-'.$badge.'">'.ucfirst($estado).'</span>';
            } else {
                $estado_html = 'N/A';
            }

            $tipocomp = $c['tipocomp'] ?? '';
            $acciones = '<button class="btn btn-info btn-sm" onclick="verPDF(\''.$c['origen'].'\', '.$c['id'].', \''.$tipocomp.'\')"><i class="fas fa-file-pdf"></i></button>';

            if (!$eliminado) {
                if ($tipocomp == '10') {
                    if (empty($c['venta_convertida_id'])) {
                        $acciones .= ' <button class="btn btn-success btn-sm" onclick="facturarProforma('.$c['id'].')" title="Emitir factura"><i class="fas fa-file-invoice"></i> Factura</button>';
                        $acciones .= ' <button class="btn btn-primary btn-sm" onclick="boletearProforma('.$c['id'].')" title="Emitir boleta"><i class="fas fa-receipt"></i> Boleta</button>';
                        $acciones .= ' <button class="btn btn-danger btn-sm" onclick="eliminarProforma('.$c['id'].')"><i class="fas fa-trash"></i> Eliminar</button>';
                    } else {
                        $acciones .= ' <span class="badge badge-secondary">Convertida a '.htmlspecialchars($c['convertida_a'] ?? '').'</span>';
                    }
                } elseif ($tipocomp == '01' || $tipocomp == '03') {
                    if ($esVenta && ($c['estado_sunat'] ?? 'pendiente') != 'aceptada') {
                        $acciones .= ' <button class="btn btn-warning btn-sm" onclick="reenviarVenta('.$c['id'].')"><i class="fas fa-sync-alt"></i> Reenviar</button>';
                    }
                }
            }

            // ---- ENTREGA ----
            $entrega_html = '—';
            if ($esVenta) {
                $tipoEnt = $c['entrega_tipo'] ?? null;
                if ($tipoEnt === 'LOCAL') {
                    $entrega_html = '<span class="badge badge-info"><i class="fas fa-store"></i> LOCAL</span>';
                } elseif ($tipoEnt === 'DELIVERY') {
                    $entrega_html = '<span class="badge badge-warning"><i class="fas fa-truck"></i> DELIVERY</span>';
                } else {
                    $entrega_html = '<span class="text-muted">—</span>';
                }
                $entrega_html .= ' <button class="btn btn-xs btn-outline-secondary" onclick="verEntrega('.(int)$c['id'].')" title="Ver detalle de entrega"><i class="fas fa-eye"></i></button>';
            }

            // ---- FORMA DE PAGO ----
            $pago_html = '—';
            if ($esVenta) {
                $formas = $formasPorVenta[(int)$c['id']] ?? [];
                $primera = $formas[0]['forma'] ?? ($c['forma_pago'] ?? '');
                $tieneArchivo = false;
                foreach ($formas as $f) { if (!empty($f['archivo'])) { $tieneArchivo = true; break; } }

                $pago_html = ($primera ? '<span>'.htmlspecialchars($primera).'</span>' : '<span class="text-muted">—</span>');
                $pago_html .= ' <button class="btn btn-xs btn-outline-primary" onclick="verFormasPago('.(int)$c['id'].')" title="Ver formas de pago"><i class="fas fa-list"></i></button>';
                if ($tieneArchivo) {
                    $pago_html .= ' <button class="btn btn-xs btn-outline-dark" onclick="verArchivoPago('.(int)$c['id'].')" title="Ver comprobante adjunto"><i class="fas fa-paperclip"></i></button>';
                }
            }

            // ---- PAGO VERIFICADO ----
            $pago_verificado_html = '—';
            if ($esVenta && !$eliminado) {
                if (!empty($c['pago_verificado'])) {
                    $fechaVer = !empty($c['pago_verificado_at']) ? date('d/m/Y H:i', strtotime($c['pago_verificado_at'])) : '';
                    $pago_verificado_html = '<span class="badge badge-pago-si"><i class="fas fa-check"></i> Sí</span>'
                        . ($fechaVer ? '<br><small class="text-muted">'.$fechaVer.'</small>' : '');
                    if ($esAdmin) {
                        $pago_verificado_html .= ' <button class="btn btn-xs btn-outline-secondary" onclick="verificarPago('.(int)$c['id'].', 0)" title="Quitar verificación"><i class="fas fa-undo"></i></button>';
                    }
                } else {
                    $pago_verificado_html = '<span class="badge badge-pago-pend"><i class="fas fa-clock"></i> Pendiente</span>'
                        . ' <button class="btn btn-xs btn-success" onclick="verificarPago('.(int)$c['id'].', 1)" title="Marcar pago verificado"><i class="fas fa-check"></i></button>';
                }
            }

            $fila = [
                'id'                    => $c['id'],
                'tipo'                  => $tipo,
                'serie_numero'          => $c['serie'] . '-' . $c['correlativo'],
                'fecha_emision'         => $c['fecha_emision'],
                'cliente_nombre'        => $c['cliente_nombre'] ?? '',
                'total'                 => number_format((float)$c['total'], 2),
                'usuario_nombre'        => $c['usuario_nombre'] ?? '',
                'entrega_html'          => $entrega_html,
                'pago_html'             => $pago_html,
                'pago_verificado_html'  => $pago_verificado_html,
                'estado_html'           => $estado_html,
                'acciones_html'         => $acciones
            ];
            if ($esAdmin) {
                $fila['local_nombre'] = $c['local_nombre'] ?? '—';
            }
            $data[] = $fila;
        }
        echo json_encode(['data' => $data]);
        break;

        case 'OBTENER_ENTREGA_VENTA':
        try {
            $id = (int)($_POST['id'] ?? 0);
            $db = $objCompartido->getConexion();
            $st = $db->prepare("
                SELECT v.entrega_tipo, v.entrega_local_id, v.entrega_detalle,
                       l.nombre AS entrega_local_nombre
                FROM venta v
                LEFT JOIN locales l ON l.id = v.entrega_local_id
                WHERE v.id = ? AND v.eliminado = 0
            ");
            $st->execute([$id]);
            $row = $st->fetch(PDO::FETCH_ASSOC);
            if (!$row) {
                echo json_encode(['success' => false, 'error' => 'Venta no encontrada']);
                break;
            }
            // Validación de local para no-admin
            if (($_SESSION['rol'] ?? '') !== 'admin') {
                $localUsr = (int)$objLocal->localDeUsuario($_SESSION['usuario_id'] ?? 0);
                $stL = $db->prepare("SELECT local_id FROM venta WHERE id = ?");
                $stL->execute([$id]);
                if ((int)$stL->fetchColumn() !== $localUsr) {
                    echo json_encode(['success' => false, 'error' => 'La venta pertenece a otro local']);
                    break;
                }
            }
            echo json_encode(['success' => true, 'data' => $row]);
        } catch (Exception $e) {
            echo json_encode(['success' => false, 'error' => $e->getMessage()]);
        }
        break;

    case 'LISTAR_FORMAS_PAGO_VENTA':
        try {
            $id = (int)($_POST['id'] ?? 0);
            $db = $objCompartido->getConexion();
            // Permiso: admin o dueño del local
            if (($_SESSION['rol'] ?? '') !== 'admin') {
                $localUsr = (int)$objLocal->localDeUsuario($_SESSION['usuario_id'] ?? 0);
                $stL = $db->prepare("SELECT local_id FROM venta WHERE id = ?");
                $stL->execute([$id]);
                if ((int)$stL->fetchColumn() !== $localUsr) {
                    echo json_encode(['success' => false, 'error' => 'La venta pertenece a otro local']);
                    break;
                }
            }
            $st = $db->prepare("
                SELECT id, forma, monto, nro_operacion, archivo, archivo_nombre, created_at
                FROM venta_formas_pago
                WHERE venta_id = ?
                ORDER BY id ASC
            ");
            $st->execute([$id]);
            echo json_encode(['success' => true, 'data' => $st->fetchAll(PDO::FETCH_ASSOC)]);
        } catch (Exception $e) {
            echo json_encode(['success' => false, 'error' => $e->getMessage()]);
        }
        break;

        case 'DESCARGAR_ARCHIVO_PAGO':
        // 1. Obtener ID (puede venir por GET o POST)
        $idFormaPago = (int)($_REQUEST['id'] ?? 0);
        if ($idFormaPago <= 0) {
            http_response_code(400);
            exit('ID no válido');
        }

        $db = $objCompartido->getConexion();
        
        // 2. Buscar el archivo y verificar a qué venta/local pertenece
        $sql = "SELECT fp.archivo, fp.archivo_nombre, v.local_id, v.eliminado
                FROM venta_formas_pago fp
                INNER JOIN venta v ON v.id = fp.venta_id
                WHERE fp.id = ?";
        $st = $db->prepare($sql);
        $st->execute([$idFormaPago]);
        $row = $st->fetch(PDO::FETCH_ASSOC);

        if (!$row || empty($row['archivo'])) {
            http_response_code(404);
            exit('Archivo no encontrado');
        }

        // 3. Validar permisos (Admin o dueño del local)
        $esAdmin = ($_SESSION['rol'] ?? '') === 'admin';
        if (!$esAdmin) {
            $localUsr = (int)$objLocal->localDeUsuario($_SESSION['usuario_id'] ?? 0);
            if ($localUsr <= 0 || (int)$row['local_id'] !== $localUsr) {
                http_response_code(403);
                exit('No autorizado para ver este archivo');
            }
        }

        // 4. Resolver la ruta física del archivo
        // Se guardó en: controlador/../../uploads/pagos/
        $dirPagos = realpath(__DIR__ . '/../../uploads/pagos');
        if ($dirPagos === false) {
            http_response_code(500);
            exit('Directorio de archivos no disponible');
        }

        // Evitar path traversal
        $nombreArchivo = basename($row['archivo']);
        $rutaFisica = $dirPagos . DIRECTORY_SEPARATOR . $nombreArchivo;

        if (!is_file($rutaFisica) || strpos(realpath($rutaFisica), $dirPagos . DIRECTORY_SEPARATOR) !== 0) {
            http_response_code(404);
            exit('Archivo no encontrado en disco');
        }

                // 5. Servir el archivo
        $mimes = [
            'pdf'  => 'application/pdf',
            'jpg'  => 'image/jpeg',
            'jpeg' => 'image/jpeg',
            'png'  => 'image/png',
            'webp' => 'image/webp',
        ];
        $ext = strtolower(pathinfo($rutaFisica, PATHINFO_EXTENSION));
        $mime = $mimes[$ext] ?? 'application/octet-stream';

        $nombreDescarga = $row['archivo_nombre'] ?: $nombreArchivo;
        $nombreDescarga = preg_replace('/[\r\n"]+/', '', $nombreDescarga); // Sanitizar

        // Limpiar buffer para que el archivo no se corrompa con espacios o warnings
        while (ob_get_level() > 0) { ob_end_clean(); }

        header('Content-Type: ' . $mime);
        header('Content-Length: ' . filesize($rutaFisica));
        header('Content-Disposition: inline; filename="' . $nombreDescarga . '"');
        header('X-Content-Type-Options: nosniff');
        
        readfile($rutaFisica);
        exit; // 🔥 ESTO ES CLAVE: detiene el script para que no siga al siguiente case

    case 'REGISTRAR_PAGO_CONTADO':
        error_log("=== REGISTRAR_PAGO_CONTADO ===");
        $id_venta = $_POST['id_venta'] ?? 0;
        if (!$id_venta) {
            echo json_encode(['success' => false, 'error' => 'ID de venta no proporcionado']);
            break;
        }
        
        // Verificar si ya existe un pago para evitar duplicados
        $db = $objCompartido->getConexion();
        $sqlCheck = "SELECT id FROM pagos WHERE id_venta = ? AND tipo_pago = 'contado' AND estado = 'activo' LIMIT 1";
        $stmtCheck = $db->prepare($sqlCheck);
        $stmtCheck->execute([$id_venta]);
        $pagoExistente = $stmtCheck->fetch();
        
        if ($pagoExistente) {
            error_log("Ya existe un pago para venta ID: $id_venta");
            echo json_encode(['success' => true, 'id_pago' => $pagoExistente['id'], 'mensaje' => 'El pago ya estaba registrado']);
            break;
        }
        
        $venta = $objVenta->obtenerVentaPorId($id_venta);
        if (!$venta) {
            echo json_encode(['success' => false, 'error' => 'Venta no encontrada']);
            break;
        }
        $comprobante = $venta['serie'] . '-' . $venta['correlativo'];
        
        try {
            $sql = "INSERT INTO pagos (id_venta, fecha_pago, monto, tipo_pago, comprobante, cliente_nombre, cliente_doc, moneda, observacion, estado)
                    VALUES (?, CURDATE(), ?, 'contado', ?, ?, ?, ?, 'Pago contado', 'activo')";
            $stmt = $db->prepare($sql);
            $stmt->execute([
                $id_venta,
                $venta['total'],
                $comprobante,
                $venta['cliente_razon_social'] ?? 'Cliente no registrado',
                $venta['cliente_nrodoc'] ?? 'S/D',
                $venta['codmoneda'] ?? 'PEN'
            ]);
            $id_pago = $db->lastInsertId();
            error_log("Pago contado registrado manualmente ID: $id_pago para venta ID: $id_venta");
            echo json_encode(['success' => true, 'id_pago' => $id_pago]);
        } catch (Exception $e) {
            error_log("Error en REGISTRAR_PAGO_CONTADO: " . $e->getMessage());
            echo json_encode(['success' => false, 'error' => 'Error al insertar pago: ' . $e->getMessage()]);
        }
        break;

    case 'BUSCAR_VENTA_POR_ID':
        $id_venta = $_POST['id_venta'] ?? 0;
        if (!$id_venta) {
            echo json_encode(['error' => 'ID no válido']);
            break;
        }
        $venta = $objVenta->obtenerVentaPorId($id_venta);
        if ($venta) {
            echo json_encode(['data' => [
                'serie' => $venta['serie'],
                'correlativo' => $venta['correlativo']
            ]]);
        } else {
            echo json_encode(['error' => 'Venta no encontrada']);
        }
        break;

    case 'LISTAR_PAGOS_RECIBIDOS_TABLA_PAGOS_RECIBIDOS':
    try {
    $fecha_desde = $_POST['fecha_desde'] ?? '';
    $fecha_hasta = $_POST['fecha_hasta'] ?? '';
    $doc_cliente = $_POST['doc_cliente'] ?? '';
    $comprobante_pago = $_POST['comprobante'] ?? '';

    $db = $objCompartido->getConexion();

    $sql = "SELECT p.*, v.serie as venta_serie, v.correlativo as venta_correlativo, c.razon_social as cliente_razon
            FROM pagos p
            LEFT JOIN venta v ON p.id_venta = v.id
            LEFT JOIN cliente c ON (v.codcliente = c.id OR CONVERT(p.cliente_doc USING utf8mb4) COLLATE utf8mb4_general_ci = CONVERT(c.nrodoc USING utf8mb4) COLLATE utf8mb4_general_ci)
            WHERE 1=1";
    $params = [];

    // Ya no se filtra por estado (se muestran todos)
    if ($fecha_desde && $fecha_hasta) {
        $sql .= " AND p.fecha_pago BETWEEN ? AND ?";
        $params[] = $fecha_desde;
        $params[] = $fecha_hasta;
    }
    if ($doc_cliente) {
        $sql .= " AND (p.cliente_doc LIKE ? OR c.nrodoc LIKE ?)";
        $params[] = "%$doc_cliente%";
        $params[] = "%$doc_cliente%";
    }
    if ($comprobante_pago) {
        $sql .= " AND p.comprobante LIKE ?";
        $params[] = "%$comprobante_pago%";
    }
    $sql .= " ORDER BY p.fecha_pago DESC, p.id DESC";

    $stmt = $db->prepare($sql);
    $stmt->execute($params);
    $pagos = $stmt->fetchAll(PDO::FETCH_ASSOC);

    $data = [];
    foreach ($pagos as $p) {
        $tipos = [
            'contado' => '<span class="badge badge-success">Contado</span>',
            'cuota_inicial' => '<span class="badge badge-info">Cuota Inicial</span>',
            'amortizacion' => '<span class="badge badge-warning">Amortización</span>',
            'cuota_completa' => '<span class="badge badge-primary">Cuota Crédito</span>'
        ];
        $tipo_html = $tipos[$p['tipo_pago']] ?? '<span class="badge badge-secondary">Otro</span>';

        $acciones = '<a href="/allmex/ApiFacturacion/pdfPagoContado.php?id=' . $p['id'] . '" class="btn btn-info btn-sm" target="_blank"><i class="fas fa-file-pdf"></i> PDF</a>';
        if (isset($_SESSION['rol']) && $_SESSION['rol'] == 'admin') {
            $acciones .= ' <button class="btn btn-danger btn-xs" onclick="eliminarPago(' . $p['id'] . ')" title="Eliminar pago"><i class="fas fa-trash"></i></button>';
        }

        $data[] = [
            'id' => $p['id'],
            'fecha_pago' => $p['fecha_pago'],
            'cliente_nombre' => $p['cliente_nombre'] ?? $p['cliente_razon'] ?? 'N/A',
            'cliente_doc' => $p['cliente_doc'],
            'monto_formato' => number_format(floatval($p['monto']), 2),
            'moneda' => $p['moneda'],
            'tipo_pago_html' => $tipo_html,
            'comprobante' => $p['comprobante'],
            'observacion' => $p['observacion'],
            'estado' => $p['estado'],
            'id_credito' => $p['id_credito'],
            'id_cuota_credito' => $p['id_cuota_credito'],
            'acciones_html' => $acciones
        ];
    }
    echo json_encode(['data' => $data]);
    } catch (Exception $e) {
        // Siempre responder JSON, para que la pantalla muestre el motivo real
        echo json_encode(['data' => [], 'error' => $e->getMessage()]);
    }
    break;

    case 'BUSCAR_VENTAS_PARA_PAGO':
    error_log("=== BUSCAR_VENTAS_PARA_PAGO INICIADO ===");
    $criterio = trim($_POST['criterio'] ?? '');
    if (strlen($criterio) < 2) {
        echo json_encode(['data' => []]);
        break;
    }
    try {
        $db = $objCompartido->getConexion();
        if (strpos($criterio, '-') !== false) {
            $partes = explode('-', $criterio, 2);
            $serie = trim($partes[0]);
            $numero = trim($partes[1]);
            $sql = "SELECT v.id, 
                           CONCAT(v.serie, '-', v.correlativo) as comprobante,
                           v.fecha_emision as fecha,
                           COALESCE(c.razon_social, 'Cliente no registrado') as cliente,
                           v.total,
                           v.codmoneda as moneda,
                           (SELECT COUNT(*) FROM pagos WHERE id_venta = v.id AND estado = 'activo') as tiene_pago
                    FROM venta v
                    LEFT JOIN cliente c ON v.codcliente = c.id
                    WHERE v.serie = ? AND v.correlativo = ?
                    ORDER BY v.fecha_emision DESC
                    LIMIT 20";
            $stmt = $db->prepare($sql);
            $stmt->execute([$serie, $numero]);
        } else {
            $like = "%$criterio%";
            $sql = "SELECT v.id, 
                           CONCAT(v.serie, '-', v.correlativo) as comprobante,
                           v.fecha_emision as fecha,
                           COALESCE(c.razon_social, 'Cliente no registrado') as cliente,
                           v.total,
                           v.codmoneda as moneda,
                           (SELECT COUNT(*) FROM pagos WHERE id_venta = v.id AND estado = 'activo') as tiene_pago
                    FROM venta v
                    LEFT JOIN cliente c ON v.codcliente = c.id
                    WHERE CONVERT(c.nrodoc USING utf8mb4) COLLATE utf8mb4_general_ci LIKE ? OR CONVERT(c.razon_social USING utf8mb4) COLLATE utf8mb4_general_ci LIKE ?
                    ORDER BY v.fecha_emision DESC
                    LIMIT 20";
            $stmt = $db->prepare($sql);
            $stmt->execute([$like, $like]);
        }
        $ventas = $stmt->fetchAll(PDO::FETCH_ASSOC);
        foreach ($ventas as &$v) {
            $v['total_raw'] = $v['total'];
            $v['total'] = number_format($v['total'], 2);
            $v['tiene_pago'] = $v['tiene_pago'] > 0;
        }
        echo json_encode(['data' => $ventas]);
    } catch (Exception $e) {
        error_log("Error en BUSCAR_VENTAS_PARA_PAGO: " . $e->getMessage());
        echo json_encode(['error' => 'Error interno: ' . $e->getMessage()]);
    }
    break;

    case 'REGISTRAR_PAGO_CONTADO_MANUAL':
        $id_venta = $_POST['id_venta'] ?? 0;
        $monto = floatval($_POST['monto'] ?? 0);
        $comprobante = trim($_POST['comprobante'] ?? '');
        $observacion = trim($_POST['observacion'] ?? '');
        if (!$id_venta || $monto <= 0) {
            echo json_encode(['success' => false, 'error' => 'Datos inválidos']);
            break;
        }
        $venta = $objVenta->obtenerVentaPorId($id_venta);
        if (!$venta) {
            echo json_encode(['success' => false, 'error' => 'Venta no encontrada']);
            break;
        }
        $cliente_nombre = $venta['cliente_razon_social'] ?? 'Cliente no registrado';
        $cliente_doc = $venta['cliente_nrodoc'] ?? 'S/D';
        $moneda = $venta['codmoneda'] ?? 'PEN';

        $db = $objCompartido->getConexion();
        // Verificar si ya tiene un pago activo
        $check = $db->prepare("SELECT id FROM pagos WHERE id_venta = ? AND estado = 'activo'");
        $check->execute([$id_venta]);
        if ($check->fetch()) {
            echo json_encode(['success' => false, 'error' => 'Esta venta ya tiene un pago registrado activo']);
            break;
        }

        $sql = "INSERT INTO pagos (id_venta, fecha_pago, cliente_nombre, cliente_doc, monto, moneda, tipo_pago, comprobante, observacion, estado)
                VALUES (?, CURDATE(), ?, ?, ?, ?, 'contado', ?, ?, 'activo')";
        $stmt = $db->prepare($sql);
        $result = $stmt->execute([$id_venta, $cliente_nombre, $cliente_doc, $monto, $moneda, $comprobante, $observacion]);
        if ($result) {
            $id_pago = $db->lastInsertId();
            echo json_encode(['success' => true, 'id_pago' => $id_pago]);
        } else {
            echo json_encode(['success' => false, 'error' => 'Error al insertar el pago']);
        }
        break;

    case 'BUSCAR_PRODUCTOS_SUGERENCIAS':
        $term = $_POST['term'] ?? '';
        if (strlen($term) < 2) {
            echo json_encode(['data' => []]);
            break;
        }
        $db = $objCompartido->getConexion();
        $sql = "SELECT codigo, nombre FROM producto WHERE estado = 1 AND (codigo LIKE :term OR nombre LIKE :term) LIMIT 10";
        $stmt = $db->prepare($sql);
        $like = "%$term%";
        $stmt->bindParam(':term', $like);
        $stmt->execute();
        $productos = $stmt->fetchAll(PDO::FETCH_ASSOC);
        echo json_encode(['data' => $productos]);
        break;

            case 'OBTENER_KARDEX_PRODUCTO':
    $codigo = $_POST['codigo'] ?? '';
    if (!$codigo) {
        echo json_encode(['error' => 'Código de producto no proporcionado']);
        break;
    }

    try {
        $db = $objCompartido->getConexion();

        // Local del kardex: el administrador elige (0 = todos); el vendedor ve siempre el de su local
        $loc = (int)($_POST['local_id'] ?? 0);
        if (($_SESSION['rol'] ?? '') !== 'admin') {
            $loc = (int)$objLocal->localDeUsuario($_SESSION['usuario_id'] ?? 0);
        }
        $localInfo = $loc > 0 ? $objLocal->obtener($loc) : null;

        $sqlProd = "SELECT codigo, nombre, unidad, cantidad_presentacion FROM producto WHERE codigo = ? AND estado = 1";
        $stmtProd = $db->prepare($sqlProd);
        $stmtProd->execute([$codigo]);
        $producto = $stmtProd->fetch(PDO::FETCH_ASSOC);
        if (!$producto) {
            echo json_encode(['error' => 'Producto no encontrado o inactivo']);
            break;
        }

        $factorProd = (int)$producto['cantidad_presentacion'] ?: 1;

        // Función auxiliar para convertir cantidad a unidades base
        $toBase = function($cant, $unidad, $factorProd) {
            if ($unidad === 'BX') return $cant * $factorProd;
            if ($unidad === 'DZN') return $cant * 12;
            return $cant; // NIU, KG, etc.
        };

        // =========================================================================
        // OBTENER MOVIMIENTOS (Se usará para armar las tablas Y calcular el stock)
        // =========================================================================

        $entradas = [];
        $salidas = [];

        // --- ENTRADAS: Compras ---
        $sqlEntradas = "SELECT c.fecha_emision, c.tipo_documento, c.serie, c.numero, COALESCE(c.proveedor_nombre, 'N/A') AS proveedor,
                            cd.cantidad AS cantidad_original, cd.precio_unitario, COALESCE(cd.unidad, p.unidad) AS unidad_mov,
                            COALESCE(cd.cantidad_base, cd.cantidad * p.cantidad_presentacion) AS base_original
                        FROM compra_detalle cd
                        INNER JOIN compra c ON cd.compra_id = c.id
                        INNER JOIN producto p ON p.codigo = cd.producto_id
                        WHERE cd.producto_id = ? AND (? = 0 OR c.local_id = ?)
                        ORDER BY c.fecha_emision DESC, c.id DESC";
        $stmtEnt = $db->prepare($sqlEntradas); $stmtEnt->execute([$codigo, $loc, $loc]);
        foreach ($stmtEnt->fetchAll(PDO::FETCH_ASSOC) as $row) {
            $entradas[] = [
                'fecha_compra' => $row['fecha_emision'], 'tipocomp' => $row['tipo_documento'],
                'serie' => $row['serie'], 'correlativo' => $row['numero'], 'proveedor' => $row['proveedor'],
                'cantidad' => $row['cantidad_original'], 'unidad' => $row['unidad_mov'], 'cantidad_base' => $row['base_original'],
                'cantidad_presentacion' => $factorProd,
                'precio_unitario' => $row['precio_unitario'], 'tipo_movimiento' => 'Compra'
            ];
        }

        // --- ENTRADAS: Traslados recibidos ---
        // Si estamos en "Todos los locales", no mostramos traslados porque el stock global no cambia
        if ($loc > 0) {
            try {
                $sqlTrInList = "SELECT t.fecha, t.id AS traslado_id, lo.nombre AS origen, ld.nombre AS destino, 
                                       td.cantidad AS cantidad_traslado, td.unidad AS unidad_traslado
                            FROM traslado_detalle td INNER JOIN traslado t ON t.id = td.traslado_id
                            INNER JOIN locales lo ON lo.id = t.local_origen_id INNER JOIN locales ld ON ld.id = t.local_destino_id
                            WHERE td.producto_id = ? AND t.estado = 'ACTIVO' AND t.local_destino_id = $loc";
                $stmtTrIn = $db->prepare($sqlTrInList); $stmtTrIn->execute([$codigo]);
                foreach ($stmtTrIn->fetchAll(PDO::FETCH_ASSOC) as $row) {
                    $base = $toBase((float)$row['cantidad_traslado'], $row['unidad_traslado'], $factorProd);
                    $entradas[] = [
                        'fecha_compra' => $row['fecha'], 'tipocomp' => 'TRASLADO', 'serie' => 'TR', 'correlativo' => str_pad($row['traslado_id'], 6, '0', STR_PAD_LEFT),
                        'proveedor' => 'Desde: ' . $row['origen'] . ' → ' . $row['destino'], 'cantidad' => $row['cantidad_traslado'],
                        'unidad' => $row['unidad_traslado'] ?: 'NIU', 'cantidad_base' => $base,
                        'cantidad_presentacion' => $factorProd,
                        'precio_unitario' => null, 'tipo_movimiento' => 'Traslado'
                    ];
                }
            } catch(Exception $e) {}
        }

        usort($entradas, function ($a, $b) { return strcmp($b['fecha_compra'], $a['fecha_compra']); });

        // --- SALIDAS: Proformas ---
        $sqlSalidas = "SELECT v.fecha_emision, v.tipocomp, v.serie, v.correlativo, COALESCE(c.razon_social, 'Cliente') AS cliente,
                d.cantidad AS cantidad_mov, d.precio_unitario, COALESCE(d.unidad, p.unidad) AS unidad_mov, COALESCE(d.cantidad_base, d.cantidad) AS base_mov
            FROM detalle d 
            INNER JOIN venta v ON d.idventa = v.id 
            INNER JOIN producto p ON p.codigo = d.idproducto 
            LEFT JOIN cliente c ON v.codcliente = c.id
            WHERE d.idproducto = ? 
              AND v.tipocomp = '10' 
              AND v.eliminado = 0 
              AND COALESCE(v.venta_convertida_id, 0) = 0
              AND (? = 0 OR v.local_id = ?) 
            ORDER BY v.fecha_emision DESC, v.id DESC";
        $stmtSal = $db->prepare($sqlSalidas); $stmtSal->execute([$codigo, $loc, $loc]);
        foreach ($stmtSal->fetchAll(PDO::FETCH_ASSOC) as $row) {
            $salidas[] = [
                'fecha_venta' => $row['fecha_emision'], 'tipocomp' => 'PROFORMA', 'serie' => $row['serie'], 'correlativo' => $row['correlativo'],
                'cliente' => $row['cliente'], 'cantidad' => $row['cantidad_mov'], 'unidad' => $row['unidad_mov'], 'cantidad_base' => $row['base_mov'],
                'cantidad_presentacion' => $factorProd,
                'precio_unitario' => $row['precio_unitario'], 'tipo_movimiento' => 'Nota de Venta'
            ];
        }

        // --- SALIDAS: Traslados enviados ---
        // Si estamos en "Todos los locales", no mostramos traslados
        if ($loc > 0) {
            try {
                $sqlTrOut = "SELECT t.fecha, t.id AS traslado_id, lo.nombre AS origen, ld.nombre AS destino, 
                                    td.cantidad AS cantidad_traslado, td.unidad AS unidad_traslado
                             FROM traslado_detalle td INNER JOIN traslado t ON t.id = td.traslado_id
                             INNER JOIN locales lo ON lo.id = t.local_origen_id INNER JOIN locales ld ON ld.id = t.local_destino_id
                             WHERE td.producto_id = ? AND t.estado = 'ACTIVO' AND t.local_origen_id = $loc";
                $stmtTrOut = $db->prepare($sqlTrOut); $stmtTrOut->execute([$codigo]);
                foreach ($stmtTrOut->fetchAll(PDO::FETCH_ASSOC) as $row) {
                    $base = $toBase((float)$row['cantidad_traslado'], $row['unidad_traslado'], $factorProd);
                    $salidas[] = [
                        'fecha_venta' => $row['fecha'], 'tipocomp' => 'TRASLADO', 'serie' => 'TR', 'correlativo' => str_pad($row['traslado_id'], 6, '0', STR_PAD_LEFT),
                        'cliente' => 'Hacia: ' . $row['destino'] . ' ← ' . $row['origen'], 'cantidad' => $row['cantidad_traslado'],
                        'unidad' => $row['unidad_traslado'] ?: 'NIU', 'cantidad_base' => $base,
                        'cantidad_presentacion' => $factorProd,
                        'precio_unitario' => null, 'tipo_movimiento' => 'Traslado'
                    ];
                }
            } catch(Exception $e) {}
        }

        usort($salidas, function ($a, $b) { return strcmp($b['fecha_venta'], $a['fecha_venta']); });

        // =========================================================================
        // CÁLCULO DE STOCK MATEMÁTICO EXACTO
        // =========================================================================
        
        // Calculamos el stock sumando y restando los movimientos de arriba
        $totalCompras = 0;
        $totalTrasladosIn = 0;
        foreach ($entradas as $e) {
            if ($e['tipo_movimiento'] == 'Compra') $totalCompras += (float)$e['cantidad_base'];
            if ($e['tipo_movimiento'] == 'Traslado') $totalTrasladosIn += (float)$e['cantidad_base'];
        }

        $totalVentas = 0;
        $totalTrasladosOut = 0;
        foreach ($salidas as $s) {
            if ($s['tipo_movimiento'] == 'Nota de Venta') $totalVentas += (float)$s['cantidad_base'];
            if ($s['tipo_movimiento'] == 'Traslado') $totalTrasladosOut += (float)$s['cantidad_base'];
        }

        $stockCalculado = $totalCompras - $totalVentas + $totalTrasladosIn - $totalTrasladosOut;
        
        $producto['stock_actual'] = $stockCalculado;
        $stockLocalCalculado = $loc > 0 ? $stockCalculado : null;

        // Devolver la respuesta a la vista
        echo json_encode([
            'producto' => $producto,
            'local_nombre' => $localInfo ? $localInfo['nombre'] : 'Todos los locales',
            'stock_local' => $stockLocalCalculado,
            'entradas' => $entradas,
            'salidas' => $salidas
        ]);

    } catch (Exception $e) {
        echo json_encode(['error' => 'Error interno del servidor: ' . $e->getMessage()]);
    }
    break;
    

        case 'GUARDAR_PROFORMA':
        // 🔥 1. BLINDAJE CONTRA WARNINGS Y OUTPUT ACCIDENTAL
        while (ob_get_level() > 0) { ob_end_clean(); }
        ob_start();
        ini_set('display_errors', '0');
        header('Content-Type: application/json; charset=utf-8');

        try {
            $usuario_id = $_SESSION['usuario_id'] ?? null;
            if (!$usuario_id) {
                throw new Exception('Usuario no autenticado');
            }

            $localId = $objLocal->localDeUsuario($usuario_id);
            if (!$localId) {
                throw new Exception('Su usuario no tiene un local asignado. Pida al administrador que se lo asigne.');
            }

            $idemisor = $_POST['idemisor'] ?? 0;
            $emisorRow = $objEmisor->obtenerEmisor($idemisor)->fetch(PDO::FETCH_NAMED);
            if (!$emisorRow) {
                throw new Exception('Emisor no encontrado');
            }
            $emisorRow['ruc'] = trim($emisorRow['ruc']);
            $emisorRow['usuario_secundario'] = trim($emisorRow['usuario_secundario']);
            $emisorRow['clave_usuario_secundario'] = trim($emisorRow['clave_usuario_secundario']);
            $emisor = $emisorRow;

            // Cliente
            $cliente = [
                'tipodoc' => $_POST['tipodoc'],
                'nrodoc' => trim($_POST['nrodoc']),
                'ruc'    => trim($_POST['nrodoc']),
                'razon_social' => $_POST['razon_social'],
                'direccion' => $_POST['direccion'],
                'pais' => 'PE'
            ];

            if ($cliente['tipodoc'] === '6' && strlen($cliente['nrodoc']) !== 11) {
                throw new Exception('El RUC del cliente debe tener 11 dígitos.');
            }

            $cliente_existe = $objCliente->consultarCliente($_POST['nrodoc']);
            if ($cliente_existe->rowCount() > 0) {
                $cliente_existe = $cliente_existe->fetch(PDO::FETCH_NAMED);
            } else {
                $objCliente->insertarCliente($cliente);
                $cliente_existe = $objCliente->consultarCliente($_POST['nrodoc'])->fetch(PDO::FETCH_NAMED);
            }
            $idcliente = $cliente_existe['id'];

            // Detalle de productos
            $producto_ids = $_POST['producto_id'] ?? [];
            $cantidades = $_POST['cantidad'] ?? [];
            $precios = $_POST['precio'] ?? [];
            $incluye_igv = isset($_POST['incluye_igv']) ? $_POST['incluye_igv'] : [];
            $series_por_fila = isset($_POST['series']) ? $_POST['series'] : [];

            $detalle = [];
            $igv_porcentaje = 0.18;
            $op_gravadas = 0;
            $op_exoneradas = 0;
            $op_inafectas = 0;
            $igv_total = 0;
            $total = 0;

            foreach ($producto_ids as $i => $prod_id) {
                $cant = floatval($cantidades[$i]);
                $precio = floatval($precios[$i]);
                $incluye = isset($incluye_igv[$i]) ? true : false;

                $producto = $objCompartido->obtenerProducto($prod_id)->fetch(PDO::FETCH_NAMED);
                if (!$producto) {
                    throw new Exception("Producto no encontrado (ID: $prod_id)");
                }
                $afectacion = $producto['codigoafectacion'];

                if ($incluye && $afectacion == '10') {
                    $neto_unitario = $precio / 1.18;
                    $igv_unitario = $neto_unitario * 0.18;
                } else {
                    $neto_unitario = $precio;
                    $igv_unitario = ($afectacion == '10') ? $neto_unitario * 0.18 : 0;
                }

                $valor_total = $cant * $neto_unitario;
                $igv_linea = $cant * $igv_unitario;
                $importe_total = $cant * ($neto_unitario + $igv_unitario);

                $series = [];
                if (isset($series_por_fila[$i]) && !empty($series_por_fila[$i])) {
                    $decoded = json_decode($series_por_fila[$i], true);
                    if (is_array($decoded)) {
                        $series = $decoded;
                    }
                }

                $requiere_serie = $producto['requiere_serie'] ? 1 : 0;

                if ($requiere_serie && empty($series)) {
                    throw new Exception($producto['nombre'] . " (código $prod_id) requiere número de serie y no se seleccionó ninguno.");
                }

                $unidades_post = is_array($_POST['unidad'] ?? null) ? $_POST['unidad'] : [];
                $unidad_sel = !empty($unidades_post[$i]) ? $unidades_post[$i] : $producto['unidad'];
                $factor_unidad = $objProducto->factorUnidad($producto, $unidad_sel);
                if ($factor_unidad === null) {
                    throw new Exception("«{$producto['nombre']}» no se puede vender en la unidad $unidad_sel.");
                }
                $cantidad_base = round($cant * $factor_unidad, 2);

                $detalle[] = [
                    'item' => $i + 1,
                    'codigo' => $prod_id,
                    'descripcion' => $producto['nombre'],
                    'cantidad' => $cant,
                    'valor_unitario' => round($neto_unitario, 2),
                    'precio_unitario' => round($neto_unitario + $igv_unitario, 2),
                    'tipo_precio' => $producto['tipo_precio'],
                    'igv' => round($igv_linea, 2),
                    'porcentaje_igv' => $igv_porcentaje * 100,
                    'valor_total' => round($valor_total, 2),
                    'importe_total' => round($importe_total, 2),
                    'unidad' => $unidad_sel, 'factor_unidad' => $factor_unidad, 'cantidad_base' => $cantidad_base,
                    'codigo_afectacion_alt' => $producto['codigoafectacion'],
                    'codigo_afectacion' => $afectacion == '10' ? '1000' : ($afectacion == '20' ? '9997' : '9998'),
                    'nombre_afectacion' => $afectacion == '10' ? 'IGV' : ($afectacion == '20' ? 'EXO' : 'INA'),
                    'tipo_afectacion' => $afectacion == '10' ? 'VAT' : ($afectacion == '20' ? 'VAT' : 'FRE'),
                    'requiere_serie' => $requiere_serie,
                    'series' => $series
                ];

                if ($afectacion == '10') $op_gravadas += $valor_total;
                elseif ($afectacion == '20') $op_exoneradas += $valor_total;
                elseif ($afectacion == '30') $op_inafectas += $valor_total;

                $igv_total += $igv_linea;
                $total += $importe_total;
            }

            $idserie = $_POST['idserie'];
            
            // 🔥 LÓGICA DE SALDO POR PAGAR 🔥
            $formas_pago_post = $_POST['pago_forma'] ?? [];
            $montos_pago_post = $_POST['pago_monto'] ?? [];
            $nros_operacion_post = $_POST['pago_operacion'] ?? [];

            $monto_pendiente = 0;
            $formas_reales = [];
            $suma_pagos = 0;

            foreach ($formas_pago_post as $i => $forma) {
                $monto = floatval($montos_pago_post[$i] ?? 0);
                if ($forma === 'Saldo por pagar') {
                    $monto_pendiente = $monto;
                } else {
                    $suma_pagos += $monto;
                    $formas_reales[] = [
                        'forma' => $forma,
                        'monto' => $monto,
                        'nro_operacion' => $nros_operacion_post[$i] ?? ''
                    ];
                }
            }

            $forma_pago_cabecera = ($monto_pendiente > 0) ? 'Credito' : 'Contado';

            $db = $objCompartido->getConexion();
            $db->beginTransaction();

            // Bloqueo de la serie
            $sql = "SELECT id, serie, correlativo, local_id FROM serie WHERE id = ? FOR UPDATE";
            $stmt = $db->prepare($sql);
            $stmt->execute([$idserie]);
            $serieRow = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$serieRow) throw new Exception("Serie no encontrada");
            
            $nuevoCorrelativo = $serieRow['correlativo'] + 1;
            $stmtUpdate = $db->prepare("UPDATE serie SET correlativo = ? WHERE id = ?");
            $stmtUpdate->execute([$nuevoCorrelativo, $idserie]);

            $comprobante = [
                'tipodoc' => '10',
                'idserie' => $idserie,
                'serie' => $serieRow['serie'],
                'correlativo' => $nuevoCorrelativo,
                'fecha_emision' => $_POST['fecha_emision'],
                'moneda' => $_POST['moneda'],
                'total_opgravadas' => round($op_gravadas, 2),
                'igv' => round($igv_total, 2),
                'total_opexoneradas' => round($op_exoneradas, 2),
                'total_opinafectas' => round($op_inafectas, 2),
                'total' => round($total, 2),
                'total_texto' => CantidadEnLetra(round($total, 2)),
                'codcliente' => $idcliente,
                'forma_pago' => $forma_pago_cabecera,
                'monto_pendiente' => $monto_pendiente
            ];

            // Insertar la venta
            $objVenta->insertarVenta($idemisor, $comprobante);
            $venta_id = $db->lastInsertId();
            if (!$venta_id) throw new Exception("No se pudo obtener el ID de la proforma.");

            // Actualizamos los campos extra de forma segura
            $stmtExtra = $db->prepare("UPDATE venta SET usuario_id = ?, local_id = ? WHERE id = ?");
            $stmtExtra->execute([$usuario_id, $localId, $venta_id]);

            // Insertar detalle
            $detalle_ids = $objVenta->insertarDetalle($venta_id, $detalle);

            // Procesar series y descontar stock
            foreach ($detalle as $i => $item) {
                // 🔥 AQUI ESTABA EL ERROR: El método correcto es decrementarStock (no disminuirStock)
                $objProducto->decrementarStock($item['codigo'], $item['cantidad_base'], $localId);

                if ($item['requiere_serie']) {
                    foreach ($item['series'] as $serie_id) {
                        $stmtCheck = $db->prepare("SELECT id FROM compra_detalle_series WHERE id = ? AND idventa IS NULL AND local_id = ? FOR UPDATE");
                        $stmtCheck->execute([$serie_id, $localId]);
                        if (!$stmtCheck->fetch()) {
                            throw new Exception("La serie ID $serie_id no está disponible.");
                        }
                        
                        $stmtUpdateSerie = $db->prepare("UPDATE compra_detalle_series SET idventa = ? WHERE id = ?");
                        $stmtUpdateSerie->execute([$venta_id, $serie_id]);

                        $stmtSerie = $db->prepare("SELECT numero_serie FROM compra_detalle_series WHERE id = ?");
                        $stmtSerie->execute([$serie_id]);
                        $numSerie = $stmtSerie->fetchColumn();

                        $stmtInsertSerie = $db->prepare("INSERT INTO venta_detalle_series (venta_detalle_id, numero_serie) VALUES (?, ?)");
                        $stmtInsertSerie->execute([$detalle_ids[$i], $numSerie]);
                    }
                }
            }

            // Guardar formas de pago y manejar archivos
            $dirPagos = realpath(__DIR__ . '/../../uploads/pagos');
            if (!is_dir($dirPagos)) { @mkdir($dirPagos, 0777, true); }

            $archivos = $_FILES['pago_archivo'] ?? null;

            foreach ($formas_reales as $i => $fp) {
                $rutaArchivo = null;
                $nombreArchivo = null;

                if ($archivos && isset($archivos['tmp_name'][$i]) && $archivos['error'][$i] === UPLOAD_ERR_OK) {
                    $ext = strtolower(pathinfo($archivos['name'][$i], PATHINFO_EXTENSION));
                    if (in_array($ext, ['pdf', 'jpg', 'jpeg', 'png', 'webp'])) {
                        $nombreArchivo = uniqid('pago_') . '.' . $ext;
                        $rutaDestino = $dirPagos . DIRECTORY_SEPARATOR . $nombreArchivo;
                        if (move_uploaded_file($archivos['tmp_name'][$i], $rutaDestino)) {
                            $rutaArchivo = $nombreArchivo;
                        }
                    }
                }

                $sqlFP = "INSERT INTO venta_formas_pago (venta_id, forma, monto, nro_operacion, archivo, archivo_nombre) 
                          VALUES (?, ?, ?, ?, ?, ?)";
                $stmtFP = $db->prepare($sqlFP);
                $stmtFP->execute([
                    $venta_id, 
                    $fp['forma'], 
                    $fp['monto'], 
                    $fp['nro_operacion'],
                    $rutaArchivo,
                    $rutaArchivo ? $archivos['name'][$i] : null
                ]);
            }

            // Guardar entrega
            $entrega = $_POST['entrega'] ?? '';
            $entrega_detalle = $_POST['entrega_detalle'] ?? null;
            if ($entrega === 'DELIVERY') {
                $db->prepare("UPDATE venta SET entrega_tipo = 'DELIVERY', entrega_detalle = ? WHERE id = ?")
                   ->execute([$entrega_detalle, $venta_id]);
            } else if (strpos($entrega, 'L:') === 0) {
                $idLocalEntrega = (int)substr($entrega, 2);
                $db->prepare("UPDATE venta SET entrega_tipo = 'LOCAL', entrega_local_id = ? WHERE id = ?")
                   ->execute([$idLocalEntrega, $venta_id]);
            }

            $db->commit();
            unset($_SESSION['carrito']);

            ob_end_clean();
            echo json_encode([
                'success'      => true,
                'id_venta'     => $venta_id,
                'total'        => round($total, 2),
                'serie'        => $serieRow['serie'],
                'correlativo'  => $nuevoCorrelativo,
                'forma_pago'   => $forma_pago_cabecera
            ]);

        } catch (Throwable $e) { // 🔥 Throwable captura Exceptions y Errores Fatales
            if (isset($db) && $db->inTransaction()) {
                $db->rollBack();
            }
            error_log("Error en GUARDAR_PROFORMA: " . $e->getMessage() . " en línea " . $e->getLine());

            ob_end_clean();
            echo json_encode(['success' => false, 'error' => $e->getMessage() . ' (Línea ' . $e->getLine() . ')']);
        }
        break;

    case 'BUSCAR_PROFORMAS_PENDIENTES':
        // Proformas del local del usuario que aún no se convirtieron en factura o boleta
        try {
            $db = $objCompartido->getConexion();
            $localUsr = (int)$objLocal->localDeUsuario($_SESSION['usuario_id'] ?? 0);
            if (!$localUsr) {
                echo json_encode(['success' => false, 'error' => 'Su usuario no tiene un local asignado.']);
                break;
            }
            $like = '%' . trim($_POST['filtro'] ?? '') . '%';
            $sql = "SELECT v.id, v.serie, v.correlativo, v.fecha_emision, v.total, v.codmoneda, v.pago_verificado,
                           c.razon_social AS cliente, c.nrodoc
                    FROM venta v
                    LEFT JOIN cliente c ON c.id = v.codcliente
                    WHERE v.tipocomp = '10' AND v.eliminado = 0 AND COALESCE(v.venta_convertida_id, 0) = 0
                      AND v.local_id = ?
                      AND (CONCAT(v.serie, '-', v.correlativo) LIKE ? OR c.razon_social LIKE ? OR c.nrodoc LIKE ?)
                    ORDER BY v.id DESC
                    LIMIT 40";
            $st = $db->prepare($sql);
            $st->execute([$localUsr, $like, $like, $like]);
            echo json_encode(['success' => true, 'data' => $st->fetchAll(PDO::FETCH_ASSOC)]);
        } catch (Exception $e) {
            echo json_encode(['success' => false, 'error' => $e->getMessage()]);
        }
        break;

    case 'OBTENER_PROFORMA_PARA_CONVERTIR':
        // Datos de una proforma para armar la factura o boleta
        try {
            $db = $objCompartido->getConexion();
            $idProf = (int)($_POST['id'] ?? 0);
            $localUsr = (int)$objLocal->localDeUsuario($_SESSION['usuario_id'] ?? 0);
            $st = $db->prepare("SELECT * FROM venta WHERE id = ? AND tipocomp = '10' AND eliminado = 0");
            $st->execute([$idProf]);
            $prof = $st->fetch(PDO::FETCH_ASSOC);
            if (!$prof) throw new Exception('La proforma no existe o fue eliminada.');
            if (!empty($prof['venta_convertida_id'])) throw new Exception('La proforma ya fue convertida en un comprobante.');
            if (!$localUsr || (int)$prof['local_id'] !== $localUsr) throw new Exception('La proforma pertenece a otro local.');

            $stC = $db->prepare("SELECT id, tipodoc, nrodoc, razon_social, direccion, telefono, email FROM cliente WHERE id = ?");
            $stC->execute([$prof['codcliente']]);
            $cli = $stC->fetch(PDO::FETCH_ASSOC) ?: [];

            $stD = $db->prepare("SELECT d.id, d.idproducto AS codigo, p.nombre, p.codigoafectacion AS afectacion,
                                        p.unidad AS unidad_producto, p.cantidad_presentacion AS factor_producto,
                                        p.requiere_serie, p.precio AS precio_base,
                                        d.cantidad, COALESCE(d.unidad, p.unidad) AS unidad, d.precio_unitario
                                 FROM detalle d
                                 INNER JOIN producto p ON p.codigo = d.idproducto
                                 WHERE d.idventa = ? ORDER BY d.item");
            $stD->execute([$idProf]);
            $detalle = $stD->fetchAll(PDO::FETCH_ASSOC);

            $stS = $db->prepare("SELECT cds.id, cds.numero_serie
                                 FROM venta_detalle_series vds
                                 INNER JOIN compra_detalle_series cds ON cds.numero_serie = vds.numero_serie AND cds.idventa = ?
                                 WHERE vds.venta_detalle_id = ?");
            foreach ($detalle as &$dd) {
                $dd['series'] = [];
                if (!empty($dd['requiere_serie'])) {
                    $stS->execute([$idProf, $dd['id']]);
                    $dd['series'] = $stS->fetchAll(PDO::FETCH_ASSOC);
                }
            }
            unset($dd);

            $stPg = $db->prepare("SELECT COUNT(*) FROM pagos WHERE id_venta = ? AND estado = 'activo'");
            $stPg->execute([$idProf]);

            echo json_encode([
                'success' => true,
                'proforma' => [
                    'id' => (int)$prof['id'],
                    'serie_numero' => $prof['serie'] . '-' . $prof['correlativo'],
                    'fecha_emision' => $prof['fecha_emision'],
                    'total' => (float)$prof['total'],
                    'moneda' => $prof['codmoneda'],
                    'forma_pago' => $prof['forma_pago'],
                    'pago_verificado' => (int)($prof['pago_verificado'] ?? 0),
                    'tiene_pago' => (int)$stPg->fetchColumn() > 0
                ],
                'cliente' => $cli,
                'detalle' => $detalle
            ]);
        } catch (Exception $e) {
            echo json_encode(['success' => false, 'error' => $e->getMessage()]);
        }
        break;

    case 'VERIFICAR_PAGO':
        // Marca (o quita) que se verificó el pago del cliente en una proforma o comprobante
        try {
            $db = $objCompartido->getConexion();
            $idV = (int)($_POST['id'] ?? 0);
            $estadoV = (int)($_POST['estado'] ?? 1) === 1 ? 1 : 0;
            $uid = $_SESSION['usuario_id'] ?? null;
            if (!$uid) throw new Exception('Usuario no autenticado');
            $esAdminV = ($_SESSION['rol'] ?? '') === 'admin';
            $st = $db->prepare("SELECT id, tipocomp, local_id, eliminado FROM venta WHERE id = ?");
            $st->execute([$idV]);
            $v = $st->fetch(PDO::FETCH_ASSOC);
            if (!$v || (int)$v['eliminado'] === 1 || !in_array($v['tipocomp'], ['10', '01', '03'], true)) {
                throw new Exception('Solo se puede verificar el pago de proformas y comprobantes vigentes.');
            }
            if (!$esAdminV) {
                if ($estadoV === 0) throw new Exception('Solo el administrador puede quitar la verificación.');
                if ((int)$v['local_id'] !== (int)$objLocal->localDeUsuario($uid)) throw new Exception('El documento pertenece a otro local.');
            }
            if ($estadoV === 1) {
                $db->prepare("UPDATE venta SET pago_verificado = 1, pago_verificado_por = ?, pago_verificado_at = NOW() WHERE id = ?")->execute([$uid, $idV]);
            } else {
                $db->prepare("UPDATE venta SET pago_verificado = 0, pago_verificado_por = NULL, pago_verificado_at = NULL WHERE id = ?")->execute([$idV]);
            }
            echo json_encode(['success' => true]);
        } catch (Exception $e) {
            echo json_encode(['success' => false, 'error' => $e->getMessage()]);
        }
        break;

    case 'CONVERTIR_PROFORMA':
        $id_proforma = $_POST['id_proforma'] ?? 0;
        if (!$id_proforma) {
            echo json_encode(['success' => false, 'error' => 'ID no válido']);
            break;
        }

        $db = $objCompartido->getConexion();
        $sql = "SELECT v.*, c.razon_social as cliente_razon_social, c.nrodoc as cliente_nrodoc, 
                       c.tipodoc as cliente_tipodoc, c.direccion as cliente_direccion
                FROM venta v 
                INNER JOIN cliente c ON v.codcliente = c.id
                WHERE v.id = ? AND v.es_proforma = 1 AND (v.venta_convertida_id IS NULL OR v.venta_convertida_id = 0)";
        $stmt = $db->prepare($sql);
        $stmt->execute([$id_proforma]);
        $proforma = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$proforma) {
            echo json_encode(['success' => false, 'error' => 'Proforma no encontrada o ya convertida']);
            break;
        }

        $tipo_destino = $proforma['tipo_destino'];
        if ($tipo_destino != '01' && $tipo_destino != '03') {
            echo json_encode(['success' => false, 'error' => 'Debe seleccionar FACTURA o BOLETA como destino antes de convertir']);
            break;
        }

        $emisorData = $objEmisor->obtenerEmisor($proforma['idemisor'])->fetch(PDO::FETCH_ASSOC);
        if (!$emisorData) {
            echo json_encode(['success' => false, 'error' => 'Emisor no encontrado']);
            break;
        }
        $emisorData['ruc'] = trim($emisorData['ruc']);
        $emisorData['usuario_secundario'] = trim($emisorData['usuario_secundario']);
        $emisorData['clave_usuario_secundario'] = trim($emisorData['clave_usuario_secundario']);

        // La serie sale del local de la proforma (si no lo tiene, del local del usuario)
        $localConv = !empty($proforma['local_id']) ? (int)$proforma['local_id'] : (int)$objLocal->localDeUsuario($_SESSION['usuario_id'] ?? 0);
        $stmtSerieConv = $db->prepare("SELECT id, serie, correlativo FROM serie WHERE tipocomp = ? AND local_id = ? ORDER BY id LIMIT 1 FOR UPDATE");
        $stmtSerieConv->execute([$tipo_destino, $localConv]);
        $serieObj = $stmtSerieConv->fetch(PDO::FETCH_ASSOC);
        if (!$serieObj) {
            echo json_encode(['success' => false, 'error' => "No hay serie disponible para " . ($tipo_destino == '01' ? 'FACTURA' : 'BOLETA')]);
            break;
        }
        $idserie = $serieObj['id'];
        $nuevoCorrelativo = $serieObj['correlativo'] + 1;

        $sqlUp = "UPDATE serie SET correlativo = ? WHERE id = ?";
        $stmtUp = $db->prepare($sqlUp);
        $stmtUp->execute([$nuevoCorrelativo, $idserie]);

        $comprobante = [
            'tipodoc' => $tipo_destino,
            'idserie' => $idserie,
            'serie' => $serieObj['serie'],
            'correlativo' => $nuevoCorrelativo,
            'fecha_emision' => date('Y-m-d'),
            'moneda' => $proforma['codmoneda'],
            'total_opgravadas' => $proforma['op_gravadas'],
            'igv' => $proforma['igv'],
            'total_opexoneradas' => $proforma['op_exoneradas'],
            'total_opinafectas' => $proforma['op_inafectas'],
            'total' => $proforma['total'],
            'codcliente' => $proforma['codcliente'],
            'forma_pago' => $proforma['forma_pago'],
            'monto_pendiente' => $proforma['monto_pendiente'],
            'usuario_id' => $proforma['usuario_id'],
            'local_id' => $proforma['local_id'] ?? null
        ];

        $detalle = $objVenta->obtenerDetalleVenta($id_proforma);
        $detalleEnriquecido = [];
        foreach ($detalle as $item) {
            $producto = $objCompartido->obtenerProducto($item['idproducto'])->fetch(PDO::FETCH_ASSOC);
            if (!$producto) continue;
            $afectacion = $producto['codigoafectacion'];
            $detalleEnriquecido[] = [
                'item' => $item['item'],
                'codigo' => $producto['codigo'],
                'descripcion' => $producto['nombre'],
                'cantidad' => $item['cantidad'],
                'valor_unitario' => $item['valor_unitario'],
                'precio_unitario' => $item['precio_unitario'],
                'tipo_precio' => $producto['tipo_precio'],
                'igv' => $item['igv'],
                'porcentaje_igv' => $item['porcentaje_igv'],
                'valor_total' => $item['valor_total'],
                'importe_total' => $item['importe_total'],
                'unidad' => !empty($item['unidad']) ? $item['unidad'] : $producto['unidad'],
                'factor_unidad' => $item['factor_unidad'] ?? 1,
                'cantidad_base' => $item['cantidad_base'] ?? $item['cantidad'],
                'codigo_afectacion_alt' => $afectacion,
                'codigo_afectacion' => ($afectacion == '10') ? '1000' : (($afectacion == '20') ? '9997' : '9998'),
                'nombre_afectacion' => ($afectacion == '10') ? 'IGV' : (($afectacion == '20') ? 'EXO' : 'INA'),
                'tipo_afectacion' => ($afectacion == '10') ? 'VAT' : (($afectacion == '20') ? 'VAT' : 'FRE'),
                'requiere_serie' => $producto['requiere_serie'] ? 1 : 0,
                'series' => []
            ];
        }

        $seriesPorDetalle = $objVenta->obtenerSeriesVenta($id_proforma);
        foreach ($detalleEnriquecido as $i => &$det) {
            $det['series'] = $seriesPorDetalle[$detalle[$i]['id']] ?? [];
        }

        $cliente = [
            'tipodoc' => $proforma['cliente_tipodoc'],
            'nrodoc' => $proforma['cliente_nrodoc'],
            'razon_social' => $proforma['cliente_razon_social'],
            'direccion' => $proforma['cliente_direccion'],
            'pais' => 'PE'
        ];

        $nombre = $emisorData['ruc'] . '-' . $comprobante['tipodoc'] . '-' . $comprobante['serie'] . '-' . str_pad($comprobante['correlativo'], 8, '0', STR_PAD_LEFT);
        $ruta = "../xml/";
        if ($comprobante['tipodoc'] == '01') {
            $generadoXML->CrearXMLFactura($ruta . $nombre, $emisorData, $cliente, $comprobante, $detalleEnriquecido, null);
        } else {
            $generadoXML->CrearXMLFactura($ruta . $nombre, $emisorData, $cliente, $comprobante, $detalleEnriquecido);
        }

        $resultado_envio = $api->EnviarComprobanteElectronico($emisorData, $nombre, "../", "../xml/", "../cdr/");

        $objVenta->insertarVenta($proforma['idemisor'], $comprobante);
        $nuevaVenta = $objVenta->obtenerUltimoComprobanteId()->fetch(PDO::FETCH_NAMED);
        $nuevaVentaId = $nuevaVenta['id'];

        if ($resultado_envio === 1) {
            $objVenta->actualizarEstado($nuevaVentaId, 'aceptada', '1', null, null);
        } else {
            $objVenta->actualizarEstado($nuevaVentaId, 'no_recibida', '0', 'ERROR_ENVIO', 'El envío a SUNAT falló');
        }

        $detalle_ids_nuevo = $objVenta->insertarDetalle($nuevaVentaId, $detalleEnriquecido);
        foreach ($detalleEnriquecido as $i => $item) {
            if ($item['requiere_serie'] && !empty($item['series'])) {
                foreach ($item['series'] as $numSerie) {
                    $sqlIns = "INSERT INTO venta_detalle_series (venta_detalle_id, numero_serie) VALUES (?, ?)";
                    $stmtIns = $db->prepare($sqlIns);
                    $stmtIns->execute([$detalle_ids_nuevo[$i], $numSerie]);
                }
            }
        }

        $sqlUpd = "UPDATE venta SET venta_convertida_id = ?, estado_sunat = 'convertida' WHERE id = ?";
        $stmtUpd = $db->prepare($sqlUpd);
        $stmtUpd->execute([$nuevaVentaId, $id_proforma]);

        echo json_encode([
            'success' => true,
            'nueva_venta_id' => $nuevaVentaId,
            'comprobante' => $comprobante['serie'] . '-' . $comprobante['correlativo']
        ]);
        break;

    case 'OBTENER_TIPO_COMPROBANTE':
        $id = $_POST['id'] ?? 0;
        if (!$id) {
            echo json_encode(['error' => 'ID no válido']);
            break;
        }
        $venta = $objVenta->obtenerVentaPorId($id);
        if ($venta) {
            echo json_encode(['tipocomp' => $venta['tipocomp']]);
        } else {
            echo json_encode(['error' => 'No encontrado']);
        }
        break;

        case 'ELIMINAR_PROFORMA':
    // 🔥 BUFFER PARA EVITAR QUE WARNINGS ROMPAN EL JSON
    while (ob_get_level() > 0) { ob_end_clean(); }
    ob_start();
    ini_set('display_errors', '0');
    header('Content-Type: application/json; charset=utf-8');

    $id = $_POST['id'] ?? 0;
    if (!$id) {
        echo json_encode(['success' => false, 'error' => 'ID no válido']);
        break;
    }
    
    $db = $objCompartido->getConexion();
    $db->beginTransaction();
    
    try {
        $venta = $objVenta->obtenerVentaPorId($id);
        if (!$venta || $venta['tipocomp'] != '10') {
            throw new Exception('No es una proforma válida');
        }
        if (!empty($venta['venta_convertida_id'])) {
            throw new Exception('No se puede eliminar una proforma que ya ha sido convertida');
        }

        // 1. Restaurar stock
        $detalle = $objVenta->obtenerDetalleVenta($id);
        foreach ($detalle as $item) {
            $objProducto->incrementarStock($item['idproducto'], $item['cantidad_base'] ?? $item['cantidad'], $venta['local_id'] ?? null);
        }

        // 2. Liberar series (sin depender de requiere_serie)
        $sqlLiberarSeries = "UPDATE compra_detalle_series SET idventa = NULL WHERE idventa = ?";
        $stmtSeries = $db->prepare($sqlLiberarSeries);
        $stmtSeries->execute([$id]);

        // 3. Anular pagos activos asociados a esta proforma (Solución al error de Collation)
        $sqlPagos = "SELECT id, observacion FROM pagos WHERE id_venta = ? AND estado = 'activo'";
        $stmtPagos = $db->prepare($sqlPagos);
        $stmtPagos->execute([$id]);
        $pagosActivos = $stmtPagos->fetchAll(PDO::FETCH_ASSOC);

        $textoAnulacion = " - Anulado por eliminación de proforma ID " . $id;

        foreach ($pagosActivos as $pago) {
            $nuevaObs = ($pago['observacion'] ?? '') . $textoAnulacion;
            
            $sqlUpdatePago = "UPDATE pagos SET estado = 'anulado', observacion = ? WHERE id = ?";
            $stmtUpdatePago = $db->prepare($sqlUpdatePago);
            $stmtUpdatePago->execute([$nuevaObs, $pago['id']]);
        }
        
        if (count($pagosActivos) > 0) {
            error_log("Proforma ID $id: se anularon " . count($pagosActivos) . " pagos asociados");
        }

        // 4. Marcar proforma como eliminada (soft delete)
        $sqlDel = "UPDATE venta SET eliminado = 1 WHERE id = ?";
        $stmtDel = $db->prepare($sqlDel);
        $stmtDel->execute([$id]);

        $db->commit();
        
        ob_end_clean();
        echo json_encode(['success' => true]);
        
    } catch (Exception $e) {
        if ($db->inTransaction()) $db->rollBack();
        error_log("Error en ELIMINAR_PROFORMA: " . $e->getMessage());
        
        ob_end_clean();
        echo json_encode(['success' => false, 'error' => $e->getMessage()]);
    }
    break;

    case 'ELIMINAR_PAGO':
        $id = $_POST['id'] ?? 0;
        if (!$id) {
            echo json_encode(['success' => false, 'error' => 'ID no válido']);
            break;
        }
        if (empty($_SESSION['rol']) || $_SESSION['rol'] != 'admin') {
            echo json_encode(['success' => false, 'error' => 'No autorizado']);
            break;
        }
        $db = $objCompartido->getConexion();
        try {
            $sql = "UPDATE pagos SET estado = 'eliminado' WHERE id = ?";
            $stmt = $db->prepare($sql);
            $stmt->execute([$id]);
            echo json_encode(['success' => true]);
        } catch (Exception $e) {
            echo json_encode(['success' => false, 'error' => $e->getMessage()]);
        }
        break;

    default:
        echo "Acción no válida en ventas";
        break;
}
?>