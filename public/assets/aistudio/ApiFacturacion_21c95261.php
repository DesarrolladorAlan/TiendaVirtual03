<?php
require_once('signature.php');
require_once __DIR__ . '/autoload_phpzip.php'; // autoload manual

use PhpZip\ZipFile;
use PhpZip\Constants\ZipCompressionMethod;

class ApiFacturacion
{
    /**
     * Enviar comprobante electrónico (Factura, Boleta, Nota de Crédito/Débito) a PRODUCCIÓN
     * @param array  $emisor           Datos del emisor (ruc, usuario_secundario, clave_usuario_secundario)
     * @param string $nombreXML        Nombre base del archivo (sin extensión)
     * @param string $ruta_certificado Ruta donde está el certificado (ej: "../")
     * @param string $ruta_archivo_xml Ruta donde se guardan los XML (ej: "../xml/")
     * @param string $ruta_archivo_cdr Ruta donde se guardarán los CDR (ej: "../cdr/")
     * @return int 1 si éxito, 0 si error
     */
    public function EnviarComprobanteElectronico($emisor, $nombreXML, $ruta_certificado = "", $ruta_archivo_xml = "xml/", $ruta_archivo_cdr = "cdr/")
    {
        // ---------- PASO 1: FIRMAR XML ----------
        $objFirma = new Signature();
        $flg_firma = 0;
        $ruta_xml = $ruta_archivo_xml . $nombreXML . ".XML";
        $ruta_firma = $ruta_certificado . 'certificado.pfx';
        $pass_firma = 'ALMELWAX62';

        $objFirma->signature_xml($flg_firma, $ruta_xml, $ruta_firma, $pass_firma);

        // ---------- PASO 2: COMPRIMIR XML EN ZIP ----------
        $zip = new ZipArchive();
        $nombreZip = $nombreXML . '.ZIP';
        $ruta_zip = $ruta_archivo_xml . $nombreZip;

        if ($zip->open($ruta_zip, ZipArchive::CREATE) === TRUE) {
            $zip->addFile($ruta_xml, $nombreXML . '.XML');
            $zip->close();
        } else {
            error_log("ERROR: No se pudo crear el archivo ZIP");
            echo "Error: No se pudo crear el ZIP.";
            return 0;
        }

        // Verificar que el ZIP se haya creado correctamente
        if (!file_exists($ruta_zip) || filesize($ruta_zip) == 0) {
            error_log("ERROR: El archivo ZIP no existe o está vacío");
            echo "Error: El ZIP no se generó correctamente.";
            return 0;
        }
        error_log("ZIP creado correctamente, tamaño: " . filesize($ruta_zip));

        // ---------- PASO 3: CODIFICAR ZIP EN BASE64 ----------
        $contenido_del_zip = base64_encode(file_get_contents($ruta_zip));

        // ---------- PASO 4: ENDPOINT DE PRODUCCIÓN PARA FACTURAS (SOAP) ----------
        // Cambia esto:
        $ws = "https://e-factura.sunat.gob.pe/ol-ti-itcpfegem/billService";

        // Por esto (para pruebas):
        //$ws = "https://e-beta.sunat.gob.pe/ol-ti-itcpfegem-beta/billService";
                    
        // ---------- PASO 5: CONSTRUIR SOAP ENVELOPE (CORREGIDO) ----------
        $ruc = trim($emisor['ruc']);
        $usuario = trim($emisor['usuario_secundario']);
        $clave = trim($emisor['clave_usuario_secundario']);

        $xml_envio = '<?xml version="1.0" encoding="UTF-8"?>' . "\n" .
        '<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ser="http://service.sunat.gob.pe" xmlns:wsse="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-secext-1.0.xsd">
            <soapenv:Header>
                <wsse:Security>
                    <wsse:UsernameToken>
                        <wsse:Username>' . $ruc . $usuario . '</wsse:Username>
                        <wsse:Password>' . $clave . '</wsse:Password>
                    </wsse:UsernameToken>
                </wsse:Security>
            </soapenv:Header>
            <soapenv:Body>
                <ser:sendBill>
                    <fileName>' . $nombreZip . '</fileName>
                    <contentFile>' . $contenido_del_zip . '</contentFile>
                </ser:sendBill>
            </soapenv:Body>
        </soapenv:Envelope>';

        error_log("=== SOAP ENVELOPE ===");
        error_log($xml_envio);
        error_log("======================");
        // === FIN DEPURACIÓN ===

        // Cabeceras HTTP
        $headers = array(
            "Content-type: text/xml; charset=\"utf-8\"",
            "Accept: text/xml",
            "Cache-Control: no-cache",
            "Pragma: no-cache",
            "SOAPAction: ",
            "Content-Length: " . strlen($xml_envio)
        );

        // ---------- PASO 6: ENVIAR VÍA CURL (VERSIÓN CORREGIDA) ----------
        $ch = curl_init();

        // Configuración básica
        curl_setopt($ch, CURLOPT_URL, $ws);
        curl_setopt($ch, CURLOPT_POST, true);
        curl_setopt($ch, CURLOPT_POSTFIELDS, $xml_envio);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_HTTPHEADER, $headers);
        curl_setopt($ch, CURLOPT_TIMEOUT, 120);
        curl_setopt($ch, CURLOPT_CONNECTTIMEOUT, 30);

