<?php
spl_autoload_register(function ($class) {
    // Mapeo de namespace a ruta
    $prefix = 'PhpZip\\';
    $base_dir = __DIR__ . '/../vendor/nelexa/zip/src/';
    $len = strlen($prefix);
    if (strncmp($prefix, $class, $len) !== 0) {
        return;
    }
    $relative_class = substr($class, $len);
    $file = $base_dir . str_replace('\\', '/', $relative_class) . '.php';
    if (file_exists($file)) {
        require $file;
    }
});