<?php
error_reporting(E_ALL);
ini_set('display_errors', 1);

require_once '../ApiFacturacion/session_helper.php';
verificarAcceso('admin');

require_once '../ApiFacturacion/ado/clsUsuario.php';
require_once __DIR__ . '/../ApiFacturacion/ado/clsLocal.php';

// Locales activos para asignar al usuario
$locales = (new clsLocal())->listar(true);

$mensaje = '';
$error = '';
$username = '';
$nombre = '';
$email = '';
$rol = 'vendedor';
$local_id = 0;
$esAjax = false;

// Detectar si es petición AJAX por campo oculto
if (isset($_POST['ajax']) && $_POST['ajax'] == 1) {
    $esAjax = true;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $username = trim($_POST['username'] ?? '');
    $nombre = trim($_POST['nombre'] ?? '');
    $email = trim($_POST['email'] ?? '');
    $rol = $_POST['rol'] ?? 'vendedor';
    $password = $_POST['password'] ?? '';
    $local_id = (int)($_POST['local_id'] ?? 0);

    if (empty($username) || empty($nombre) || empty($email) || empty($password)) {
        $error = 'Todos los campos son obligatorios.';
    } elseif ($local_id <= 0 || !in_array($local_id, array_map('intval', array_column($locales, 'id')), true)) {
        $error = 'Seleccione el local al que pertenece el usuario.';
    } else {
        try {
            $usuarioObj = new clsUsuario();
            if ($usuarioObj->existeUsuario($username, $email)) {
                $error = 'El nombre de usuario o correo ya existe.';
            } else {
                if ($usuarioObj->insertarUsuario($username, $password, $nombre, $email, $rol)) {
                    // Asociar el usuario a su local
                    $stmtLocal = $usuarioObj->getConexion()->prepare('UPDATE usuarios SET local_id = ? WHERE username = ?');
                    $stmtLocal->execute([$local_id, $username]);
                    $mensaje = 'Usuario creado exitosamente.';
                    // Limpiar variables para formulario vacío
                    $username = $nombre = $email = '';
                    $rol = 'vendedor';
                    $local_id = 0;
                } else {
                    $error = 'Error al insertar el usuario.';
                }
            }
        } catch (Exception $e) {
            $error = 'Error: ' . $e->getMessage();
        }
    }
}

// Opciones del selector de local (se reutiliza en ambos formularios)
$opcionesLocales = '';
foreach ($locales as $l) {
    $opcionesLocales .= '<option value="' . (int)$l['id'] . '"' . ($local_id === (int)$l['id'] ? ' selected' : '') . '>'
        . htmlspecialchars($l['nombre']) . '</option>';
}

