<?php
// controlador_guias.php
// Acciones para el módulo de guías de remisión

require_once __DIR__ . '/../ado/clsCompartido.php';
require_once __DIR__ . '/../ado/clsEmisor.php';
require_once __DIR__ . '/../ado/clsGuiaRemision.php';
require_once __DIR__ . '/../ado/clsCliente.php';
require_once __DIR__ . '/../ado/clsProducto.php';
require_once __DIR__ . '/../ado/clsLocal.php';
require_once __DIR__ . '/../xml.php';
require_once __DIR__ . '/../ApiFacturacion.php';


$objCompartido = new clsCompartido();
$objEmisor = new clsEmisor();
$objGuia = new clsGuiaRemision();
$objCliente = new clsCliente();
$objProducto = new clsProducto();
$generadoXML = new GeneradorXML();
$api = new ApiFacturacion();

$accion = $_POST['accion'];

switch ($accion) {
    case 'LISTAR_GUIAS':
        $guias = $objGuia->listarGuias();
        echo json_encode(["data" => $guias]);
        break;

    case 'OBTENER_CORRELATIVO_GUIA':
        $serie = $_POST['serie'];
        $correlativo = $objGuia->obtenerCorrelativo($serie);
        echo $correlativo;
        break;

    case 'BUSCAR_COMPROBANTE_REFERENCIA_GUIA':
        $tipo = $_POST['tipo'];
        $serie = $_POST['serie'];
        $numero = $_POST['numero'];
        error_log("BUSCAR_COMPROBANTE_REFERENCIA_GUIA: tipo=$tipo, serie=$serie, numero=$numero");

        $sqlVenta = "SELECT v.*, c.tipodoc as cliente_tipodoc, c.nrodoc as cliente_nrodoc, 
                            c.razon_social as cliente_razon_social, c.direccion as cliente_direccion
                    FROM venta v
                    INNER JOIN cliente c ON v.codcliente = c.id
                    WHERE v.tipocomp = ? AND v.serie = ? AND v.correlativo = ?";
        $stmtVenta = $objCompartido->getConexion()->prepare($sqlVenta);
        $stmtVenta->execute([$tipo, $serie, $numero]);
        $venta = $stmtVenta->fetch(PDO::FETCH_ASSOC);

        if (!$venta) {
            error_log("No se encontró venta con esos datos");
            echo json_encode(['error' => 'Comprobante no encontrado']);
            break;
        }

        error_log("Venta encontrada: " . print_r($venta, true));

        $sqlDetalle = "SELECT d.*, p.nombre as producto_nombre, p.unidad, d.idproducto as codigo
                FROM detalle d
                INNER JOIN producto p ON d.idproducto = p.codigo
                WHERE d.idventa = ?";
        $stmtDetalle = $objCompartido->getConexion()->prepare($sqlDetalle);
        $stmtDetalle->execute([$venta['id']]);
        $detalle = $stmtDetalle->fetchAll(PDO::FETCH_ASSOC);
        error_log("Detalle encontrado: " . count($detalle) . " items");

        $respuesta = [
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

    case 'GUARDAR_GUIA':
        session_start();
        $usuario_id = $_SESSION['usuario_id'] ?? null;
        if (!$usuario_id) {
            echo "error|Usuario no autenticado";
            break;
        }

        // Obtener datos del formulario
        $idemisor = $_POST['idemisor'];
        $serie = $_POST['serie'];
        $fecha_emision = $_POST['fecha_emision'];
        $hora_emision = $_POST['hora_emision'] ?? null;
        $codmotivo = $_POST['motivo'];
        $modalidad_texto = $_POST['modalidad']; // 'PRIVADO' o 'PUBLICO'
        // CORRECCIÓN: 01 = Público, 02 = Privado según catálogo 18
        $modalidad_transporte = ($modalidad_texto === 'PRIVADO') ? '02' : '01';
        $fecha_traslado = $_POST['fecha_traslado'];
        $peso_total = $_POST['peso_total'];
        $unidad_peso = $_POST['unidad_peso'];
        $num_bultos = !empty($_POST['num_bultos']) ? $_POST['num_bultos'] : null;

        // Datos del destinatario
        $tipodoc_destinatario = $_POST['tipodoc_destinatario'];
        $nrodoc_destinatario = $_POST['nrodoc_destinatario'];
        $razon_social_destinatario = $_POST['razon_social_destinatario'];
        $direccion_destinatario = $_POST['direccion_destinatario'];

        // Ubicaciones
        $ubigeo_partida = $_POST['ubigeo_partida'];
        $direccion_partida = $_POST['direccion_partida'];
        $ubigeo_llegada = $_POST['ubigeo_llegada'];
        $direccion_llegada = $_POST['direccion_llegada'];

        // Documento relacionado
        $doc_referencia_tipo = !empty($_POST['doc_ref_tipo']) ? $_POST['doc_ref_tipo'] : null;
        $doc_referencia_serie = !empty($_POST['doc_ref_serie']) ? $_POST['doc_ref_serie'] : null;
        $doc_referencia_numero = !empty($_POST['doc_ref_numero']) ? $_POST['doc_ref_numero'] : null;

        // =====================================================================
        // REGLA SUNAT: Para motivo 18 (Venta sujeta a confirmación del comprador),
        // NO se debe informar documento relacionado (ni factura, ni boleta, ni proforma)
        // =====================================================================
        if ($codmotivo === '14') {
            $doc_referencia_tipo = null;
            $doc_referencia_serie = null;
            $doc_referencia_numero = null;
        }

        // Observaciones (opcional)
        $observaciones = $_POST['observaciones'] ?? null;

        // Inicializar variables de transporte
        $vehiculo_placa = null;
        $conductor_tipo_doc = null;
        $conductor_nro_doc = null;
        $conductor_nombre = null;
        $conductor_licencia = null;
        $transportista_ruc = null;
        $transportista_razon_social = null;
        $transportista_registro_mtc = null;
        $fecha_entrega = null; // Fecha de entrega al transportista (solo para público)

        // =====================================================================
        // VALIDACIONES DE CAMPOS OBLIGATORIOS SEGÚN MODALIDAD (ANTES DE TRANSACCIÓN)
        // =====================================================================
        $db = $objCompartido->getConexion();

        if ($modalidad_texto === 'PRIVADO') {
            // Obtener datos de transporte privado
            $vehiculo_placa = $_POST['vehiculo_placa'] ?? null;
            $conductor_tipo_doc = $_POST['conductor_tipo_doc'] ?? null;
            $conductor_nro_doc = $_POST['conductor_nro_doc'] ?? null;
            $conductor_nombre = $_POST['conductor_nombre'] ?? null;
            $conductor_licencia = $_POST['conductor_licencia'] ?? null;

            // Validar que todos los campos obligatorios estén presentes
            if (empty($vehiculo_placa) || empty($conductor_nro_doc) || empty($conductor_nombre) || empty($conductor_licencia)) {
                echo "error|Faltan datos obligatorios: placa, documento, nombre y licencia del conductor.";
                break;
            }
            // No debe haber transportista en privado
            if (!empty($_POST['transportista_ruc'])) {
                echo "error|En transporte privado no debe ingresar transportista.";
                break;
            }
        } else { // PUBLICO
            $transportista_ruc_input = $_POST['transportista_ruc'] ?? null;

            if (empty($transportista_ruc_input)) {
                echo "error|Debe seleccionar un transportista (ingresar RUC).";
                break;
            }

            // Verificar que el transportista exista en BD y tenga registro MTC
            $sqlTrans = "SELECT ruc, razon_social, registro_mtc FROM transportista WHERE ruc = ? AND estado = 1";
            $stmtTrans = $db->prepare($sqlTrans);
            $stmtTrans->execute([$transportista_ruc_input]);
            $transportista = $stmtTrans->fetch(PDO::FETCH_ASSOC);

            if (!$transportista) {
                echo "error|El RUC del transportista no está registrado o está inactivo.";
                break;
            }

            if (empty($transportista['registro_mtc'])) {
                echo "error|El transportista seleccionado no tiene Registro MTC válido.";
                break;
            }

            // Asignar datos del transportista
            $transportista_ruc = $transportista['ruc'];
            $transportista_razon_social = $transportista['razon_social'];
            $transportista_registro_mtc = $transportista['registro_mtc'];

            // Para público, la fecha de entrega es obligatoria (se usará en LoadingTransportEvent)
            $fecha_entrega = $_POST['fecha_entrega'] ?? $fecha_traslado;
            if (empty($fecha_entrega)) {
                echo "error|Debe ingresar la fecha de entrega al transportista.";
                break;
            }

            // Obtener datos de vehículo y conductor (opcionales en público)
            $vehiculo_placa = $_POST['vehiculo_placa_pub'] ?? null;
            $conductor_tipo_doc = $_POST['conductor_tipo_doc_pub'] ?? null;
            $conductor_nro_doc = $_POST['conductor_nro_doc_pub'] ?? null;
            $conductor_nombre = $_POST['conductor_nombre_pub'] ?? null;
            $conductor_licencia = $_POST['conductor_licencia_pub'] ?? null;
        }

        $vehiculo_placa_secundaria = null;

        // Obtener descripción del motivo
        $sqlMotivo = "SELECT descripcion FROM tabla_parametrica WHERE tipo = 'T' AND codigo = ?";
        $stmtMotivo = $db->prepare($sqlMotivo);
        $stmtMotivo->execute([$codmotivo]);
        $motivoData = $stmtMotivo->fetch(PDO::FETCH_ASSOC);
        $descripcion_motivo = $motivoData ? $motivoData['descripcion'] : '';

        // Obtener datos del emisor
        $emisorData = $objEmisor->obtenerEmisor($idemisor)->fetch(PDO::FETCH_NAMED);
        if (!$emisorData) {
            echo "error|Emisor no encontrado";
            break;
        }
        $ruc_remitente = $emisorData['ruc'];
        $razon_social_remitente = $emisorData['razon_social'];
        $tipo_documento_emisor = $emisorData['tipodoc'] ?? '6';

        // Obtener credenciales de API (token)
        $client_id = $emisorData['sunat_client_id'] ?? null;
        $client_secret = $emisorData['sunat_client_secret'] ?? null;
        if (!$client_id || !$client_secret) {
            error_log("Error: Credenciales de API (Client ID/Secret) no configuradas para el emisor $idemisor");
            echo "error|No se encontraron las credenciales de API para el emisor.";
            break;
        }

        $split_consignment_indicator = false;

        // La serie de la guía debe ser de su local (T + n.º de serie del local)
        $localSerieG = (new clsLocal())->localDeUsuario($usuario_id);
        $stmtSerieG = $db->prepare("SELECT id FROM serie WHERE tipocomp = '09' AND serie = ? AND local_id = ?");
        $stmtSerieG->execute([$serie, $localSerieG ?: 0]);
        if (!$stmtSerieG->fetch()) {
            echo "error|La serie $serie no pertenece al local de su usuario.";
            break;
        }

        // ============================================================
        // OBTENER CORRELATIVO (con verificación de consistencia)
        // ============================================================
        $db->beginTransaction();
        try {
            // Verificar si existe la fila de control para esta serie
            $sqlCheck = "SELECT ultimo_correlativo FROM control_correlativos WHERE tipo_comprobante = '09' AND serie = :serie FOR UPDATE";
            $stmtCheck = $db->prepare($sqlCheck);
            $stmtCheck->execute([':serie' => $serie]);
            $row = $stmtCheck->fetch(PDO::FETCH_ASSOC);

            // Obtener el máximo correlativo real desde la tabla guia_remision (para consistencia)
            $sqlMax = "SELECT MAX(correlativo) AS max_corr FROM guia_remision WHERE serie = :serie";
            $stmtMax = $db->prepare($sqlMax);
            $stmtMax->execute([':serie' => $serie]);
            $maxRow = $stmtMax->fetch(PDO::FETCH_ASSOC);
            $maxReal = $maxRow['max_corr'] ?? 0;

            if (!$row) {
                // No existe: usar el máximo real
                $ultimo = $maxReal;
                $sqlInsert = "INSERT INTO control_correlativos (tipo_comprobante, serie, ultimo_correlativo) VALUES ('09', :serie, :ultimo)";
                $stmtInsert = $db->prepare($sqlInsert);
                $stmtInsert->execute([':serie' => $serie, ':ultimo' => $ultimo]);
            } else {
                $ultimo = $row['ultimo_correlativo'];
                if ($ultimo < $maxReal) {
                    $ultimo = $maxReal;
                    $sqlUpdate = "UPDATE control_correlativos SET ultimo_correlativo = :ultimo WHERE tipo_comprobante = '09' AND serie = :serie";
                    $stmtUpdate = $db->prepare($sqlUpdate);
                    $stmtUpdate->execute([':ultimo' => $ultimo, ':serie' => $serie]);
                }
            }

            $nuevoCorrelativo = $ultimo + 1;

            // Actualizar el último correlativo
            $sqlUpdate = "UPDATE control_correlativos SET ultimo_correlativo = :nuevo WHERE tipo_comprobante = '09' AND serie = :serie";
            $stmtUpdate = $db->prepare($sqlUpdate);
            $stmtUpdate->execute([':nuevo' => $nuevoCorrelativo, ':serie' => $serie]);

            // Preparar datos para insertar en BD
            $datos = [
                'idemisor' => $idemisor,
                'serie' => $serie,
                'correlativo' => $nuevoCorrelativo,
                'fecha_emision' => $fecha_emision,
                'hora_emision' => $hora_emision,
                'codmotivo' => $codmotivo,
                'descripcion_motivo' => $descripcion_motivo,
                'modalidad_transporte' => $modalidad_transporte,
                'fecha_traslado' => $fecha_traslado,
                'fecha_entrega' => $fecha_entrega,
                'peso_total' => $peso_total,
                'unidad_peso' => $unidad_peso,
                'num_bultos' => $num_bultos,
                'ruc_remitente' => $ruc_remitente,
                'razon_social_remitente' => $razon_social_remitente,
                'ruc_destinatario' => $nrodoc_destinatario,
                'razon_social_destinatario' => $razon_social_destinatario,
                'ubigeo_partida' => $ubigeo_partida,
                'direccion_partida' => $direccion_partida,
                'ubigeo_llegada' => $ubigeo_llegada,
                'direccion_llegada' => $direccion_llegada,
                'doc_referencia_tipo' => $doc_referencia_tipo,
                'doc_referencia_serie' => $doc_referencia_serie,
                'doc_referencia_numero' => $doc_referencia_numero,
                'transportista_ruc' => $transportista_ruc,
                'transportista_razon_social' => $transportista_razon_social,
                'transportista_registro_mtc' => $transportista_registro_mtc,
                'vehiculo_placa' => $vehiculo_placa,
                'vehiculo_placa_secundaria' => $vehiculo_placa_secundaria,
                'conductor_tipo_doc' => $conductor_tipo_doc,
                'conductor_nro_doc' => $conductor_nro_doc,
                'conductor_nombre' => $conductor_nombre,
                'conductor_licencia' => $conductor_licencia,
                'observaciones' => $observaciones,
            ];

            // Insertar guía en BD
            $guia_id = $objGuia->insertarGuia($datos, $usuario_id);

            // Procesar detalle de productos
            $productos = $_POST['producto_codigo'] ?? [];
            $descripciones = $_POST['producto_desc'] ?? [];
            $cantidades = $_POST['producto_cantidad'] ?? [];
            $unidades = $_POST['producto_unidad'] ?? [];

            $detalle = [];
            for ($i = 0; $i < count($productos); $i++) {
                if (empty($productos[$i])) continue;
                $detalle[] = [
                    'item' => $i + 1,
                    'codigo_producto' => $productos[$i],
                    'descripcion' => $descripciones[$i] ?? '',
                    'cantidad' => $cantidades[$i] ?? 0,
                    'unidad' => $unidades[$i] ?? 'NIU'
                ];
            }

            if (!empty($detalle)) {
                $objGuia->insertarDetalle($guia_id, $detalle);
            }

            // ¿Descontar stock? (casilla del formulario). Se descuenta del local del usuario.
            // Si la guía acompaña un comprobante/proforma, el stock ya se descontó en la proforma: nunca se descuenta de nuevo
            $descuentaStock = (!empty($_POST['descuenta_stock']) && empty($doc_referencia_tipo)) ? 1 : 0;
            $localGuia = (new clsLocal())->localDeUsuario($usuario_id);
            $db->prepare("UPDATE guia_remision SET local_id = ?, descuenta_stock = ? WHERE id = ?")
               ->execute([$localGuia, $descuentaStock, $guia_id]);
            if ($descuentaStock) {
                if (!$localGuia) {
                    throw new Exception('Su usuario no tiene un local asignado, no se puede descontar stock.');
                }
                $objProductoGuia = new clsProducto();
                foreach ($detalle as $d) {
                    $prod = $objProductoGuia->obtenerProducto((int)$d['codigo_producto']);
                    if (!$prod) {
                        throw new Exception("Producto {$d['codigo_producto']} no encontrado: no se puede descontar stock.");
                    }
                    if (!empty($prod['requiere_serie'])) {
                        throw new Exception("«{$prod['nombre']}» requiere número de serie y no puede descontarse desde una guía. Desmarque «Descontar stock» o use una venta o un traslado.");
                    }
                    $factorGuia = $objProductoGuia->factorUnidad($prod, $d['unidad'] ?? null);
                    if ($factorGuia === null) {
                        $factorGuia = $objProductoGuia->factorUnidad($prod);
                    }
                    $objProductoGuia->decrementarStock($prod['codigo'], (float)$d['cantidad'] * $factorGuia, $localGuia);
                }
            }

            // Generar XML
            $nombre = $emisorData['ruc'] . '-09-' . strtoupper($serie) . '-' . str_pad($nuevoCorrelativo, 8, '0', STR_PAD_LEFT);
            $datos_xml = array_merge($datos, [
                'tipodoc_destinatario' => $tipodoc_destinatario,
                'tipo_documento_emisor' => $tipo_documento_emisor,
                'split_consignment_indicator' => $split_consignment_indicator,
            ]);
            $generadoXML->CrearXMLGuiaRemision("../xml/" . $nombre, $emisorData, $datos_xml, $detalle);

            // Verificar que el XML se haya generado
            $ruta_completa_xml = "../xml/" . $nombre . ".XML";
            if (!file_exists($ruta_completa_xml) || filesize($ruta_completa_xml) == 0) {
                throw new Exception("No se generó el archivo XML correctamente.");
            }

            // ================================================================
            // ENVÍO A SUNAT Y CONSULTA DE TICKET
            // ================================================================
            // Obtener token
            $token = $api->obtenerTokenSUNAT(
                $client_id,
                $client_secret,
                $ruc_remitente,
                $emisorData['usuario_secundario'],
                $emisorData['clave_usuario_secundario']
            );
            if (!$token) {
                throw new Exception("No se pudo obtener token de SUNAT");
            }

            // Enviar guía (debe retornar el ticket)
            $resultado_envio = $api->EnviarGuiaRemisionREST(
                $emisorData,
                $nombre,
                $serie,
                $nuevoCorrelativo,
                $client_id,
                $client_secret,
                "../",
                "../xml/",
                "../cdr/"
            );

            if ($resultado_envio !== false && $resultado_envio !== 0 && is_string($resultado_envio)) {
                $ticket = $resultado_envio;
                error_log("Ticket obtenido para guía $guia_id: $ticket");
                sleep(3);
                $consulta = $api->ConsultarTicketGRE($token, $ticket, "../cdr/");
                if ($consulta['success']) {
                    $objGuia->actualizarEstado($guia_id, 'aceptada', '1', null, null);
                    error_log("Guía $guia_id aceptada por SUNAT");
                } elseif ($consulta['estado'] == 'pendiente') {
                    error_log("Ticket en proceso para guía $guia_id, se actualizará más tarde");
                } elseif ($consulta['estado'] == 'rechazada') {
                    $error_msg = substr($consulta['mensaje'], 0, 250);
                    $objGuia->actualizarEstado($guia_id, 'rechazada', '0', $consulta['codRespuesta'], $error_msg);
                    error_log("Guía $guia_id rechazada: $error_msg");
                } else {
                    $error_msg = substr($consulta['mensaje'], 0, 250);
                    $objGuia->actualizarEstado($guia_id, 'no_recibida', '0', 'ERROR_CONSULTA', $error_msg);
                    error_log("Error al consultar ticket para guía $guia_id: $error_msg");
                }
            } else {
                throw new Exception("El envío a SUNAT falló");
            }

            $db->commit();
            echo "ok|" . $guia_id;

        } catch (Exception $e) {
            $db->rollBack();
            error_log("Error en GUARDAR_GUIA: " . $e->getMessage());
            echo "error|" . $e->getMessage();
        }
        break;

    case 'REENVIAR_GUIA':
        $id_guia = $_POST['id_guia'];
        $guia = $objGuia->obtenerGuiaPorId($id_guia);
        if (!$guia) {
            echo json_encode(['success' => false, 'mensaje' => 'Guía no encontrada']);
            break;
        }
        $emisorData = $objEmisor->obtenerEmisor($guia['idemisor'])->fetch(PDO::FETCH_ASSOC);
        if (!$emisorData) {
            echo json_encode(['success' => false, 'mensaje' => 'Emisor no encontrado']);
            break;
        }
        $detalle = $objGuia->obtenerDetalleGuia($id_guia);

        $nombre = $emisorData['ruc'] . '-09-' . $guia['serie'] . '-' . str_pad($guia['correlativo'], 8, '0', STR_PAD_LEFT);
        $datos_xml = $guia;
        $datos_xml['tipodoc_destinatario'] = $guia['tipodoc_destinatario'] ?? '6';
        $generadoXML->CrearXMLGuiaRemision("../xml/" . $nombre, $emisorData, $datos_xml, $detalle);

        $ruta_xml = "../xml/" . $nombre . ".XML";
        if (!file_exists($ruta_xml) || filesize($ruta_xml) == 0) {
            echo json_encode(['success' => false, 'mensaje' => 'Error al regenerar el XML']);
            break;
        }

        $client_id = $emisorData['sunat_client_id'];
        $client_secret = $emisorData['sunat_client_secret'];
        $ruc_remitente = $emisorData['ruc'];

        $token = $api->obtenerTokenSUNAT(
            $client_id,
            $client_secret,
            $ruc_remitente,
            $emisorData['usuario_secundario'],
            $emisorData['clave_usuario_secundario']
        );
        if (!$token) {
            echo json_encode(['success' => false, 'mensaje' => 'No se pudo obtener token de SUNAT']);
            break;
        }

        $resultado = $api->EnviarGuiaRemisionREST(
            $emisorData,
            $nombre,
            $guia['serie'],
            $guia['correlativo'],
            $client_id,
            $client_secret,
            "../",
            "../xml/",
            "../cdr/"
        );

        if ($resultado !== false && $resultado !== 0 && is_string($resultado)) {
            $ticket = $resultado;
            error_log("Ticket obtenido en reenvío para guía $id_guia: $ticket");
            sleep(3);
            $consulta = $api->ConsultarTicketGRE($token, $ticket, "../cdr/");
            if ($consulta['success']) {
                $objGuia->actualizarEstado($id_guia, 'aceptada', '1', null, null);
                echo json_encode(['success' => true, 'estado' => 'aceptada']);
            } elseif ($consulta['estado'] == 'pendiente') {
                echo json_encode(['success' => false, 'estado' => 'pendiente', 'mensaje' => 'Ticket en proceso, consultar más tarde']);
            } elseif ($consulta['estado'] == 'rechazada') {
                $error_msg = substr($consulta['mensaje'], 0, 250);
                $objGuia->actualizarEstado($id_guia, 'rechazada', '0', $consulta['codRespuesta'], $error_msg);
                echo json_encode(['success' => false, 'estado' => 'rechazada', 'mensaje' => $error_msg]);
            } else {
                $error_msg = substr($consulta['mensaje'], 0, 250);
                $objGuia->actualizarEstado($id_guia, 'no_recibida', '0', 'ERROR_CONSULTA', $error_msg);
                echo json_encode(['success' => false, 'estado' => 'no_recibida', 'mensaje' => $error_msg]);
            }
        } else {
            $objGuia->actualizarEstado($id_guia, 'no_recibida', '0', 'ERROR_ENVIO', 'El envío a SUNAT falló');
            echo json_encode(['success' => false, 'mensaje' => 'El envío falló, estado actualizado a no_recibida']);
        }
        break;

    case 'BUSCAR_UBIGEO':
        $term = $_POST['term'] ?? '';
        if (strlen($term) < 2) {
            echo json_encode(['items' => []]);
            break;
        }
        try {
            $db = $objCompartido->getConexion();
            $sql = "SELECT ubigeo, distrito, provincia, departamento 
                    FROM ubigeo 
                    WHERE distrito LIKE :term
                    LIMIT 100";
            $stmt = $db->prepare($sql);
            $like = "%$term%";
            $stmt->bindParam(':term', $like);
            $stmt->execute();
            $results = $stmt->fetchAll(PDO::FETCH_ASSOC);
            echo json_encode(['items' => $results]);
        } catch (Exception $e) {
            echo json_encode(['items' => [], 'error' => $e->getMessage()]);
        }
        break;

    default:
        echo "Acción no válida en guías";
}
?>