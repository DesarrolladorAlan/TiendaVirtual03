<?php
require_once('api_signature/XMLSecurityKey.php');
require_once('api_signature/XMLSecurityDSig.php');
require_once('api_signature/XMLSecEnc.php');

class Signature {

    public function signature_xml($flg_firma, $ruta, $ruta_firma, $pass_firma) {

    // ============================================================
    // PASO 1: Verificar que el XML exista y sea legible
    // ============================================================
    if (!file_exists($ruta)) {
        error_log("❌ signature_xml: XML no existe en la ruta: $ruta");
        return false;
    }
    if (!is_readable($ruta)) {
        error_log("❌ signature_xml: XML existe pero no es legible: $ruta");
        return false;
    }

    // ============================================================
    // PASO 2: Verificar que el certificado exista
    // ============================================================
    $ruta_firma_original = $ruta_firma;
    $ruta_firma = realpath($ruta_firma);

    if ($ruta_firma === false || !file_exists($ruta_firma)) {
        error_log("❌ signature_xml: Certificado NO encontrado.");
        error_log("   Ruta solicitada: $ruta_firma_original");
        error_log("   Ruta realpath: " . var_export($ruta_firma, true));
        error_log("   Directorio actual (getcwd): " . getcwd());
        return false;
    }
    if (!is_readable($ruta_firma)) {
        error_log("❌ signature_xml: Certificado sin permisos de lectura: $ruta_firma");
        return false;
    }

    error_log("ℹ️ signature_xml: Certificado encontrado en $ruta_firma (" . filesize($ruta_firma) . " bytes)");

    // ============================================================
    // PASO 3: Leer el PFX
    // ============================================================
    $pfx = file_get_contents($ruta_firma);

    if ($pfx === false || strlen($pfx) === 0) {
        error_log("❌ signature_xml: No se pudo leer el PFX o el archivo está vacío: $ruta_firma");
        return false;
    }

    // ============================================================
    // PASO 4: Abrir el PFX con OpenSSL (con captura de errores)
    // ============================================================
    $key = [];
    $resultado = openssl_pkcs12_read($pfx, $key, $pass_firma);

    if (!$resultado) {
        // Capturar TODOS los errores de OpenSSL para saber la causa real
        $errores = [];
        while ($e = openssl_error_string()) {
            $errores[] = $e;
        }
        $errores_str = empty($errores) ? '(OpenSSL no devolvió errores)' : implode(" | ", $errores);

        error_log("❌ signature_xml: openssl_pkcs12_read FALLÓ");
        error_log("   Pass usada: [$pass_firma]");
        error_log("   Ruta PFX: $ruta_firma");
        error_log("   Errores OpenSSL: $errores_str");
        return false;
    }

    if (empty($key['pkey'])) {
        error_log("❌ signature_xml: El PFX se abrió pero NO contiene clave privada (pkey)");
        return false;
    }
    if (empty($key['cert'])) {
        error_log("❌ signature_xml: El PFX se abrió pero NO contiene certificado (cert)");
        return false;
    }

    error_log("✅ signature_xml: PFX abierto correctamente. Procediendo a firmar.");

    // ============================================================
    // PASO 5: Cargar el XML en DOMDocument
    // ============================================================
    $doc = new DOMDocument();
    $doc->formatOutput = false;
    $doc->preserveWhiteSpace = true;

    if (!$doc->load($ruta)) {
        error_log("❌ signature_xml: No se pudo cargar el XML en DOMDocument: $ruta");
        return false;
    }

    // ============================================================
    // PASO 6: Configurar el firmador
    // ============================================================
    $objDSig = new XMLSecurityDSig();
    $objDSig->setCanonicalMethod(XMLSecurityDSig::C14N);

    $objDSig->addReference(
        $doc,
        XMLSecurityDSig::SHA1,
        ['http://www.w3.org/2000/09/xmldsig#enveloped-signature'],
        [
            'force_uri' => true,
            'id_name' => 'ID',
            'overwrite' => false
        ]
    );

    $objKey = new XMLSecurityKey(XMLSecurityKey::RSA_SHA1, ['type' => 'private']);
    $objKey->loadKey($key["pkey"]);

    $objDSig->add509Cert($key["cert"], true, false);

    // ============================================================
    // PASO 7: Verificar que existe el ExtensionContent donde firmar
    // ============================================================
    $extensionContent = $doc->getElementsByTagName("ExtensionContent")->item($flg_firma);

    if (!$extensionContent) {
        error_log("❌ signature_xml: No se encontró ExtensionContent con índice $flg_firma en el XML");
        return false;
    }

    // ============================================================
    // PASO 8: Firmar
    // ============================================================
    try {
        $objDSig->sign($objKey, $extensionContent);
    } catch (Exception $e) {
        error_log("❌ signature_xml: Excepción al firmar: " . $e->getMessage());
        return false;
    }

    // ============================================================
    // PASO 9: Verificar que la firma se insertó
    // ============================================================
    $signatureNode = $doc->getElementsByTagName('Signature')->item(0);
    if (!$signatureNode) {
        error_log("❌ signature_xml: Después de firmar, no se encontró nodo <Signature> en el XML");
        return false;
    }
    $signatureNode->setAttribute('Id', 'SignatureSP');

    // ============================================================
    // PASO 10: Guardar
    // ============================================================
    if ($doc->save($ruta) === false) {
        error_log("❌ signature_xml: No se pudo guardar el XML firmado en: $ruta");
        return false;
    }

    // Verificación final: releer el archivo y confirmar que contiene <ds:Signature
    $contenidoFinal = file_get_contents($ruta);
    if (strpos($contenidoFinal, '<ds:Signature') === false &&
        strpos($contenidoFinal, '<Signature') === false) {
        error_log("❌ signature_xml: El XML guardado NO contiene la firma digital");
        return false;
    }

    error_log("✅ signature_xml: XML firmado y guardado correctamente en $ruta");
    return true;
}
}
?>