// Si es AJAX, devolver solo el HTML del formulario (incluyendo mensajes)
if ($esAjax) {
    ?>
    <div id="formulario-ajax">
        <style>
            /* Estilos básicos para que se vea bien dentro del contenedor */
            .form-group { margin-bottom: 1rem; }
            .form-control { display: block; width: 100%; padding: 0.375rem 0.75rem; font-size: 1rem; line-height: 1.5; color: #495057; background-color: #fff; border: 1px solid #ced4da; border-radius: 0.25rem; }
            .btn { display: inline-block; font-weight: 400; text-align: center; white-space: nowrap; vertical-align: middle; padding: 0.375rem 0.75rem; font-size: 1rem; line-height: 1.5; border-radius: 0.25rem; cursor: pointer; }
            .btn-primary { color: #fff; background-color: #007bff; border-color: #007bff; }
            .btn-secondary { color: #fff; background-color: #6c757d; border-color: #6c757d; }
            .alert { padding: 0.75rem 1.25rem; margin-bottom: 1rem; border-radius: 0.25rem; }
            .alert-success { color: #155724; background-color: #d4edda; border-color: #c3e6cb; }
            .alert-danger { color: #721c24; background-color: #f8d7da; border-color: #f5c6cb; }
        </style>
        <?php if ($mensaje): ?>
            <div class="alert alert-success"><?= htmlspecialchars($mensaje) ?></div>
            <script>
                // Después del éxito, limpiar el formulario (recargar esta misma página sin recarga completa)
                setTimeout(function() {
                    $.ajax({
                        url: '/allmex/formularios/registro_usuario.php',
                        type: 'GET',
                        success: function(resp) {
                            $('#formulario-container').html(resp);
                        }
                    });
                }, 2000);
            </script>
        <?php endif; ?>
        <?php if ($error): ?>
            <div class="alert alert-danger"><?= htmlspecialchars($error) ?></div>
        <?php endif; ?>
        <form id="formRegistroUsuario" action="/allmex/formularios/registro_usuario.php" method="post">
            <input type="hidden" name="ajax" value="1">
            <div class="row">
                <div class="col-md-6">
                    <div class="form-group">
                        <label>Usuario (username)</label>
                        <input type="text" name="username" class="form-control" value="<?= htmlspecialchars($username) ?>" required>
                    </div>
                </div>
                <div class="col-md-6">
                    <div class="form-group">
                        <label>Nombre completo</label>
                        <input type="text" name="nombre" class="form-control" value="<?= htmlspecialchars($nombre) ?>" required>
                    </div>
                </div>
            </div>
            <div class="row">
                <div class="col-md-6">
                    <div class="form-group">
                        <label>Email</label>
                        <input type="email" name="email" class="form-control" value="<?= htmlspecialchars($email) ?>" required>
                    </div>
                </div>
                <div class="col-md-6">
                    <div class="form-group">
                        <label>Rol</label>
                        <select name="rol" class="form-control">
                            <option value="vendedor" <?= $rol == 'vendedor' ? 'selected' : '' ?>>Vendedor</option>
                            <option value="admin" <?= $rol == 'admin' ? 'selected' : '' ?>>Administrador</option>
                        </select>
                    </div>
                </div>
            </div>
            <div class="row">
                <div class="col-md-6">
                    <div class="form-group">
                        <label>Contraseña</label>
                        <input type="password" name="password" class="form-control" required>
                    </div>
                </div>
                <div class="col-md-6">
                    <div class="form-group">
                        <label>Local *</label>
                        <select name="local_id" class="form-control" required>
                            <option value="">Seleccione...</option>
                            <?= $opcionesLocales ?>
                        </select>
                    </div>
                </div>
            </div>
            <button type="submit" class="btn btn-primary">Registrar</button>
            <a href="../index.php" class="btn btn-secondary">Volver</a>
        </form>
    </div>
    <script>
        $(document).ready(function() {
            $('#formRegistroUsuario').off('submit').on('submit', function(e) {
                e.preventDefault();
                var formData = $(this).serialize();
                $.ajax({
                    url: '/allmex/formularios/registro_usuario.php',
                    type: 'POST',
                    data: formData,
                    dataType: 'html',
                    success: function(response) {
                        $('#formulario-container').html(response);
                    },
                    error: function() {
                        alert('Error de conexión');
                    }
                });
            });
        });
    </script>
    <?php
    exit;
}
?>
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="utf-8">
    <title>Registrar Usuario</title>
    <link rel="stylesheet" href="https://stackpath.bootstrapcdn.com/bootstrap/4.5.0/css/bootstrap.min.css">
    <script src="https://code.jquery.com/jquery-3.6.0.min.js"></script>
    <script src="https://stackpath.bootstrapcdn.com/bootstrap/4.5.0/js/bootstrap.min.js"></script>
</head>
<body class="bg-light">
    <div class="container mt-4">
        <div class="card">
            <div class="card-header">
                <h5>Nuevo Usuario</h5>
            </div>
            <div class="card-body" id="formulario-container">
                <?php if ($mensaje): ?>
                    <div class="alert alert-success"><?= htmlspecialchars($mensaje) ?></div>
                <?php endif; ?>
                <?php if ($error): ?>
                    <div class="alert alert-danger"><?= htmlspecialchars($error) ?></div>
                <?php endif; ?>
                <form id="formRegistroUsuario" action="/allmex/formularios/registro_usuario.php" method="post">
                    <input type="hidden" name="ajax" value="1">
                    <div class="row">
                        <div class="col-md-6">
                            <div class="form-group">
                                <label>Usuario (username)</label>
                                <input type="text" name="username" class="form-control" value="<?= htmlspecialchars($username) ?>" required>
                            </div>
                        </div>
                        <div class="col-md-6">
                            <div class="form-group">
                                <label>Nombre completo</label>
                                <input type="text" name="nombre" class="form-control" value="<?= htmlspecialchars($nombre) ?>" required>
                            </div>
                        </div>
                    </div>
                    <div class="row">
                        <div class="col-md-6">
                            <div class="form-group">
                                <label>Email</label>
                                <input type="email" name="email" class="form-control" value="<?= htmlspecialchars($email) ?>" required>
                            </div>
                        </div>
                        <div class="col-md-6">
                            <div class="form-group">
                                <label>Rol</label>
                                <select name="rol" class="form-control">
                                    <option value="vendedor" <?= $rol == 'vendedor' ? 'selected' : '' ?>>Vendedor</option>
                                    <option value="admin" <?= $rol == 'admin' ? 'selected' : '' ?>>Administrador</option>
                                </select>
                            </div>
                        </div>
                    </div>
                    <div class="row">
                        <div class="col-md-6">
                            <div class="form-group">
                                <label>Contraseña</label>
                                <input type="password" name="password" class="form-control" required>
                            </div>
                        </div>
                <div class="col-md-6">
                    <div class="form-group">
                        <label>Local *</label>
                        <select name="local_id" class="form-control" required>
                            <option value="">Seleccione...</option>
                            <?= $opcionesLocales ?>
                        </select>
                    </div>
                </div>
                    </div>
                    <button type="submit" class="btn btn-primary">Registrar</button>
                    <a href="../index.php" class="btn btn-secondary">Volver</a>
                </form>
            </div>
        </div>
    </div>
    <script>
        $(document).ready(function() {
            $('#formRegistroUsuario').on('submit', function(e) {
                e.preventDefault();
                var formData = $(this).serialize();
                $.ajax({
                    url: '/allmex/formularios/registro_usuario.php',
                    type: 'POST',
                    data: formData,
                    dataType: 'html',
                    success: function(response) {
                        $('#formulario-container').html(response);
                    },
                    error: function() {
                        alert('Error al enviar');
                    }
                });
            });
        });
    </script>
</body>
</html>