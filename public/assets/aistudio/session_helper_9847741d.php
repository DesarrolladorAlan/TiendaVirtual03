<?php
/**
 * session_helper.php — Verificación de acceso y helpers de sesión
 * Requiere que config.php ya haya arrancado la sesión de forma segura.
 */
require_once __DIR__ . '/config.php';

/**
 * Devuelve true si hay un usuario autenticado.
 */
function estaAutenticado() {
    return isset($_SESSION['usuario_id']) && (int)$_SESSION['usuario_id'] > 0;
}

/**
 * Devuelve true si el usuario actual es admin.
 */
function esAdmin() {
    return isset($_SESSION['rol']) && $_SESSION['rol'] === 'admin';
}

/**
 * Devuelve true si el usuario actual es vendedor.
 */
function esVendedor() {
    return isset($_SESSION['rol']) && $_SESSION['rol'] === 'vendedor';
}

/**
 * Verifica el acceso. Si no hay sesión → redirige al login.
 * Si se requiere rol 'admin' y no lo es → deniega.
 * Evita bucles infinitos comprobando que no estamos ya en login.php.
 */
function verificarAcceso($rolRequerido = null) {
    // Si no hay sesión → al login
    if (!estaAutenticado()) {
        // Limpiar cookie huérfana para evitar bucles
        if (isset($_COOKIE[session_name()])) {
            setcookie(session_name(), '', time() - 3600, '/');
        }
        // No redirigir si ya estamos en login.php
        $actual = basename($_SERVER['PHP_SELF'] ?? '');
        if ($actual !== 'login.php') {
            header('Location: /allmex/login.php');
            exit;
        }
        return;
    }

    // Si se requiere admin y no lo es
    if ($rolRequerido === 'admin' && !esAdmin()) {
        die('Acceso denegado: se requieren privilegios de administrador.');
    }
}

/**
 * Devuelve el nombre del usuario actual.
 */
function obtenerUsuarioActual() {
    return $_SESSION['usuario_nombre'] ?? '';
}

/**
 * Devuelve el ID del usuario actual (0 si no hay).
 */
function usuarioActualId() {
    return (int)($_SESSION['usuario_id'] ?? 0);
}
?>