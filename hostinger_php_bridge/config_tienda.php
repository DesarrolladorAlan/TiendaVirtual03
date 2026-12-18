<?php
/**
 * Configuración de conexión entre la Tienda Virtual y tu BD MySQL SUNAT en Hostinger.
 * Completa los valores usando variables de entorno o tus credenciales de hPanel.
 * IMPORTANTE: Nunca subas claves reales a repositorios públicos.
 */

define('DB_HOST', getenv('DB_HOST') ?: 'localhost');
define('DB_PORT', getenv('DB_PORT') ?: '3306');
define('DB_NAME', getenv('DB_NAME') ?: 'u619026678_db_k7m2x9');
define('DB_USER', getenv('DB_USER') ?: 'u619026678_usr_a4f8c1');
define('DB_PASS', getenv('DB_PASSWORD') ?: getenv('DB_PASS') ?: '');
define('DB_CHARSET', 'utf8mb4');

// IDs por defecto en tu ERP (tabla `emisor` y `locales`)
define('TIENDA_ID_EMISOR', 1);
define('TIENDA_LOCAL_DEFAULT_ID', 1);

// Prefijo de imágenes que ya subiste en tu ERP (si `producto.imagen` guarda solo nombre de archivo)
define('TIENDA_ERP_IMAGE_PREFIX', '/uploads/productos/');

// Carpeta local donde la tienda guardará nuevas fotos subidas desde el Panel Vendedor
define('TIENDA_UPLOAD_DIR', __DIR__ . '/uploads');
define('TIENDA_UPLOAD_URL_PREFIX', '/uploads/');

// Opcional: fija una clave maestra por entorno (si queda vacía, se configura al abrir el panel)
define('TIENDA_ADMIN_PASSCODE', getenv('ADMIN_PASSCODE') ?: '');

function getTiendaPdo(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $dsn = sprintf(
        'mysql:host=%s;port=%s;dbname=%s;charset=%s',
        DB_HOST,
        DB_PORT,
        DB_NAME,
        DB_CHARSET
    );

    $pdo = new PDO($dsn, DB_USER, DB_PASS, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);

    return $pdo;
}
