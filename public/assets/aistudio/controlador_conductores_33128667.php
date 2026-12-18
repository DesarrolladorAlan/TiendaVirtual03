<?php
// 1. Limpiar cualquier salida previa (espacios, warnings, etc.)
ob_start();

// 2. Configurar errores para que NO se impriman en pantalla (rompen el JSON)
error_reporting(E_ALL);
ini_set('display_errors', 0);
ini_set('log_errors', 1);
ini_set('error_log', __DIR__ . '/debug_conductor.log'); // Log separado

// 3. Cabeceras obligatorias
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-cache, must-revalidate');

// 4. Conexión
require_once __DIR__ . '/../ado/conexion.php';

try {
    $accion = $_POST['accion'] ?? $_GET['accion'] ?? '';
    $db = Conexion::getConnection();

    if ($accion === 'LISTAR_CONDUCTORES') {
        $filtro = $_POST['filtro'] ?? '';
        
        $sql = "SELECT id, tipo_doc, nro_doc, nombre, licencia FROM conductores WHERE 1=1";
        if (!empty($filtro)) {
            // 🔥 CORRECCIÓN: Usar :filtro1 y :filtro2 para evitar el error HY093
            $sql .= " AND (nombre LIKE :filtro1 OR nro_doc LIKE :filtro2)";
        }
        $sql .= " ORDER BY nombre ASC LIMIT 50";
        
        $stmt = $db->prepare($sql);
        if (!empty($filtro)) {
            $like = "%$filtro%";
            // 🔥 Asignar el mismo valor a ambos marcadores
            $stmt->bindValue(':filtro1', $like, PDO::PARAM_STR);
            $stmt->bindValue(':filtro2', $like, PDO::PARAM_STR);
        }
        $stmt->execute();
        $conductores = $stmt->fetchAll(PDO::FETCH_ASSOC);
        
        $items = [];
        foreach ($conductores as $c) {
            $items[] = [
                'id' => (string)$c['id'], // Select2 requiere que el id sea string
                'text' => $c['nombre'] . ' (' . $c['nro_doc'] . ')',
                'tipo_doc' => $c['tipo_doc'],
                'nro_doc' => $c['nro_doc'],
                'nombre' => $c['nombre'],
                'licencia' => $c['licencia']
            ];
        }
        
        // 5. Limpiar buffer y enviar JSON puro
        ob_clean();
        echo json_encode(['items' => $items]);
        exit;
    }

    if ($accion === 'GUARDAR_CONDUCTOR') {
        $tipo_doc = $_POST['tipo_doc'] ?? '';
        $nro_doc = $_POST['nro_doc'] ?? '';
        $nombre = $_POST['nombre'] ?? '';
        $licencia = $_POST['licencia'] ?? '';

        if (empty($nro_doc) || empty($nombre)) {
            ob_clean();
            echo json_encode(['success' => false, 'error' => 'Faltan datos obligatorios.']);
            exit;
        }

        $stmtCheck = $db->prepare("SELECT id FROM conductores WHERE nro_doc = ?");
        $stmtCheck->execute([$nro_doc]);
        if ($stmtCheck->fetch()) {
            ob_clean();
            echo json_encode(['success' => false, 'error' => 'El conductor ya existe.']);
            exit;
        }

        $stmt = $db->prepare("INSERT INTO conductores (tipo_doc, nro_doc, nombre, licencia) VALUES (?, ?, ?, ?)");
        $stmt->execute([$tipo_doc, $nro_doc, $nombre, $licencia]);
        
        ob_clean();
        echo json_encode(['success' => true, 'id' => $db->lastInsertId()]);
        exit;
    }

    ob_clean();
    echo json_encode(['error' => 'Acción no válida']);

} catch (Exception $e) {
    // 6. Si algo falla, enviamos JSON de error en lugar de un HTML roto
    ob_clean();
    echo json_encode(['error' => 'Error en el servidor: ' . $e->getMessage()]);
}