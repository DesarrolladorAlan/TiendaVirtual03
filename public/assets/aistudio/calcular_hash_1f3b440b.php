<?php
// calcular_hash.php
// Calcula el hash SHA-256 de un archivo en Base64 (formato usado por SUNAT)
// Uso: desde navegador: http://tusitio.com/calcular_hash.php?file=ruta/al/archivo.zip
//       desde línea de comandos: php calcular_hash.php ruta/al/archivo.zip

if (PHP_SAPI === 'cli') {
    // Modo línea de comandos
    if ($argc < 2) {
        echo "Uso: php calcular_hash.php <ruta_al_archivo>\n";
        exit(1);
    }
    $file = $argv[1];
} else {
    // Modo web
    if (!isset($_GET['file'])) {
        echo "Especifica ?file=ruta/al/archivo.zip";
        exit;
    }
    $file = $_GET['file'];
}

if (!file_exists($file)) {
    echo "Archivo no encontrado: $file\n";
    exit(1);
}

// Calcular hash SHA-256 en binario y convertir a Base64
$hash_base64 = base64_encode(hash_file('sha256', $file, true));
$hash_hex = hash_file('sha256', $file);

echo "Archivo: $file\n";
echo "Hash (Base64): $hash_base64\n";
echo "Hash (Hex): $hash_hex\n";
?>