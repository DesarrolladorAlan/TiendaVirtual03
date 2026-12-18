<?php
/**
 * config.php — Configuración global del sistema
 * Se carga ANTES de cualquier session_start().
 */

// ---------- Sesiones seguras ----------
// use_strict_mode: rechaza IDs de sesión no generados por el servidor
// (esto corta el bucle ERR_TOO_MANY_REDIRECTS de raíz)
if (session_status() === PHP_SESSION_NONE) {
    ini_set('session.use_strict_mode', 1);
    ini_set('session.use_only_cookies', 1);
    ini_set('session.cookie_httponly', 1);
    ini_set('session.gc_maxlifetime', 7200); // 2 horas
    if (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') {
        ini_set('session.cookie_secure', 1);
    }
    ini_set('session.cookie_samesite', 'Lax');
    session_start();
}

// ---------- Datos de conexión ----------
// 🔥 CAMBIA ESTOS VALORES A LOS REALES DEL HOSTING O LOCAL
define('DB_HOST', 'localhost');
define('DB_NAME', 'u619026678_weallytumex');
define('DB_USER', 'root');           // En hosting: u619026678_fsfdtytup
define('DB_PASS', '');               // En hosting: i3>SBamPX&P
define('DB_CHARSET', 'utf8mb4');

// ---------- Zona horaria ----------
date_default_timezone_set('America/Lima');

// ---------- Configuración de errores ----------
ini_set('display_errors', 1);   // ⚠️ pon 0 en producción
error_reporting(E_ALL);

// ---------- Parámetros de seguridad del login ----------
define('LOGIN_MAX_INTENTOS', 5);         // intentos antes de bloquear
define('LOGIN_BLOQUEO_MINUTOS', 15);     // duración del bloqueo
define('LOGIN_VENTANA_MINUTOS', 15);     // ventana de tiempo para contar intentos
?>