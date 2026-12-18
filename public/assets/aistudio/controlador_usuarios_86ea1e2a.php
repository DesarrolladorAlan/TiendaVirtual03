<?php
// Controlador para gestión de usuarios
error_reporting(E_ALL);
ini_set('display_errors', 0); // No mostrar errores en pantalla para no romper JSON
ini_set('log_errors', 1);

require_once __DIR__ . '/../ado/clsCompartido.php';
require_once __DIR__ . '/../ado/clsUsuario.php';

// Verificar sesión y permisos (sin redirección, solo devolver error JSON)
session_start();
if (!isset($_SESSION['usuario_id']) || $_SESSION['rol'] !== 'admin') {
    echo json_encode(['error' => 'Acceso denegado']);
    exit;
}

$accion = $_POST['accion'] ?? '';
$usuarioObj = new clsUsuario();
$db = $usuarioObj->getConexion();

header('Content-Type: application/json');

try {
    switch ($accion) {
        case 'LISTAR_USUARIOS':
            $sql = "SELECT u.id, u.username, u.nombre, u.email, u.rol, u.estado, u.created_at, u.local_id, l.nombre AS local_nombre
                    FROM usuarios u
                    LEFT JOIN locales l ON l.id = u.local_id
                    ORDER BY u.id";
            $stmt = $db->prepare($sql);
            $stmt->execute();
            $usuarios = $stmt->fetchAll(PDO::FETCH_ASSOC);
            echo json_encode(['data' => $usuarios]);
            break;

        case 'OBTENER_USUARIO':
            $id = $_POST['id'] ?? 0;
            $sql = "SELECT id, username, nombre, email, rol, estado, local_id FROM usuarios WHERE id = ?";
            $stmt = $db->prepare($sql);
            $stmt->execute([$id]);
            $usuario = $stmt->fetch(PDO::FETCH_ASSOC);
            echo json_encode($usuario);
            break;

        case 'ACTUALIZAR_USUARIO':
            $id = $_POST['id'];
            $nombre = $_POST['nombre'];
            $email = $_POST['email'];
            $rol = $_POST['rol'];
            $estado = $_POST['estado'];

            // Verificar que email no exista en otro usuario
            $sql = "SELECT id FROM usuarios WHERE email = ? AND id != ?";
            $stmt = $db->prepare($sql);
            $stmt->execute([$email, $id]);
            if ($stmt->fetch()) {
                echo json_encode(['error' => 'El correo electrónico ya está en uso por otro usuario.']);
                break;
            }

            // El local es opcional en la petición (para no romper formularios que aún no lo envían)
            if (array_key_exists('local_id', $_POST)) {
                $localId = (int)$_POST['local_id'];
                $stmt = $db->prepare("SELECT COUNT(*) FROM locales WHERE id = ?");
                $stmt->execute([$localId]);
                if ($localId <= 0 || (int)$stmt->fetchColumn() === 0) {
                    echo json_encode(['error' => 'Seleccione un local válido para el usuario.']);
                    break;
                }
                $sql = "UPDATE usuarios SET nombre = ?, email = ?, rol = ?, estado = ?, local_id = ? WHERE id = ?";
                $params = [$nombre, $email, $rol, $estado, $localId, $id];
            } else {
                $sql = "UPDATE usuarios SET nombre = ?, email = ?, rol = ?, estado = ? WHERE id = ?";
                $params = [$nombre, $email, $rol, $estado, $id];
            }
            $stmt = $db->prepare($sql);
            if ($stmt->execute($params)) {
                echo json_encode(['success' => true]);
            } else {
                echo json_encode(['error' => 'Error al actualizar.']);
            }
            break;

        case 'CAMBIAR_CLAVE':
            $id = $_POST['id'];
            $nuevaClave = $_POST['password'];
            $hash = password_hash($nuevaClave, PASSWORD_DEFAULT);
            $sql = "UPDATE usuarios SET password_hash = ? WHERE id = ?";
            $stmt = $db->prepare($sql);
            if ($stmt->execute([$hash, $id])) {
                echo json_encode(['success' => true]);
            } else {
                echo json_encode(['error' => 'Error al cambiar la contraseña.']);
            }
            break;

        default:
            echo json_encode(['error' => 'Acción no válida']);
    }
} catch (Exception $e) {
    echo json_encode(['error' => 'Error interno: ' . $e->getMessage()]);
}