        // --- OPCIONES CRÍTICAS PARA SSL/TLS ---
        // 1. Forzar el uso de TLS 1.2 (SUNAT lo requiere)
        curl_setopt($ch, CURLOPT_SSLVERSION, CURL_SSLVERSION_TLSv1_2);

        // 2. Deshabilitar la verificación del peer (útil para entornos locales con certificados de prueba, pero en producción deberías usar CURLOPT_CAINFO)
        curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, 0);
        curl_setopt($ch, CURLOPT_SSL_VERIFYHOST, 0);

        // 3. (Opcional pero recomendado) Si tienes el archivo cacert.pem actualizado, úsalo:
        // curl_setopt($ch, CURLOPT_CAINFO, dirname(__FILE__) . "/cacert.pem");
        // -------------------------------------

        // 4. Activar verbose para depurar el handshake SSL (muy útil)
        curl_setopt($ch, CURLOPT_VERBOSE, true);
        $verbose = fopen('php://temp', 'w+');
        curl_setopt($ch, CURLOPT_STDERR, $verbose);

        $respuesta = curl_exec($ch);
        $httpcode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $curl_error = curl_error($ch);

        // --- Leer y loguear la información verbose ---
        rewind($verbose);
        $verboseLog = stream_get_contents($verbose);
        error_log("=== VERBOSE CURL ===");
        error_log($verboseLog);
        error_log("====================");
        fclose($verbose);
        // ---------------------------------------------

        curl_close($ch);

        // --- DEPURACIÓN ---
        error_log("=== ENVÍO A SUNAT ===");
        error_log("Código HTTP: " . $httpcode);
        error_log("Respuesta (inicio): " . substr($respuesta, 0, 1000)); // Primeros 1000 caracteres
        error_log("====================");
        // --- FIN DEPURACIÓN ---

        if ($respuesta === false) {
            error_log("ERROR cURL en envío a SUNAT: " . $curl_error);
            echo "Error de conexión cURL: " . $curl_error;
            return 0;
        }

        // ---------- PASO 7: PROCESAR RESPUESTA ----------
        $doc = new DOMDocument();
        if (!$doc->loadXML($respuesta)) {
            error_log("ERROR: No se pudo parsear la respuesta de SUNAT como XML");
            echo "Error: Respuesta inválida de SUNAT.";
            return 0;
        }

        // Si hay error HTTP (500, 400, etc)
        if ($httpcode != 200) {
            $faultcode = $doc->getElementsByTagName('faultcode')->item(0)->nodeValue ?? 'Desconocido';
            $faultstring = $doc->getElementsByTagName('faultstring')->item(0)->nodeValue ?? 'Error sin descripción';
            error_log("Error SUNAT (HTTP $httpcode): $faultcode - $faultstring");
            echo "Error SUNAT: $faultcode - $faultstring";
            return 0;
        }

        // 🔥 FIX CRÍTICO: SUNAT puede responder 200 OK pero con un faultstring (rechazo del XML)
        // Ejemplo: Error 2017 (RUC vacío) o Error 1033 (fecha).
        // Si el XML de respuesta contiene 'faultstring', ES UN RECHAZO.
        $faultstring_node = $doc->getElementsByTagName('faultstring')->item(0);
        
        if ($faultstring_node) {
            $faultcode = $doc->getElementsByTagName('faultcode')->item(0)->nodeValue ?? 'Desconocido';
            $faultstring = $faultstring_node->nodeValue;
            
            error_log("SUNAT RECHAZÓ EL COMPROBANTE: $faultcode - $faultstring");
            
            // Creamos un CDR "falso" para que quede registro del error
            $contenido_cdr_error = '<?xml version="1.0" encoding="UTF-8"?><ApplicationResponse><cac:DocumentResponse><cac:Response><cbc:ResponseCode>'.$faultcode.'</cbc:ResponseCode><cbc:Description>'.$faultstring.'</cbc:Description></cac:Response></cac:DocumentResponse></ApplicationResponse>';
            $ruta_cdr_xml_error = $ruta_archivo_cdr . 'R-' . $nombreXML . '.XML';
            file_put_contents($ruta_cdr_xml_error, $contenido_cdr_error);
            
            // Devolvemos 0 para que el controlador sepa que falló y NO ponga "aceptada"
            return 0; 
        }

        // Si llegó aquí, es porque NO hay faultstring. Verificamos que exista el applicationResponse (Aceptado)
        if ($doc->getElementsByTagName('applicationResponse')->item(0)) {
            $cdr_zip_base64 = $doc->getElementsByTagName('applicationResponse')->item(0)->nodeValue;
            $cdr_zip = base64_decode($cdr_zip_base64);
            $ruta_cdr_zip = $ruta_archivo_cdr . 'R-' . $nombreZip;
            file_put_contents($ruta_cdr_zip, $cdr_zip);

            $zip_cdr = new ZipArchive();
            if ($zip_cdr->open($ruta_cdr_zip) === TRUE) {
                $zip_cdr->extractTo($ruta_archivo_cdr);
                $zip_cdr->close();
                error_log("CDR recibido y extraído correctamente. Comprobante ACEPTADO.");
                return 1;
            } else {
                error_log("ERROR: No se pudo extraer el CDR (pero SUNAT aceptó).");
                echo "Error: No se pudo extraer el CDR.";
                return 0;
            }
        } else {
            error_log("SUNAT devolvió una respuesta desconocida.");
            echo "Error: Respuesta desconocida de SUNAT.";
            return 0;
        }
    }

    //Enviar FE de: RC y RA (Resúmenes y Bajas) - PRODUCCIÓN
    public function EnviarResumenComprobantes($emisor, $nombre, $rutacertificado = "", $ruta_archivo_xml = "xml/", $ruta_archivo_cdr = "cdr/")
    {
        //PASO 02 - FIRMAR XML - INICIO
        $objFirma = new Signature();
        $flg_firma = 0;
        $ruta = $ruta_archivo_xml . $nombre . '.XML';

        $ruta_firma = $rutacertificado . 'certificado.pfx';
        $pass_firma = 'ALMELWAX62';

        $objFirma->signature_xml($flg_firma, $ruta, $ruta_firma, $pass_firma);
        //PASO 02 - FIN

        //PASO 03 - ZIP
        $zip = new ZipArchive();
        $nombrezip = $nombre . '.ZIP';
        $ruta_zip = $ruta_archivo_xml . $nombre . '.ZIP';

        if ($zip->open($ruta_zip, ZipArchive::CREATE) == TRUE) {
            $zip->addFile($ruta, $nombre . '.XML');
            $zip->close();
        }

        //PASO 04 - ENCODE
        $ruta_archivo = $ruta_zip;
        $nombre_archivo = $nombrezip;
        $contenido_del_zip = base64_encode(file_get_contents($ruta_archivo));

        //PASO 05: ENVIO Y RPTA DE SUNAT - WS DE PRODUCCIÓN
        $ws = "https://e-factura.sunat.gob.pe/ol-ti-itcpfegem/billService"; // Producción

        $xml_envio ='<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ser="http://service.sunat.gob.pe" xmlns:wsse="http://docs.oasisopen.org/wss/2004/01/oasis-200401-wss-wssecurity-secext-1.0.xsd">
            <soapenv:Header>
                <wsse:Security>
                    <wsse:UsernameToken>
                        <wsse:Username>' . $emisor['ruc'] . $emisor['usuario_secundario'] . '</wsse:Username>
                        <wsse:Password>' . $emisor['clave_usuario_secundario'] . '</wsse:Password>
                    </wsse:UsernameToken>
                </wsse:Security>
            </soapenv:Header>
            <soapenv:Body>
                <ser:sendSummary>
                    <fileName>' . $nombre_archivo . '</fileName>
                    <contentFile>' . $contenido_del_zip . '</contentFile>
                </ser:sendSummary>
            </soapenv:Body>
        </soapenv:Envelope>';

        $header = array(
            "Content-type: text/xml; charset=\"utf-8\"",
            "Accept: text/xml",
            "Cache-Control: no-cache",
            "Pragma: no-cache",
            "SOAPAction: ",
            "Content-Length: " . strlen($xml_envio)
        );

        $ch = curl_init();
        curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, 0);
        curl_setopt($ch, CURLOPT_SSL_VERIFYHOST, 0);
        curl_setopt($ch, CURLOPT_URL, $ws);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_HTTPAUTH, CURLAUTH_ANY);
        curl_setopt($ch, CURLOPT_TIMEOUT, 60);
        curl_setopt($ch, CURLOPT_POST, true);
        curl_setopt($ch, CURLOPT_POSTFIELDS, $xml_envio);
        curl_setopt($ch, CURLOPT_HTTPHEADER, $header);

        $response = curl_exec($ch);
        $httpcode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        if ($response === false) {
            error_log("ERROR cURL en resumen: " . curl_error($ch));
            return 0;
        }

        $doc = new DOMDocument();
        if (!$doc->loadXML($response)) {
            error_log("ERROR: Respuesta inválida en resumen");
            return 0;
        }

        if ($httpcode != 200) {
            $faultcode = $doc->getElementsByTagName('faultcode')->item(0)->nodeValue ?? 'Desconocido';
            $faultstring = $doc->getElementsByTagName('faultstring')->item(0)->nodeValue ?? '';
            error_log("Error SUNAT resumen: $faultcode - $faultstring");
            return 0;
        }

        if (isset($doc->getElementsByTagName('ticket')->item(0)->nodeValue)) {
            $ticket = $doc->getElementsByTagName('ticket')->item(0)->nodeValue;
            return $ticket;
        } else {
            $faultcode = $doc->getElementsByTagName('faultcode')->item(0)->nodeValue ?? 'Desconocido';
            $faultstring = $doc->getElementsByTagName('faultstring')->item(0)->nodeValue ?? '';
            error_log("Error SUNAT resumen (sin ticket): $faultcode - $faultstring");
            return 0;
        }
    }
 

    /**
     * Enviar Guía de Remisión Electrónica (GRE) a PRODUCCIÓN vía API REST
     * @param array  $emisor           Datos del emisor (ruc, usuario_secundario, clave_usuario_secundario)
     * @param string $nombreXML        Nombre base del archivo (sin extensión) ej: "10409869136-09-T001-00000007"
     * @param string $serie            Serie de la guía (ej: "T001")
     * @param int    $correlativo      Correlativo (número entero)
     * @param string $client_id        Client ID generado en SUNAT
     * @param string $client_secret    Client Secret generado en SUNAT
     * @param string $ruta_certificado Ruta del certificado
     * @param string $ruta_archivo_xml Ruta de los XML
     * @param string $ruta_archivo_cdr Ruta para guardar CDR (opcional)
     * @return int 1 si éxito, 0 si error
     */
    public function EnviarGuiaRemisionREST($emisor, $nombreXML, $serie, $correlativo, $client_id, $client_secret, $ruta_certificado = "", $ruta_archivo_xml = "xml/", $ruta_archivo_cdr = "cdr/")
    {
        // ------------------------------------------------------------------
        // 1. Obtener token de autenticación (usando client_id/client_secret)
        // ------------------------------------------------------------------
        $ruc = trim($emisor['ruc']);
        $usuario = trim($emisor['usuario_secundario']);
        $password = trim($emisor['clave_usuario_secundario']);
        $token = $this->obtenerTokenSUNAT($client_id, $client_secret, $ruc, $usuario, $password);
        if (!$token) {
            error_log("Error: No se pudo obtener token de SUNAT.");
            echo "Error: No se pudo obtener token de SUNAT.";
            return 0;
        }

        // ------------------------------------------------------------------
        // 2. Firmar el XML de la guía (debe estar previamente generado)
        // ------------------------------------------------------------------
        $objFirma = new Signature();
        $flg_firma = 0;
        $ruta_xml = $ruta_archivo_xml . $nombreXML . ".XML";
        $ruta_firma = $ruta_certificado . 'certificado.pfx';
        $pass_firma = 'ALMELWAX62';
        $resultadoFirma = $objFirma->signature_xml($flg_firma, $ruta_xml, $ruta_firma, $pass_firma);
        if (!$resultadoFirma) {
            error_log("ERROR: No se pudo firmar el XML");
            echo "Error en la firma del XML.";
            return 0;
        }

        // Verificar que el XML firmado exista
        if (!file_exists($ruta_xml) || filesize($ruta_xml) == 0) {
            error_log("ERROR: El XML firmado no existe o está vacío");
            echo "Error: El XML firmado no se generó correctamente.";
            return 0;
        }

        // ------------------------------------------------------------------
        // 3. Leer contenido del XML firmado
        // ------------------------------------------------------------------
        $contenido_xml = file_get_contents($ruta_xml);

        // ------------------------------------------------------------------
        // 4. Crear ZIP con compresión "store" (sin comprimir)
        // ------------------------------------------------------------------
        $ruta_zip = $ruta_archivo_xml . $nombreXML . '.zip';
        $zip = new ZipArchive();
        if ($zip->open($ruta_zip, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) {
            error_log("ERROR: No se pudo crear el archivo ZIP");
            echo "Error: No se pudo crear el ZIP.";
            return 0;
        }

        // Nombre interno del archivo dentro del ZIP (extensión .xml en minúsculas, según tu sistema)
        $nombreInterno = $nombreXML . '.xml';
        $zip->addFromString($nombreInterno, $contenido_xml);
        // Forzar compresión store (obligatorio para GRE)
        $zip->setCompressionName($nombreInterno, ZipArchive::CM_STORE);
        $zip->close();

        // ------------------------------------------------------------------
        // 5. Calcular hash SHA-256 del archivo ZIP (en hexadecimal)
        // ------------------------------------------------------------------
        $hashZip = hash_file('sha256', $ruta_zip);  // Esto devuelve hash en hex

        // Codificar el ZIP completo en base64 para el campo arcGreZip
        $arcGreZip = base64_encode(file_get_contents($ruta_zip));

        error_log("ZIP de guía creado con ZipArchive (store), tamaño: " . filesize($ruta_zip));
        error_log("Hash ZIP (hex): " . $hashZip);

        // ------------------------------------------------------------------
        // 6. Construir el payload JSON según especificación de SUNAT
        // ------------------------------------------------------------------
        $payload = [
            'archivo' => [
                'nomArchivo' => $nombreXML . '.zip',
                'arcGreZip'  => $arcGreZip,
                'hashZip'    => $hashZip   // ¡OJO! Es en hexadecimal, no base64
            ]
        ];
        $json_payload = json_encode($payload);

        // ------------------------------------------------------------------
        // 7. Endpoint REST para GRE (producción)
        // ------------------------------------------------------------------
        $correlativo_pad = str_pad($correlativo, 8, '0', STR_PAD_LEFT);
        $url_envio = "https://api-cpe.sunat.gob.pe/v1/contribuyente/gem/comprobantes/" . $ruc . "-09-" . $serie . "-" . $correlativo_pad;

        // ------------------------------------------------------------------
        // 8. Cabeceras HTTP
        // ------------------------------------------------------------------
        $headers = [
            "Content-Type: application/json",
            "Authorization: Bearer " . $token,
            "Client-ID: " . $client_id,
            "Client-Secret: " . $client_secret
        ];

        error_log("=== Envío Guía REST ===");
        error_log("URL: " . $url_envio);
        error_log("Headers: Authorization: Bearer ... , Client-ID: $client_id");
        error_log("Payload: " . $json_payload);
        error_log("========================");

        // ------------------------------------------------------------------
        // 9. Ejecutar petición cURL
        // ------------------------------------------------------------------
        $ch = curl_init();
        curl_setopt($ch, CURLOPT_URL, $url_envio);
        curl_setopt($ch, CURLOPT_POST, true);
        curl_setopt($ch, CURLOPT_POSTFIELDS, $json_payload);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, 0);
        curl_setopt($ch, CURLOPT_SSL_VERIFYHOST, 0);
        curl_setopt($ch, CURLOPT_TIMEOUT, 60);
        curl_setopt($ch, CURLOPT_HTTPHEADER, $headers);

        $respuesta = curl_exec($ch);
        $httpcode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $curl_error = curl_error($ch);
        curl_close($ch);

        error_log("Código HTTP guía: " . $httpcode);
        error_log("Respuesta guía: " . $respuesta);

        // ------------------------------------------------------------------
        // 10. Procesar respuesta
        // ------------------------------------------------------------------
        if ($respuesta === false) {
            error_log("ERROR cURL en envío de guía: " . $curl_error);
            echo "Error de conexión cURL: " . $curl_error;
            return 0;
        }

        $respuesta_json = json_decode($respuesta, true);
        if ($httpcode == 200) {
            $ticket = $respuesta_json['numTicket'] ?? null;
            error_log("Ticket recibido: " . $ticket);
            return $ticket;   // antes era return 1
        } else {
            $error_msg = $respuesta_json['mensaje'] ?? $respuesta_json['error'] ?? 'Error desconocido';
            if (isset($respuesta_json['errors'][0]['msg'])) {
                $error_msg = $respuesta_json['errors'][0]['msg'];
            }
            error_log("Error SUNAT (guía): HTTP $httpcode - $error_msg");
            echo "Error SUNAT: $error_msg";
            return 0;
        }
    }


    public function obtenerTokenSUNAT($client_id, $client_secret, $ruc, $usuario, $password)
    {
        $url = "https://api-seguridad.sunat.gob.pe/v1/clientessol/" . trim($client_id) . "/oauth2/token/";

        $data = [
            'grant_type' => 'password',
            'scope' => 'https://api-cpe.sunat.gob.pe',
            'client_id' => trim($client_id),
            'client_secret' => trim($client_secret),
            'username' => trim($ruc . $usuario),
            'password' => trim($password)
        ];

        $ch = curl_init();
        curl_setopt_array($ch, [
            CURLOPT_URL => $url,
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => http_build_query($data),
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER => ["Content-Type: application/x-www-form-urlencoded"],
            CURLOPT_SSL_VERIFYPEER => false,
            CURLOPT_SSL_VERIFYHOST => false
        ]);

        $response = curl_exec($ch);
        $httpcode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        error_log("=== TOKEN DEBUG ===");
        error_log("HTTP: $httpcode");
        error_log("RESP: $response");

        if ($httpcode == 200) {
            $json = json_decode($response, true);
            return $json['access_token'] ?? null;
        }

        return null;
    }



    public function ConsultarTicket($emisor, $cabecera, $ticket, $ruta_archivo_cdr ="cdr/")
    {
        $ws = "https://e-factura.sunat.gob.pe/ol-ti-itcpfegem/billService"; // Producción
        $xml_envio ='<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ser="http://service.sunat.gob.pe" xmlns:wsse="http://docs.oasisopen.org/wss/2004/01/oasis-200401-wss-wssecurity-secext-1.0.xsd">
            <soapenv:Header>
            <wsse:Security>
                <wsse:UsernameToken>
                    <wsse:Username>' . $emisor['ruc'] . $emisor['usuario_secundario'] . '</wsse:Username>
                    <wsse:Password>' . $emisor['clave_usuario_secundario'] . '</wsse:Password>
                </wsse:UsernameToken>
            </wsse:Security>
            </soapenv:Header>
            <soapenv:Body>
            <ser:getStatus>
                <ticket>' . $ticket . '</ticket>
            </ser:getStatus>
            </soapenv:Body>
        </soapenv:Envelope>';

        $header = array(
            "Content-type: text/xml; charset=\"utf-8\"",
            "Accept: text/xml",
            "Cache-Control: no-cache",
            "Pragma: no-cache",
            "SOAPAction: ",
            "Content-Length: " . strlen($xml_envio)
        );

        $ch = curl_init();
        curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, 0);
        curl_setopt($ch, CURLOPT_SSL_VERIFYHOST, 0);
        curl_setopt($ch, CURLOPT_URL, $ws);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_HTTPAUTH, CURLAUTH_ANY);
        curl_setopt($ch, CURLOPT_TIMEOUT, 60);
        curl_setopt($ch, CURLOPT_POST, true);
        curl_setopt($ch, CURLOPT_POSTFIELDS, $xml_envio);
        curl_setopt($ch, CURLOPT_HTTPHEADER, $header);

        $response = curl_exec($ch);
        $httpcode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        if ($response === false) {
            error_log("ERROR cURL en consultar ticket");
            return 0;
        }

        $doc = new DOMDocument();
        if (!$doc->loadXML($response)) {
            error_log("ERROR: Respuesta inválida en consultar ticket");
            return 0;
        }

        if ($httpcode != 200) {
            $faultcode = $doc->getElementsByTagName('faultcode')->item(0)->nodeValue ?? 'Desconocido';
            $faultstring = $doc->getElementsByTagName('faultstring')->item(0)->nodeValue ?? '';
            error_log("Error SUNAT consultar ticket: $faultcode - $faultstring");
            return 0;
        }

        if (isset($doc->getElementsByTagName('content')->item(0)->nodeValue)) {
            $cdr = $doc->getElementsByTagName('content')->item(0)->nodeValue;
            $cdr = base64_decode($cdr);
            $nombre = $emisor['ruc'] . '-' . $cabecera['tipodoc'] . '-' . $cabecera['serie'] . '-' . $cabecera['correlativo'];
            $nombrezip = $nombre . '.ZIP';
            $ruta_cdr_zip = $ruta_archivo_cdr . 'R-' . $nombrezip;
            file_put_contents($ruta_cdr_zip, $cdr);

            $zip_cdr = new ZipArchive();
            if ($zip_cdr->open($ruta_cdr_zip) === TRUE) {
                $zip_cdr->extractTo($ruta_archivo_cdr, 'R-' . $nombre . '.XML');
                $zip_cdr->close();
                return 1;
            } else {
                error_log("ERROR: No se pudo extraer CDR en consultar ticket");
                return 0;
            }
        } else {
            $faultcode = $doc->getElementsByTagName('faultcode')->item(0)->nodeValue ?? 'Desconocido';
            $faultstring = $doc->getElementsByTagName('faultstring')->item(0)->nodeValue ?? '';
            error_log("Error SUNAT consultar ticket (sin content): $faultcode - $faultstring");
            return 0;
        }
    }

    function consultarComprobante($emisor, $comprobante)
    {
        try {
            $ws = "https://e-factura.sunat.gob.pe/ol-it-wsconscpegem/billConsultService"; // Servicio de consulta de comprobantes
            $xml_post_string = '<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" 
                xmlns:ser="http://service.sunat.gob.pe" 
                xmlns:wsse="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-secext-1.0.xsd">
                <soapenv:Header>
                    <wsse:Security>
                        <wsse:UsernameToken>
                            <wsse:Username>' . $emisor['ruc'] . $emisor['usuario_secundario'] . '</wsse:Username>
                            <wsse:Password>' . $emisor['clave_usuario_secundario'] . '</wsse:Password>
                        </wsse:UsernameToken>
                    </wsse:Security>
                </soapenv:Header>
                <soapenv:Body>
                    <ser:getStatus>
                        <rucComprobante>' . $emisor['ruc'] . '</rucComprobante>
                        <tipoComprobante>' . $comprobante['tipodoc'] . '</tipoComprobante>
                        <serieComprobante>' . $comprobante['serie'] . '</serieComprobante>
                        <numeroComprobante>' . $comprobante['correlativo'] . '</numeroComprobante>
                    </ser:getStatus>
                </soapenv:Body>
            </soapenv:Envelope>';

            $headers = array(
                "Content-type: text/xml; charset=\"utf-8\"",
                "Accept: text/xml",
                "Cache-Control: no-cache",
                "Pragma: no-cache",
                "SOAPAction: ",
                "Content-length: " . strlen($xml_post_string),
            );

            $ch = curl_init();
            curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, 0);
            curl_setopt($ch, CURLOPT_SSL_VERIFYHOST, 0);
            curl_setopt($ch, CURLOPT_URL, $ws);
            curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
            curl_setopt($ch, CURLOPT_HTTPAUTH, CURLAUTH_ANY);
            curl_setopt($ch, CURLOPT_TIMEOUT, 60);
            curl_setopt($ch, CURLOPT_POST, true);
            curl_setopt($ch, CURLOPT_POSTFIELDS, $xml_post_string);
            curl_setopt($ch, CURLOPT_HTTPHEADER, $headers);

            $response = curl_exec($ch);
            $httpcode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);

            if ($response === false) {
                return "Error de conexión";
            }

            $doc = new DOMDocument();
            $doc->loadXML($response);
            if ($httpcode != 200) {
                $faultcode = $doc->getElementsByTagName('faultcode')->item(0)->nodeValue ?? 'Desconocido';
                $faultstring = $doc->getElementsByTagName('faultstring')->item(0)->nodeValue ?? '';
                return "Error: $faultcode - $faultstring";
            }

            $statusCode = $doc->getElementsByTagName('statusCode')->item(0)->nodeValue ?? '';
            $statusMessage = $doc->getElementsByTagName('statusMessage')->item(0)->nodeValue ?? '';
            return "Código: $statusCode - Mensaje: $statusMessage";
        } catch (Exception $e) {
            return "SUNAT ESTA FUERA SERVICIO: " . $e->getMessage();
        }
    }

       /**
     * Consultar el estado de un ticket de Guía de Remisión (GRE) vía REST
     * según documentación SUNAT: 
     * GET /v1/contribuyente/gem/comprobantes/envios/{numTicket}
     */
    public function ConsultarTicketGRE($token, $ticket, $ruta_archivo_cdr = "cdr/")
    {
        $url = "https://api-cpe.sunat.gob.pe/v1/contribuyente/gem/comprobantes/envios/" . urlencode($ticket);
        
        $headers = [
            "Authorization: Bearer " . $token,
            "Content-Type: application/json"
        ];
        
        $ch = curl_init();
        curl_setopt($ch, CURLOPT_URL, $url);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_HTTPHEADER, $headers);
        curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, 0);
        curl_setopt($ch, CURLOPT_SSL_VERIFYHOST, 0);
        
        $respuesta = curl_exec($ch);
        $httpcode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        
        error_log("Consulta ticket GRE: HTTP $httpcode, respuesta: $respuesta");
        
        if ($httpcode == 200) {
            $data = json_decode($respuesta, true);
            $codRespuesta = $data['codRespuesta'] ?? '';
            
            if ($codRespuesta == '0') {
                // Envío OK
                if (isset($data['arcCdr']) && !empty($data['arcCdr'])) {
                    $cdr_base64 = $data['arcCdr'];
                    $cdr_zip = base64_decode($cdr_base64);
                    $nombre_cdr = "R-" . $ticket . ".zip";
                    $ruta_cdr_zip = $ruta_archivo_cdr . $nombre_cdr;
                    file_put_contents($ruta_cdr_zip, $cdr_zip);
                    
                    $zip = new ZipArchive();
                    if ($zip->open($ruta_cdr_zip) === true) {
                        $zip->extractTo($ruta_archivo_cdr);
                        $zip->close();
                    }
                }
                return ['success' => true, 'estado' => 'aceptada', 'codRespuesta' => '0'];
            } elseif ($codRespuesta == '98') {
                return ['success' => false, 'estado' => 'pendiente', 'codRespuesta' => '98', 'mensaje' => 'Ticket en proceso'];
            } elseif ($codRespuesta == '99') {
                $errorMsg = $data['error']['desError'] ?? 'Error en el envío';
                $errorCode = $data['error']['numError'] ?? '';
                return ['success' => false, 'estado' => 'rechazada', 'codRespuesta' => '99', 'mensaje' => "$errorCode - $errorMsg"];
            } else {
                return ['success' => false, 'estado' => 'desconocido', 'mensaje' => 'Respuesta inesperada'];
            }
        } else {
            return ['success' => false, 'estado' => 'error', 'mensaje' => "HTTP $httpcode - " . substr($respuesta, 0, 250)];
        }
    }

}
?>