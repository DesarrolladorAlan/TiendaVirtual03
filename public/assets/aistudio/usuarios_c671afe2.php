<?php
// formularios/usuarios.php
// Solo accesible para administradores (ya se verifica en controlador)
require_once __DIR__ . '/../ApiFacturacion/ado/clsLocal.php';
$locales = (new clsLocal())->listar(true);
?>
<section class="content">
    <div class="card">
        <div class="card-header">
            <h3 class="card-title"><i class="fas fa-users"></i> Gestión de Usuarios</h3>
        </div>
        <div class="card-body">
            <table id="tablaUsuarios" class="table table-bordered table-striped">
                <thead>
                    <tr>
                        <th>ID</th>
                        <th>Usuario</th>
                        <th>Nombre</th>
                        <th>Email</th>
                        <th>Rol</th>
                        <th>Local</th>
                        <th>Estado</th>
                        <th>Fecha Creación</th>
                        <th>Acciones</th>
                    </tr>
                </thead>
                <tbody></tbody>
            </table>
        </div>
    </div>
</section>

<!-- Modal Editar Usuario -->
<div class="modal fade" id="modalEditarUsuario" tabindex="-1" role="dialog">
    <div class="modal-dialog" role="document">
        <div class="modal-content">
            <div class="modal-header">
                <h5 class="modal-title">Editar Usuario</h5>
                <button type="button" class="close" data-dismiss="modal">&times;</button>
            </div>
            <div class="modal-body">
                <form id="formEditarUsuario">
                    <input type="hidden" name="id" id="edit_id">
                    <div class="form-group">
                        <label>Nombre completo</label>
                        <input type="text" name="nombre" id="edit_nombre" class="form-control" required>
                    </div>
                    <div class="form-group">
                        <label>Email</label>
                        <input type="email" name="email" id="edit_email" class="form-control" required>
                    </div>
                    <div class="form-group">
                        <label>Rol</label>
                        <select name="rol" id="edit_rol" class="form-control">
                            <option value="vendedor">Vendedor</option>
                            <option value="admin">Administrador</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Local</label>
                        <select name="local_id" id="edit_local" class="form-control" required>
                            <option value="">Seleccione...</option>
                            <?php foreach ($locales as $l): ?>
                                <option value="<?= (int)$l['id'] ?>"><?= htmlspecialchars($l['nombre']) ?></option>
                            <?php endforeach; ?>
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Estado</label>
                        <select name="estado" id="edit_estado" class="form-control">
                            <option value="1">Activo</option>
                            <option value="0">Inactivo</option>
                        </select>
                    </div>
                </form>
            </div>
            <div class="modal-footer">
                <button type="button" class="btn btn-secondary" data-dismiss="modal">Cancelar</button>
                <button type="button" class="btn btn-primary" id="btnGuardarEdicion">Guardar cambios</button>
            </div>
        </div>
    </div>
</div>

<!-- Modal Cambiar Contraseña -->
<div class="modal fade" id="modalCambiarClave" tabindex="-1" role="dialog">
    <div class="modal-dialog" role="document">
        <div class="modal-content">
            <div class="modal-header">
                <h5 class="modal-title">Cambiar Contraseña</h5>
                <button type="button" class="close" data-dismiss="modal">&times;</button>
            </div>
            <div class="modal-body">
                <form id="formCambiarClave">
                    <input type="hidden" name="id" id="clave_id">
                    <div class="form-group">
                        <label>Nueva contraseña</label>
                        <input type="password" name="password" id="nueva_clave" class="form-control" required>
                    </div>
                    <div class="form-group">
                        <label>Confirmar contraseña</label>
                        <input type="password" id="confirmar_clave" class="form-control" required>
                    </div>
                </form>
            </div>
            <div class="modal-footer">
                <button type="button" class="btn btn-secondary" data-dismiss="modal">Cancelar</button>
                <button type="button" class="btn btn-primary" id="btnGuardarClave">Cambiar contraseña</button>
            </div>
        </div>
    </div>
</div>

<script>
$(document).ready(function() {
    // Inicializar DataTable
    var tabla = $('#tablaUsuarios').DataTable({
        processing: true,
        serverSide: false,
        ajax: {
            url: '/allmex/ApiFacturacion/controlador/controlador.php',
            type: 'POST',
            data: { accion: 'LISTAR_USUARIOS' }
        },
        columns: [
            { data: 'id' },
            { data: 'username' },
            { data: 'nombre' },
            { data: 'email' },
            { data: 'rol' },
            { data: 'local_nombre', defaultContent: '—' },
            { data: 'estado', render: function(data) { return data == 1 ? 'Activo' : 'Inactivo'; } },
            { data: 'created_at' },
            { data: null, render: function(data) {
                return `<button class="btn btn-sm btn-info btn-editar" data-id="${data.id}">Editar</button>
                        <button class="btn btn-sm btn-warning btn-clave" data-id="${data.id}">Cambiar clave</button>`;
            } }
        ],
        language: { url: '//cdn.datatables.net/plug-ins/1.13.4/i18n/es-ES.json' }
    });

    // Editar usuario
    $('#tablaUsuarios').on('click', '.btn-editar', function() {
        var id = $(this).data('id');
        $.ajax({
            url: '/allmex/ApiFacturacion/controlador/controlador.php',
            type: 'POST',
            data: { accion: 'OBTENER_USUARIO', id: id },
            dataType: 'json',
            success: function(data) {
                $('#edit_id').val(data.id);
                $('#edit_nombre').val(data.nombre);
                $('#edit_email').val(data.email);
                $('#edit_rol').val(data.rol);
                $('#edit_local').val(data.local_id);
                $('#edit_estado').val(data.estado);
                $('#modalEditarUsuario').modal('show');
            }
        });
    });

    $('#btnGuardarEdicion').click(function() {
        var formData = $('#formEditarUsuario').serialize();
        formData += '&accion=ACTUALIZAR_USUARIO';
        $.ajax({
            url: '/allmex/ApiFacturacion/controlador/controlador.php',
            type: 'POST',
            data: formData,
            dataType: 'json',
            success: function(resp) {
                if (resp.success) {
                    alert('Usuario actualizado correctamente');
                    $('#modalEditarUsuario').modal('hide');
                    tabla.ajax.reload();
                } else {
                    alert('Error: ' + resp.error);
                }
            }
        });
    });

    // Cambiar contraseña
    $('#tablaUsuarios').on('click', '.btn-clave', function() {
        var id = $(this).data('id');
        $('#clave_id').val(id);
        $('#nueva_clave').val('');
        $('#confirmar_clave').val('');
        $('#modalCambiarClave').modal('show');
    });

    $('#btnGuardarClave').click(function() {
        var nueva = $('#nueva_clave').val();
        var confirmar = $('#confirmar_clave').val();
        if (nueva !== confirmar) {
            alert('Las contraseñas no coinciden');
            return;
        }
        if (nueva.length < 4) {
            alert('La contraseña debe tener al menos 4 caracteres');
            return;
        }
        var id = $('#clave_id').val();
        $.ajax({
            url: '/allmex/ApiFacturacion/controlador/controlador.php',
            type: 'POST',
            data: {
                accion: 'CAMBIAR_CLAVE',
                id: id,
                password: nueva
            },
            dataType: 'json',
            success: function(resp) {
                if (resp.success) {
                    alert('Contraseña cambiada exitosamente');
                    $('#modalCambiarClave').modal('hide');
                } else {
                    alert('Error: ' + resp.error);
                }
            }
        });
    });
});
</script>