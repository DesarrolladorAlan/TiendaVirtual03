<?php
/**
 * Conector API PHP 8+ (PDO MySQL) para integrar la Tienda Virtual
 * directamente con tu base de datos SUNAT `u619026678_db_k7m2x9`.
 *
 * Lee y escribe directamente en:
 *  - producto / stock_local / locales
 *  - cliente (tipodoc, nrodoc, razon_social)
 *  - venta (es_proforma=1, tipo_destino='01'|'03', monto_pendiente, entrega_tipo, entrega_local_id)
 *  - detalle (valor_unitario, precio_unitario, igv 18%, importe_total)
 *  - venta_formas_pago (adelanto o pago completo)
 *  - tienda_tracking / tienda_tracking_eventos (seguimiento en vivo)
 */

declare(strict_types=1);

require_once __DIR__ . '/config_tienda.php';

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$uriPath = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';

// Extrae la ruta relativa después de /api
$route = $uriPath;
$apiPos = strpos($uriPath, '/api');
if ($apiPos !== false) {
    $route = substr($uriPath, $apiPos + 4);
}
$route = '/' . trim($route, '/');

function jsonResponse(mixed $data, int $status = 200): never
{
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function readJsonBody(): array
{
    $raw = file_get_contents('php://input');
    if (!$raw) {
        return [];
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function isSafeImageUrl(string $url): bool
{
    $trimmed = trim($url);
    if ($trimmed === '' || str_contains($trimmed, '..')) {
        return false;
    }
    if (str_starts_with($trimmed, '/src/assets/') || str_starts_with($trimmed, '/uploads/')) {
        return true;
    }
    $parts = parse_url($trimmed);
    return is_array($parts) && in_array($parts['scheme'] ?? '', ['http', 'https'], true);
}

function normalizeImageUrl(?string $imagen): string
{
    $img = trim((string) $imagen);
    if ($img === '') {
        return '/src/assets/images/hero_modern_commerce_1797557708516.jpg';
    }
    if (
        str_starts_with($img, 'http://') ||
        str_starts_with($img, 'https://') ||
        str_starts_with($img, '/')
    ) {
        return $img;
    }
    return rtrim(TIENDA_ERP_IMAGE_PREFIX, '/') . '/' . ltrim($img, '/');
}

function getBearerToken(): ?string
{
    $header = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if (!str_starts_with($header, 'Bearer ')) {
        return null;
    }
    $token = trim(substr($header, 7));
    return $token !== '' ? $token : null;
}

function issueSessionToken(PDO $pdo): string
{
    $token = bin2hex(random_bytes(32));
    $hash = hash('sha256', $token);
    $pdo->prepare('DELETE FROM tienda_sessions WHERE expires_at < NOW()')->execute();
    $pdo->prepare('INSERT INTO tienda_sessions (token_hash, expires_at) VALUES (?, DATE_ADD(NOW(), INTERVAL 12 HOUR))')
        ->execute([$hash]);
    return $token;
}

function requireAdmin(PDO $pdo): void
{
    $token = getBearerToken();
    if (!$token) {
        jsonResponse(['error' => 'Acceso restringido. Inicia sesión como administrador.'], 401);
    }
    $hash = hash('sha256', $token);
    $stmt = $pdo->prepare('SELECT token_hash FROM tienda_sessions WHERE token_hash = ? AND expires_at > NOW()');
    $stmt->execute([$hash]);
    if (!$stmt->fetch()) {
        jsonResponse(['error' => 'Tu sesión expiró. Vuelve a iniciar sesión.'], 401);
    }
}

function statusMeta(string $status): array
{
    return match ($status) {
        'confirmado' => ['label' => 'Pedido confirmado', 'progress' => 15, 'title' => 'Pago verificado y pedido registrado', 'loc' => 'Centro de Pedidos'],
        'preparando' => ['label' => 'Preparando paquete', 'progress' => 38, 'title' => 'Control de calidad y embalaje sellado', 'loc' => 'Almacén Central'],
        'en_transito' => ['label' => 'En tránsito', 'progress' => 65, 'title' => 'Despachado hacia estación de distribución', 'loc' => 'Hub Logístico Express'],
        'en_reparto' => ['label' => 'En reparto local', 'progress' => 88, 'title' => 'El repartidor está en camino a tu dirección', 'loc' => 'Unidad en ruta'],
        'entregado' => ['label' => 'Entregado', 'progress' => 100, 'title' => 'Pedido entregado con conformidad digital', 'loc' => 'Dirección de destino'],
        default => ['label' => 'Pedido confirmado', 'progress' => 15, 'title' => 'Pedido registrado', 'loc' => 'Almacén Central'],
    };
}

function mapProduct(array $row): array
{
    $specs = json_decode((string) ($row['specs_json'] ?? '[]'), true);
    $variants = json_decode((string) ($row['variants_json'] ?? '[]'), true);

    return [
        'id' => (int) $row['codigo'],
        'sku' => (string) ($row['codigointerno'] ?: ('COD-' . $row['codigo'])),
        'name' => (string) $row['nombre'],
        'brand' => (string) ($row['brand'] ?? 'Mercova'),
        'category' => (string) ($row['categoria'] ?: 'Accesorios'),
        'description' => (string) ($row['descripcion'] ?: 'Producto disponible en catálogo con garantía oficial y comprobante SUNAT.'),
        'price' => (float) $row['precio'],
        'compareAtPrice' => isset($row['compare_at_price']) && $row['compare_at_price'] !== null ? (float) $row['compare_at_price'] : null,
        'stock' => max(0, (int) floor((float) $row['stock_actual'])),
        'imageUrl' => normalizeImageUrl($row['imagen'] ?? ''),
        'imagePosition' => 'center',
        'rating' => 4.9,
        'reviewCount' => 24,
        'shippingLabel' => (string) ($row['shipping_label'] ?? 'Envío gratis 24h'),
        'specs' => is_array($specs) && count($specs) > 0 ? $specs : ['Comprobante electrónico SUNAT incluido', 'Stock sincronizado en tiempo real'],
        'variants' => is_array($variants) && count($variants) > 0 ? $variants : ['Estándar'],
        'featured' => (bool) ($row['featured'] ?? 0),
        'createdAt' => (string) ($row['created_at'] ?? date('Y-m-d H:i:s')),
    ];
}

function hydrateOrder(PDO $pdo, array $row): array
{
    $ventaId = (int) $row['id'];

    $stmtItems = $pdo->prepare(
        'SELECT d.id, d.idproducto, d.cantidad, d.precio_unitario, p.nombre, p.imagen
         FROM detalle d
         LEFT JOIN producto p ON p.codigo = d.idproducto
         WHERE d.idventa = ?
         ORDER BY d.item ASC'
    );
    $stmtItems->execute([$ventaId]);
    $items = [];
    foreach ($stmtItems->fetchAll() as $ir) {
        $items[] = [
            'id' => (int) $ir['id'],
            'productId' => (int) $ir['idproducto'],
            'name' => (string) ($ir['nombre'] ?: 'Producto #' . $ir['idproducto']),
            'imageUrl' => normalizeImageUrl($ir['imagen'] ?? ''),
            'variant' => 'Estándar',
            'unitPrice' => (float) $ir['precio_unitario'],
            'quantity' => (int) $ir['cantidad'],
        ];
    }

    $stmtEv = $pdo->prepare(
        'SELECT id, venta_id, status, title, location, description, courier, progress_percent, timestamp
         FROM tienda_tracking_eventos
         WHERE venta_id = ?
         ORDER BY id ASC'
    );
    $stmtEv->execute([$ventaId]);
    $events = [];
    foreach ($stmtEv->fetchAll() as $ev) {
        $events[] = [
            'id' => (int) $ev['id'],
            'orderId' => (int) $ev['venta_id'],
            'status' => (string) $ev['status'],
            'title' => (string) $ev['title'],
            'location' => (string) $ev['location'],
            'description' => (string) $ev['description'],
            'courier' => (string) $ev['courier'],
            'progressPercent' => (int) $ev['progress_percent'],
            'timestamp' => (string) $ev['timestamp'],
        ];
    }

    $total = (float) $row['total'];
    $opGrav = (float) ($row['op_gravadas'] ?? round($total / 1.18, 2));
    $igv = (float) ($row['igv'] ?? round($total - $opGrav, 2));
    $shippingCost = (float) ($row['shipping_cost'] ?? 0);

    return [
        'id' => $ventaId,
        'trackingCode' => (string) $row['tracking_code'],
        'customerName' => (string) ($row['razon_social'] ?? 'Cliente Web'),
        'customerEmail' => (string) ($row['email'] ?? ''),
        'customerPhone' => (string) ($row['telefono'] ?? ''),
        'receiptType' => (string) ($row['tipo_destino'] ?: '03'),
        'docType' => (string) ($row['tipodoc'] ?: '1'),
        'docNumber' => (string) ($row['nrodoc'] ?? ''),
        'businessName' => (string) ($row['razon_social'] ?? ''),
        'deliveryType' => (string) ($row['entrega_tipo'] ?: 'DELIVERY'),
        'pickupLocalId' => $row['entrega_local_id'] !== null ? (int) $row['entrega_local_id'] : null,
        'pickupLocalName' => (string) ($row['local_nombre'] ?? ''),
        'shippingAddress' => (string) ($row['entrega_detalle'] ?: $row['direccion'] ?? ''),
        'shippingDistrict' => (string) ($row['shipping_district'] ?? ''),
        'shippingReference' => (string) ($row['shipping_reference'] ?? ''),
        'paymentMethod' => (string) ($row['payment_method'] ?: 'visa'),
        'paymentDetails' => (string) ($row['payment_details'] ?: $row['forma_pago'] ?? ''),
        'subtotal' => round($total - $shippingCost, 2),
        'opGravadas' => $opGrav,
        'igvAmount' => $igv,
        'shippingCost' => $shippingCost,
        'total' => $total,
        'paidUpfront' => (float) ($row['paid_upfront'] ?? ($total - (float) $row['monto_pendiente'])),
        'balanceDueOnDelivery' => (float) ($row['monto_pendiente'] ?? 0),
        'status' => (string) ($row['status'] ?: 'confirmado'),
        'courier' => (string) ($row['courier'] ?: 'Mercova Express GPS'),
        'estimatedDelivery' => (string) ($row['estimated_delivery'] ?: 'Mañana entre 10:00 y 18:00'),
        'tipocomp' => in_array((string) ($row['tipocomp'] ?? '10'), ['10', '01', '03'], true) ? (string) $row['tipocomp'] : '10',
        'serie' => (string) ($row['serie'] ?: 'P001'),
        'correlativo' => (int) ($row['correlativo'] ?: $ventaId),
        'estadoSunat' => (string) ($row['estado_sunat'] ?: 'pendiente'),
        'pagoVerificado' => (bool) ($row['pago_verificado'] ?? 0),
        'proformaOrigenId' => null,
        'ventaConvertidaId' => null,
        'xmlFilename' => (string) ($row['nombrexml'] ?? ''),
        'hasXml' => !empty($row['nombrexml']),
        'items' => $items,
        'trackingEvents' => $events,
        'createdAt' => (string) ($row['created_at'] ?? $row['fecha_emision']),
        'updatedAt' => (string) ($row['updated_at'] ?? $row['fecha_emision']),
    ];
}

try {
    $pdo = getTiendaPdo();
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: strict-origin-when-cross-origin');

    if ($method === 'GET' && $route === '/health') {
        jsonResponse(['ok' => true, 'realtimeWs' => false]);
    }

    // -------------------------------------------------------------------------
    // Admin Auth (with Brute-Force Lockout persisted in tienda_config)
    // -------------------------------------------------------------------------
    $getClientIpKey = static function (): string {
        $ip = trim((string) ($_SERVER['REMOTE_ADDR'] ?? 'unknown'));
        return 'login_rl_' . hash('sha256', $ip);
    };

    $readRateState = static function (PDO $pdo, string $key): array {
        $stmt = $pdo->prepare('SELECT setting_value FROM tienda_config WHERE setting_key = ? LIMIT 1');
        $stmt->execute([$key]);
        $row = $stmt->fetch();
        if (!$row) {
            return ['count' => 0, 'first' => 0, 'locked_until' => 0, 'level' => 0];
        }
        $decoded = json_decode((string) $row['setting_value'], true);
        if (!is_array($decoded)) {
            return ['count' => 0, 'first' => 0, 'locked_until' => 0, 'level' => 0];
        }
        return [
            'count' => (int) ($decoded['count'] ?? 0),
            'first' => (int) ($decoded['first'] ?? 0),
            'locked_until' => (int) ($decoded['locked_until'] ?? 0),
            'level' => (int) ($decoded['level'] ?? 0),
        ];
    };

    $saveRateState = static function (PDO $pdo, string $key, array $state): void {
        $payload = json_encode($state);
        $pdo->prepare(
            'INSERT INTO tienda_config (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)'
        )->execute([$key, $payload]);
    };

    $clearRateState = static function (PDO $pdo, string $key): void {
        $pdo->prepare('DELETE FROM tienda_config WHERE setting_key = ?')->execute([$key]);
    };

    $recordLoginFailPhp = static function (PDO $pdo, string $key) use ($readRateState, $saveRateState): void {
        $now = time();
        $state = $readRateState($pdo, $key);
        $windowExpired = ($state['first'] === 0) || ($now - $state['first'] > 900) || ($state['locked_until'] > 0 && $state['locked_until'] <= $now);
        $count = $windowExpired ? 1 : ($state['count'] + 1);
        $first = $windowExpired ? $now : $state['first'];
        $level = ($now - $state['first'] > 7200) ? 0 : $state['level'];
        $lockedUntil = 0;

        if ($count >= 5) {
            $level = min(3, $level + 1);
            $durations = [900, 1800, 3600];
            $lockedUntil = $now + $durations[$level - 1];
        }

        $saveRateState($pdo, $key, [
            'count' => $count,
            'first' => $first,
            'locked_until' => $lockedUntil,
            'level' => $level,
        ]);

        usleep(500000);

        if ($lockedUntil > $now) {
            $retryAfter = max(1, $lockedUntil - $now);
            $mins = (int) ceil($retryAfter / 60);
            header('Retry-After: ' . $retryAfter);
            jsonResponse([
                'error' => "Demasiados intentos fallidos. Acceso bloqueado por {$mins} minutos.",
                'retryAfterSeconds' => $retryAfter,
                'remainingAttempts' => 0,
                'locked' => true,
            ], 429);
        }

        $remaining = max(0, 5 - $count);
        $warn = $remaining <= 2 ? " Te quedan {$remaining} intentos antes del bloqueo temporal." : '';
        jsonResponse([
            'error' => 'Contraseña incorrecta.' . $warn,
            'remainingAttempts' => $remaining,
        ], 401);
    };

    if ($method === 'GET' && $route === '/admin/status') {
        $stmt = $pdo->prepare("SELECT setting_value FROM tienda_config WHERE setting_key = 'admin_password_hash'");
        $stmt->execute();
        $hasHash = (bool) $stmt->fetch();
        $envConfigured = TIENDA_ADMIN_PASSCODE !== '';
        jsonResponse(['envConfigured' => $envConfigured, 'needsSetup' => !$envConfigured && !$hasHash]);
    }

    if ($method === 'POST' && $route === '/admin/setup') {
        if (TIENDA_ADMIN_PASSCODE !== '') {
            jsonResponse(['error' => 'La clave está configurada en config_tienda.php / entorno.'], 409);
        }
        $stmt = $pdo->prepare("SELECT setting_value FROM tienda_config WHERE setting_key = 'admin_password_hash'");
        $stmt->execute();
        if ($stmt->fetch()) {
            jsonResponse(['error' => 'El acceso administrador ya fue configurado.'], 409);
        }
        $body = readJsonBody();
        $password = trim((string) ($body['password'] ?? ''));
        if (strlen($password) < 6) {
            jsonResponse(['error' => 'La contraseña debe tener al menos 6 caracteres.'], 400);
        }
        $hash = password_hash($password, PASSWORD_DEFAULT);
        $pdo->prepare("INSERT INTO tienda_config (setting_key, setting_value) VALUES ('admin_password_hash', ?)")
            ->execute([$hash]);
        jsonResponse(['token' => issueSessionToken($pdo)], 201);
    }

    if ($method === 'POST' && $route === '/admin/login') {
        $rlKey = $getClientIpKey();
        $now = time();
        $rlState = $readRateState($pdo, $rlKey);
        if ($rlState['locked_until'] > $now) {
            $retryAfter = max(1, $rlState['locked_until'] - $now);
            $mins = (int) ceil($retryAfter / 60);
            header('Retry-After: ' . $retryAfter);
            jsonResponse([
                'error' => "Acceso bloqueado temporalmente por demasiados intentos fallidos. Espera {$mins} minutos.",
                'retryAfterSeconds' => $retryAfter,
                'remainingAttempts' => 0,
                'locked' => true,
            ], 429);
        }

        $body = readJsonBody();
        $password = trim((string) ($body['password'] ?? ''));
        if ($password === '') {
            jsonResponse(['error' => 'Ingresa tu contraseña de administrador.'], 400);
        }
        if (TIENDA_ADMIN_PASSCODE !== '') {
            if (!hash_equals(TIENDA_ADMIN_PASSCODE, $password)) {
                $recordLoginFailPhp($pdo, $rlKey);
            }
            $clearRateState($pdo, $rlKey);
            jsonResponse(['token' => issueSessionToken($pdo), 'role' => 'superadmin', 'displayName' => 'Superadmin']);
        }
        $stmt = $pdo->prepare("SELECT setting_value FROM tienda_config WHERE setting_key = 'admin_password_hash'");
        $stmt->execute();
        $row = $stmt->fetch();
        if (!$row) {
            jsonResponse(['error' => 'Primero configura tu contraseña de administrador.'], 400);
        }
        if (!password_verify($password, (string) $row['setting_value'])) {
            $recordLoginFailPhp($pdo, $rlKey);
        }
        $clearRateState($pdo, $rlKey);
        jsonResponse(['token' => issueSessionToken($pdo), 'role' => 'superadmin', 'displayName' => 'Superadmin']);
    }

    if ($method === 'POST' && $route === '/admin/logout') {
        $token = getBearerToken();
        if ($token) {
            $pdo->prepare('DELETE FROM tienda_sessions WHERE token_hash = ?')->execute([hash('sha256', $token)]);
        }
        jsonResponse(['ok' => true]);
    }

    // -------------------------------------------------------------------------
    // Public Storefront Endpoints (reading directly from producto & locales)
    // -------------------------------------------------------------------------
    if (($method === 'POST' || $method === 'GET') && $route === '/consulta-documento') {
        $body = $method === 'POST' ? readJsonBody() : [];
        $tipoDoc = (string) ($body['tipoDoc'] ?? $_GET['tipoDoc'] ?? '1');
        $numero = preg_replace('/\D+/', '', (string) ($body['numero'] ?? $_GET['numero'] ?? ''));

        if ($tipoDoc === '1' && strlen($numero) !== 8) {
            jsonResponse(['error' => 'El DNI debe tener 8 dígitos.'], 400);
        }
        if ($tipoDoc === '6' && strlen($numero) !== 11) {
            jsonResponse(['error' => 'El RUC debe tener 11 dígitos.'], 400);
        }

        // 1. Cache local en tabla cliente
        $stmtCli = $pdo->prepare('SELECT nrodoc, razon_social, direccion FROM cliente WHERE nrodoc = ? LIMIT 1');
        $stmtCli->execute([$numero]);
        if ($cli = $stmtCli->fetch()) {
            jsonResponse([
                'found' => true,
                'source' => 'erp_local',
                'tipoDoc' => $tipoDoc,
                'numero' => $numero,
                'nombreCompleto' => (string) $cli['razon_social'],
                'razonSocial' => (string) $cli['razon_social'],
                'direccion' => (string) ($cli['direccion'] ?? ''),
                'distrito' => '',
                'ubigeo' => '',
            ]);
        }

        // 2. api.json.pe si hay token en variable de entorno, caso contrario apis.net.pe
        $jsonPeToken = getenv('JSONPE_API_TOKEN') ?: '';
        $resultPayload = null;
        if ($jsonPeToken !== '' && in_array($tipoDoc, ['1', '6'], true)) {
            $endpoint = $tipoDoc === '6' ? 'https://api.json.pe/api/ruc' : 'https://api.json.pe/api/dni';
            $field = $tipoDoc === '6' ? 'ruc' : 'dni';
            $ch = curl_init($endpoint);
            curl_setopt_array($ch, [
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_POST => true,
                CURLOPT_TIMEOUT => 6,
                CURLOPT_HTTPHEADER => [
                    'Authorization: Bearer ' . $jsonPeToken,
                    'Content-Type: application/json',
                    'Accept: application/json',
                ],
                CURLOPT_POSTFIELDS => json_encode([$field => $numero]),
            ]);
            $raw = curl_exec($ch);
            $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);
            if ($raw && $code >= 200 && $code < 300) {
                $dec = json_decode($raw, true);
                if (!empty($dec['success']) && !empty($dec['data'])) {
                    $d = $dec['data'];
                    $nombre = $tipoDoc === '6'
                        ? (string) ($d['nombre_o_razon_social'] ?? $d['razon_social'] ?? '')
                        : trim((string) ($d['nombre_completo'] ?? (($d['nombres'] ?? '') . ' ' . ($d['apellido_paterno'] ?? '') . ' ' . ($d['apellido_materno'] ?? ''))));
                    if ($nombre !== '') {
                        $resultPayload = [
                            'found' => true,
                            'source' => 'json.pe',
                            'tipoDoc' => $tipoDoc,
                            'numero' => $numero,
                            'nombreCompleto' => $nombre,
                            'razonSocial' => $nombre,
                            'direccion' => (string) ($d['direccion_completa'] ?? $d['direccion'] ?? ''),
                            'distrito' => (string) ($d['distrito'] ?? ''),
                            'ubigeo' => (string) ($d['ubigeo_sunat'] ?? ''),
                        ];
                    }
                }
            }
        }

        if (!$resultPayload && in_array($tipoDoc, ['1', '6'], true)) {
            $url = $tipoDoc === '6'
                ? 'https://api.apis.net.pe/v1/ruc?numero=' . urlencode($numero)
                : 'https://api.apis.net.pe/v1/dni?numero=' . urlencode($numero);
            $ch = curl_init($url);
            curl_setopt_array($ch, [
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_TIMEOUT => 6,
                CURLOPT_HTTPHEADER => ['Accept: application/json'],
            ]);
            $raw = curl_exec($ch);
            $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);
            if ($raw && $code >= 200 && $code < 300) {
                $d = json_decode($raw, true);
                $nombre = trim((string) ($d['nombre'] ?? (($d['nombres'] ?? '') . ' ' . ($d['apellidoPaterno'] ?? '') . ' ' . ($d['apellidoMaterno'] ?? ''))));
                if ($nombre !== '') {
                    $resultPayload = [
                        'found' => true,
                        'source' => 'apis.net.pe',
                        'tipoDoc' => $tipoDoc,
                        'numero' => $numero,
                        'nombreCompleto' => $nombre,
                        'razonSocial' => $nombre,
                        'direccion' => (string) ($d['direccion'] ?? ''),
                        'distrito' => (string) ($d['distrito'] ?? ''),
                        'ubigeo' => (string) ($d['ubigeo'] ?? ''),
                        'estado' => (string) ($d['estado'] ?? ''),
                        'condicion' => (string) ($d['condicion'] ?? ''),
                    ];
                }
            }
        }

        jsonResponse($resultPayload ?: ['found' => false, 'tipoDoc' => $tipoDoc, 'numero' => $numero]);
    }

    if ($method === 'GET' && $route === '/locales') {
        $rows = $pdo->query(
            'SELECT id, nombre, tipo, COALESCE(direccion, "") AS direccion, COALESCE(telefono, "") AS telefono
             FROM locales WHERE estado = 1 ORDER BY id ASC'
        )->fetchAll();
        jsonResponse($rows);
    }

    if ($method === 'GET' && $route === '/emisor') {
        $row = $pdo->query('SELECT * FROM emisor WHERE id = ' . (int) TIENDA_ID_EMISOR . ' LIMIT 1')->fetch();
        if (!$row) {
            $row = $pdo->query('SELECT * FROM emisor LIMIT 1')->fetch();
        }
        jsonResponse([
            'id' => (int) ($row['id'] ?? 1),
            'tipodoc' => (string) ($row['tipodoc'] ?? '6'),
            'ruc' => (string) ($row['ruc'] ?? ''),
            'razonSocial' => (string) ($row['razon_social'] ?? ''),
            'nombreComercial' => (string) ($row['nombre_comercial'] ?? ''),
            'direccion' => (string) ($row['direccion'] ?? ''),
            'pais' => (string) ($row['pais'] ?? 'PE'),
            'departamento' => (string) ($row['departamento'] ?? ''),
            'provincia' => (string) ($row['provincia'] ?? ''),
            'distrito' => (string) ($row['distrito'] ?? ''),
            'ubigeo' => (string) ($row['ubigeo'] ?? '150101'),
            'telefono' => '',
        ]);
    }

    if ($method === 'GET' && $route === '/products') {
        $where = ['p.estado = 1'];
        $params = [];
        $category = trim((string) ($_GET['category'] ?? ''));
        $q = trim((string) ($_GET['q'] ?? ''));
        $sort = trim((string) ($_GET['sort'] ?? 'featured'));

        if ($category !== '' && $category !== 'Todos') {
            $where[] = 'p.categoria = ?';
            $params[] = $category;
        }
        if ($q !== '') {
            $like = '%' . $q . '%';
            $where[] = '(p.nombre LIKE ? OR p.descripcion LIKE ? OR p.categoria LIKE ? OR p.codigointerno LIKE ?)';
            array_push($params, $like, $like, $like, $like);
        }

        $orderBy = match ($sort) {
            'price_asc' => 'p.precio ASC',
            'price_desc' => 'p.precio DESC',
            'newest' => 'p.codigo DESC',
            default => 'COALESCE(m.featured, 0) DESC, p.codigo DESC',
        };

        $sql = 'SELECT p.*, m.brand, m.compare_at_price, m.shipping_label, m.specs_json, m.variants_json, m.featured, m.created_at
                FROM producto p
                LEFT JOIN tienda_producto_meta m ON m.producto_codigo = p.codigo
                WHERE ' . implode(' AND ', $where) . '
                ORDER BY ' . $orderBy;

        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        $products = array_map('mapProduct', $stmt->fetchAll());
        jsonResponse($products);
    }

    if ($method === 'GET' && preg_match('#^/products/(\d+)$#', $route, $m)) {
        $stmt = $pdo->prepare(
            'SELECT p.*, m.brand, m.compare_at_price, m.shipping_label, m.specs_json, m.variants_json, m.featured, m.created_at
             FROM producto p
             LEFT JOIN tienda_producto_meta m ON m.producto_codigo = p.codigo
             WHERE p.codigo = ? AND p.estado = 1'
        );
        $stmt->execute([(int) $m[1]]);
        $row = $stmt->fetch();
        if (!$row) {
            jsonResponse(['error' => 'Producto no encontrado.'], 404);
        }
        jsonResponse(mapProduct($row));
    }

    if ($method === 'GET' && $route === '/orders/recent-demo') {
        $rows = $pdo->query(
            'SELECT t.tracking_code AS trackingCode, t.status, t.shipping_district AS district, v.total, t.created_at AS createdAt
             FROM tienda_tracking t
             INNER JOIN venta v ON v.id = t.venta_id
             WHERE v.eliminado = 0
             ORDER BY t.id DESC
             LIMIT 5'
        )->fetchAll();
        foreach ($rows as &$r) {
            $r['total'] = (float) $r['total'];
        }
        jsonResponse($rows);
    }

    if ($method === 'GET' && preg_match('#^/orders/track/([A-Za-z0-9\-_]+)$#', $route, $m)) {
        $code = strtoupper(trim($m[1]));
        $stmt = $pdo->prepare(
            'SELECT v.*, c.tipodoc, c.nrodoc, c.razon_social, c.direccion, c.telefono, c.email,
                    l.nombre AS local_nombre,
                    t.tracking_code, t.status, t.courier, t.estimated_delivery, t.shipping_district,
                    t.shipping_reference, t.payment_method, t.payment_details, t.shipping_cost,
                    t.paid_upfront, t.created_at, t.updated_at
             FROM tienda_tracking t
             INNER JOIN venta v ON v.id = t.venta_id
             LEFT JOIN cliente c ON c.id = v.codcliente
             LEFT JOIN locales l ON l.id = v.entrega_local_id
             WHERE UPPER(t.tracking_code) = ? AND v.eliminado = 0'
        );
        $stmt->execute([$code]);
        $row = $stmt->fetch();
        if (!$row) {
            jsonResponse(['error' => "No encontramos ningún pedido con el código \"$code\"."], 404);
        }
        jsonResponse(hydrateOrder($pdo, $row));
    }

    // -------------------------------------------------------------------------
    // POST /api/orders -> Crea cliente + venta (proforma) + detalle + formas_pago + tracking
    // -------------------------------------------------------------------------
    if ($method === 'POST' && $route === '/orders') {
        $body = readJsonBody();
        $customerName = trim((string) ($body['customerName'] ?? ''));
        $customerEmail = trim((string) ($body['customerEmail'] ?? ''));
        $customerPhone = trim((string) ($body['customerPhone'] ?? ''));
        $receiptType = in_array((string) ($body['receiptType'] ?? ''), ['01', '03'], true) ? (string) $body['receiptType'] : '03';
        $docType = in_array((string) ($body['docType'] ?? ''), ['1', '6', '4'], true) ? (string) $body['docType'] : ($receiptType === '01' ? '6' : '1');
        $docNumber = preg_replace('/\s+/', '', trim((string) ($body['docNumber'] ?? '')));
        $businessName = trim((string) ($body['businessName'] ?? $customerName));
        $deliveryType = in_array((string) ($body['deliveryType'] ?? ''), ['LOCAL', 'DELIVERY'], true) ? (string) $body['deliveryType'] : 'DELIVERY';
        $pickupLocalId = isset($body['pickupLocalId']) && $body['pickupLocalId'] !== null ? (int) $body['pickupLocalId'] : null;
        $shippingAddress = trim((string) ($body['shippingAddress'] ?? ''));
        $shippingDistrict = trim((string) ($body['shippingDistrict'] ?? ''));
        $shippingReference = trim((string) ($body['shippingReference'] ?? ''));
        $paymentMethod = trim((string) ($body['paymentMethod'] ?? ''));
        $paymentDetails = mb_substr(trim((string) ($body['paymentDetails'] ?? 'Pago verificado')), 0, 140);
        $paymentMode = in_array((string) ($body['paymentMode'] ?? ''), ['full', 'partial', 'cod'], true)
            ? (string) $body['paymentMode']
            : ($paymentMethod === 'contra_entrega' ? 'cod' : 'full');
        $items = is_array($body['items'] ?? null) ? $body['items'] : [];

        if ($customerName === '' || $customerEmail === '' || $customerPhone === '' || count($items) === 0) {
            jsonResponse(['error' => 'Completa tus datos y selecciona al menos un producto.'], 400);
        }
        if ($receiptType === '01' && (!preg_match('/^(10|20)\d{9}$/', $docNumber) || $businessName === '')) {
            jsonResponse(['error' => 'Para Factura (01) ingresa un RUC válido de 11 dígitos y Razón Social.'], 400);
        }
        if ($receiptType === '03' && strlen($docNumber) < 8) {
            jsonResponse(['error' => 'Ingresa un DNI o documento válido para tu Boleta.'], 400);
        }
        if ($deliveryType === 'DELIVERY' && ($shippingAddress === '' || $shippingDistrict === '')) {
            jsonResponse(['error' => 'Completa la dirección y distrito de entrega.'], 400);
        }
        if ($deliveryType === 'LOCAL' && (!$pickupLocalId || $pickupLocalId <= 0)) {
            jsonResponse(['error' => 'Selecciona la tienda o almacén donde recogerás tu pedido.'], 400);
        }
        if (!in_array($paymentMethod, ['visa', 'credito', 'yape', 'plin', 'contra_entrega'], true)) {
            jsonResponse(['error' => 'Método de pago no válido.'], 400);
        }

        $pdo->beginTransaction();
        try {
            $opGravadas = 0.0;
            $opExoneradas = 0.0;
            $opInafectas = 0.0;
            $igvTotal = 0.0;
            $subtotal = 0.0;
            $lineItems = [];

            $stmtProd = $pdo->prepare('SELECT * FROM producto WHERE codigo = ? AND estado = 1 FOR UPDATE');
            foreach ($items as $reqItem) {
                $pid = (int) ($reqItem['productId'] ?? 0);
                $qty = max(1, (int) ($reqItem['quantity'] ?? 1));
                $stmtProd->execute([$pid]);
                $prod = $stmtProd->fetch();
                if (!$prod) {
                    throw new RuntimeException("Producto #$pid no disponible.");
                }
                if ((float) $prod['stock_actual'] < $qty) {
                    throw new RuntimeException("Stock insuficiente para {$prod['nombre']}.");
                }

                $rawPrice = (float) $prod['precio'];
                $afectacion = (string) ($prod['codigoafectacion'] ?: '10');
                $incluyeIgv = (int) ($prod['precio_incluye_igv'] ?? 1) === 1;
                $unidad = (string) ($prod['unidad'] ?: 'NIU');

                if ($afectacion === '10') {
                    if ($incluyeIgv) {
                        $precioUnit = $rawPrice;
                        $valorUnit = round($rawPrice / 1.18, 2);
                        $impLine = round($precioUnit * $qty, 2);
                        $valLine = round($impLine / 1.18, 2);
                        $igvLine = round($impLine - $valLine, 2);
                    } else {
                        $valorUnit = $rawPrice;
                        $precioUnit = round($rawPrice * 1.18, 2);
                        $valLine = round($valorUnit * $qty, 2);
                        $igvLine = round($valLine * 0.18, 2);
                        $impLine = round($valLine + $igvLine, 2);
                    }
                    $pctIgv = 18.00;
                    $opGravadas += $valLine;
                    $igvTotal += $igvLine;
                } else {
                    $valorUnit = $rawPrice;
                    $precioUnit = $rawPrice;
                    $valLine = round($rawPrice * $qty, 2);
                    $igvLine = 0.0;
                    $impLine = $valLine;
                    $pctIgv = 0.00;
                    if ($afectacion === '20') {
                        $opExoneradas += $valLine;
                    } else {
                        $opInafectas += $valLine;
                    }
                }

                $subtotal += $impLine;
                $lineItems[] = [
                    'codigo' => $pid,
                    'cantidad' => $qty,
                    'valor_unitario' => $valorUnit,
                    'precio_unitario' => $precioUnit,
                    'igv' => $igvLine,
                    'porcentaje_igv' => $pctIgv,
                    'valor_total' => $valLine,
                    'importe_total' => $impLine,
                    'unidad' => $unidad,
                ];
            }

            $shippingCost = ($deliveryType === 'LOCAL' || $subtotal >= 250) ? 0.0 : 18.0;
            if ($shippingCost > 0) {
                $shipBase = round($shippingCost / 1.18, 2);
                $shipIgv = round($shippingCost - $shipBase, 2);
                $opGravadas += $shipBase;
                $igvTotal += $shipIgv;
            }
            $total = round($subtotal + $shippingCost, 2);

            $paidUpfront = $total;
            $balanceDue = 0.0;
            if ($paymentMethod === 'contra_entrega' || $paymentMode === 'cod') {
                $paidUpfront = 0.0;
                $balanceDue = $total;
            } elseif ($paymentMode === 'partial') {
                $reqUpfront = (float) ($body['upfrontAmount'] ?? 0);
                if ($reqUpfront < 10 || $reqUpfront >= $total) {
                    throw new RuntimeException('El adelanto inicial debe ser mínimo S/ 10.00 y menor al total.');
                }
                $paidUpfront = round($reqUpfront, 2);
                $balanceDue = round($total - $paidUpfront, 2);
            }

            $entregaDetalle = mb_substr($shippingAddress, 0, 255);
            $localNombre = '';
            if ($deliveryType === 'LOCAL') {
                $stmtLoc = $pdo->prepare('SELECT id, nombre, direccion FROM locales WHERE id = ? AND estado = 1');
                $stmtLoc->execute([$pickupLocalId]);
                $loc = $stmtLoc->fetch();
                if (!$loc) {
                    throw new RuntimeException('Local de recojo no válido.');
                }
                $localNombre = (string) $loc['nombre'];
                $entregaDetalle = mb_substr("Recojo en {$loc['nombre']} ({$loc['direccion']})", 0, 255);
                $shippingDistrict = 'Recojo en tienda';
            }

            // Buscar o crear cliente por tipodoc + nrodoc
            $stmtCli = $pdo->prepare('SELECT id FROM cliente WHERE tipodoc = ? AND nrodoc = ? LIMIT 1');
            $stmtCli->execute([$docType, $docNumber]);
            $cliRow = $stmtCli->fetch();
            $cliRazon = mb_substr($receiptType === '01' ? $businessName : $customerName, 0, 100);
            $cliDir = mb_substr($entregaDetalle, 0, 100);
            $cliTel = mb_substr($customerPhone, 0, 20);
            $cliEmail = mb_substr($customerEmail, 0, 100);

            if ($cliRow) {
                $codCliente = (int) $cliRow['id'];
                $pdo->prepare('UPDATE cliente SET razon_social = ?, direccion = ?, telefono = ?, email = ? WHERE id = ?')
                    ->execute([$cliRazon, $cliDir, $cliTel, $cliEmail, $codCliente]);
            } else {
                $pdo->prepare('INSERT INTO cliente (tipodoc, nrodoc, razon_social, direccion, telefono, email) VALUES (?, ?, ?, ?, ?, ?)')
                    ->execute([$docType, $docNumber, $cliRazon, $cliDir, $cliTel, $cliEmail]);
                $codCliente = (int) $pdo->lastInsertId();
            }

            $targetLocalId = $pickupLocalId ?: TIENDA_LOCAL_DEFAULT_ID;
            // Bloquear e incrementar la serie SUNAT de Proforma (tipocomp = '10', ej. P001)
            $stmtSerie = $pdo->prepare("SELECT id, serie, correlativo FROM serie WHERE tipocomp = '10' AND local_id = ? LIMIT 1 FOR UPDATE");
            $stmtSerie->execute([$targetLocalId]);
            $serieRow = $stmtSerie->fetch();
            if (!$serieRow) {
                $serieRow = $pdo->query("SELECT id, serie, correlativo FROM serie WHERE tipocomp = '10' ORDER BY id ASC LIMIT 1 FOR UPDATE")->fetch();
            }
            $idSerie = $serieRow ? (int) $serieRow['id'] : null;
            $serieCode = $serieRow ? (string) $serieRow['serie'] : 'P001';
            $nextCorrelativo = $serieRow ? ((int) $serieRow['correlativo'] + 1) : 1;
            if ($idSerie !== null) {
                $pdo->prepare('UPDATE serie SET correlativo = ? WHERE id = ?')->execute([$nextCorrelativo, $idSerie]);
            }

            $trackingCode = 'MRV-' . date('Y') . '-' . random_int(1000, 9999);
            $formaPagoVenta = $balanceDue > 0
                ? ($paidUpfront > 0 ? strtoupper($paymentMethod) . '_PARCIAL' : 'CONTRA_ENTREGA')
                : strtoupper($paymentMethod);
            $pagoVerificado = $paymentMethod !== 'contra_entrega' ? 1 : 0;

            // Insertar en tabla `venta` como proforma web (tipocomp = '10', es_proforma = 1) lista para emitir Boleta/Factura SUNAT
            $pdo->prepare(
                'INSERT INTO venta (
                    idemisor, tipocomp, idserie, serie, correlativo, fecha_emision, codmoneda,
                    op_gravadas, op_exoneradas, op_inafectas, igv, total, codcliente,
                    forma_pago, monto_pendiente, estado_sunat, usuario_id,
                    es_proforma, tipo_destino, eliminado, local_id,
                    entrega_tipo, entrega_local_id, entrega_detalle, pago_verificado
                ) VALUES (?, ?, ?, ?, ?, CURDATE(), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 1, ?, 0, ?, ?, ?, ?, ?)'
            )->execute([
                TIENDA_ID_EMISOR,
                '10',
                $idSerie,
                $serieCode,
                $nextCorrelativo,
                'PEN',
                round($opGravadas, 2),
                round($opExoneradas, 2),
                round($opInafectas, 2),
                round($igvTotal, 2),
                $total,
                $codCliente,
                $formaPagoVenta,
                $balanceDue,
                'pendiente',
                $receiptType,
                $targetLocalId,
                $deliveryType,
                $deliveryType === 'LOCAL' ? $pickupLocalId : null,
                mb_substr("$trackingCode · $entregaDetalle", 0, 255),
                $pagoVerificado,
            ]);
            $ventaId = (int) $pdo->lastInsertId();

            $stmtDet = $pdo->prepare(
                'INSERT INTO detalle (idventa, item, idproducto, cantidad, valor_unitario, precio_unitario, igv, porcentaje_igv, valor_total, importe_total, unidad, factor_unidad, cantidad_base)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1.00, ?)'
            );
            $stmtDecGlobal = $pdo->prepare('UPDATE producto SET stock_actual = stock_actual - ? WHERE codigo = ?');
            $stmtDecLocal = $pdo->prepare('UPDATE stock_local SET stock = GREATEST(0, stock - ?) WHERE producto_id = ? AND local_id = ?');

            foreach ($lineItems as $idx => $li) {
                $stmtDet->execute([
                    $ventaId,
                    $idx + 1,
                    $li['codigo'],
                    $li['cantidad'],
                    $li['valor_unitario'],
                    $li['precio_unitario'],
                    $li['igv'],
                    $li['porcentaje_igv'],
                    $li['valor_total'],
                    $li['importe_total'],
                    $li['unidad'],
                    $li['cantidad'],
                ]);
                $stmtDecGlobal->execute([$li['cantidad'], $li['codigo']]);
                $stmtDecLocal->execute([$li['cantidad'], $li['codigo'], $pickupLocalId ?: TIENDA_LOCAL_DEFAULT_ID]);
            }

            if ($paidUpfront > 0) {
                $pdo->prepare('INSERT INTO venta_formas_pago (venta_id, forma, monto, nro_operacion) VALUES (?, ?, ?, ?)')
                    ->execute([$ventaId, strtoupper($paymentMethod), $paidUpfront, $trackingCode]);
            }

            $courier = $deliveryType === 'LOCAL' ? "Recojo en $localNombre" : 'Mercova Express GPS';
            $estDelivery = $deliveryType === 'LOCAL' ? 'Listo para recoger en 2 horas' : 'Mañana entre 10:00 y 18:00';

            $pdo->prepare(
                'INSERT INTO tienda_tracking (
                    venta_id, tracking_code, status, courier, estimated_delivery,
                    shipping_district, shipping_reference, payment_method, payment_details,
                    shipping_cost, paid_upfront, balance_due
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
            )->execute([
                $ventaId,
                $trackingCode,
                'confirmado',
                $courier,
                $estDelivery,
                $shippingDistrict,
                $shippingReference,
                $paymentMethod,
                $paymentDetails,
                $shippingCost,
                $paidUpfront,
                $balanceDue,
            ]);

            $title = $balanceDue > 0
                ? ($paidUpfront > 0
                    ? sprintf('Adelanto S/ %.2f verificado · Saldo contra entrega: S/ %.2f', $paidUpfront, $balanceDue)
                    : sprintf('Pedido contra entrega confirmado (S/ %.2f al recibir)', $balanceDue))
                : 'Pedido confirmado y registrado en ERP';

            $pdo->prepare(
                'INSERT INTO tienda_tracking_eventos (venta_id, status, title, location, description, courier, progress_percent)
                 VALUES (?, ?, ?, ?, ?, ?, 15)'
            )->execute([
                $ventaId,
                'confirmado',
                $title,
                'Centro de Pedidos Web',
                "Pedido $trackingCode registrado como proforma SUNAT ($receiptType).",
                $courier,
            ]);

            $pdo->commit();

            // Devolver pedido hidratado
            $stmtOrder = $pdo->prepare(
                'SELECT v.*, c.tipodoc, c.nrodoc, c.razon_social, c.direccion, c.telefono, c.email,
                        l.nombre AS local_nombre,
                        t.tracking_code, t.status, t.courier, t.estimated_delivery, t.shipping_district,
                        t.shipping_reference, t.payment_method, t.payment_details, t.shipping_cost,
                        t.paid_upfront, t.created_at, t.updated_at
                 FROM tienda_tracking t
                 INNER JOIN venta v ON v.id = t.venta_id
                 LEFT JOIN cliente c ON c.id = v.codcliente
                 LEFT JOIN locales l ON l.id = v.entrega_local_id
                 WHERE v.id = ?'
            );
            $stmtOrder->execute([$ventaId]);
            jsonResponse(hydrateOrder($pdo, $stmtOrder->fetch()), 201);
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            jsonResponse(['error' => $e->getMessage()], 400);
        }
    }

    // -------------------------------------------------------------------------
    // Admin Protected Routes (productos, pedidos, stats, upload)
    // -------------------------------------------------------------------------
    if ($method === 'POST' && $route === '/upload') {
        requireAdmin($pdo);
        if (!isset($_FILES['image']) || $_FILES['image']['error'] !== UPLOAD_ERR_OK) {
            jsonResponse(['error' => 'No se recibió una imagen válida.'], 400);
        }
        $file = $_FILES['image'];
        if ($file['size'] > 5 * 1024 * 1024) {
            jsonResponse(['error' => 'La imagen supera el máximo de 5 MB.'], 400);
        }
        $finfo = new finfo(FILEINFO_MIME_TYPE);
        $mime = $finfo->file($file['tmp_name']);
        $extMap = ['image/jpeg' => '.jpg', 'image/png' => '.png', 'image/webp' => '.webp'];
        if (!isset($extMap[$mime])) {
            jsonResponse(['error' => 'Solo se permiten imágenes JPG, PNG o WebP.'], 400);
        }
        if (!is_dir(TIENDA_UPLOAD_DIR)) {
            mkdir(TIENDA_UPLOAD_DIR, 0755, true);
        }
        $filename = 'prod_' . bin2hex(random_bytes(10)) . $extMap[$mime];
        $dest = rtrim(TIENDA_UPLOAD_DIR, DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR . $filename;
        if (!move_uploaded_file($file['tmp_name'], $dest)) {
            jsonResponse(['error' => 'No se pudo guardar la imagen en el servidor.'], 500);
        }
        jsonResponse(['imageUrl' => rtrim(TIENDA_UPLOAD_URL_PREFIX, '/') . '/' . $filename], 201);
    }

    if ($method === 'POST' && $route === '/products') {
        requireAdmin($pdo);
        $b = readJsonBody();
        $name = trim((string) ($b['name'] ?? ''));
        $price = (float) ($b['price'] ?? 0);
        $stock = max(0, (int) ($b['stock'] ?? 0));
        $sku = trim((string) ($b['sku'] ?? '')) ?: ('SKU-' . strtoupper(bin2hex(random_bytes(3))));
        $category = trim((string) ($b['category'] ?? 'Accesorios'));
        $description = trim((string) ($b['description'] ?? ''));
        $imageUrl = trim((string) ($b['imageUrl'] ?? ''));
        if ($name === '' || $price <= 0) {
            jsonResponse(['error' => 'Ingresa nombre y precio válido.'], 400);
        }
        if (!isSafeImageUrl($imageUrl)) {
            jsonResponse(['error' => 'URL de imagen inválida.'], 400);
        }

        $pdo->beginTransaction();
        $pdo->prepare(
            'INSERT INTO producto (codigointerno, nombre, precio, tipo_precio, precio_incluye_igv, codigoafectacion, unidad, cantidad_presentacion, requiere_serie, stock_actual, descripcion, categoria, stock_minimo, imagen, estado)
             VALUES (?, ?, ?, ?, 1, ?, ?, 1, 0, ?, ?, ?, 2, ?, 1)'
        )->execute([$sku, $name, $price, '01', '10', 'NIU', $stock, $description, $category, $imageUrl]);
        $codigo = (int) $pdo->lastInsertId();

        $pdo->prepare(
            'INSERT INTO stock_local (producto_id, local_id, stock) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE stock = VALUES(stock)'
        )->execute([$codigo, TIENDA_LOCAL_DEFAULT_ID, $stock]);

        $pdo->prepare(
            'INSERT INTO tienda_producto_meta (producto_codigo, brand, compare_at_price, shipping_label, specs_json, variants_json, featured)
             VALUES (?, ?, ?, ?, ?, ?, ?)'
        )->execute([
            $codigo,
            trim((string) ($b['brand'] ?? 'Mercova')),
            isset($b['compareAtPrice']) && $b['compareAtPrice'] !== null ? (float) $b['compareAtPrice'] : null,
            trim((string) ($b['shippingLabel'] ?? 'Envío gratis 24h')),
            json_encode($b['specs'] ?? []),
            json_encode($b['variants'] ?? ['Estándar']),
            !empty($b['featured']) ? 1 : 0,
        ]);
        $pdo->commit();

        $stmt = $pdo->prepare('SELECT p.*, m.brand, m.compare_at_price, m.shipping_label, m.specs_json, m.variants_json, m.featured, m.created_at FROM producto p LEFT JOIN tienda_producto_meta m ON m.producto_codigo = p.codigo WHERE p.codigo = ?');
        $stmt->execute([$codigo]);
        jsonResponse(mapProduct($stmt->fetch()), 201);
    }

    if ($method === 'PUT' && preg_match('#^/products/(\d+)$#', $route, $m)) {
        requireAdmin($pdo);
        $codigo = (int) $m[1];
        $b = readJsonBody();
        if (isset($b['imageUrl']) && !isSafeImageUrl((string) $b['imageUrl'])) {
            jsonResponse(['error' => 'URL de imagen inválida.'], 400);
        }
        $pdo->prepare(
            'UPDATE producto SET
                codigointerno = COALESCE(?, codigointerno),
                nombre = COALESCE(?, nombre),
                precio = COALESCE(?, precio),
                stock_actual = COALESCE(?, stock_actual),
                descripcion = COALESCE(?, descripcion),
                categoria = COALESCE(?, categoria),
                imagen = COALESCE(?, imagen)
             WHERE codigo = ?'
        )->execute([
            $b['sku'] ?? null,
            $b['name'] ?? null,
            isset($b['price']) ? (float) $b['price'] : null,
            isset($b['stock']) ? max(0, (int) $b['stock']) : null,
            $b['description'] ?? null,
            $b['category'] ?? null,
            $b['imageUrl'] ?? null,
            $codigo,
        ]);

        if (isset($b['stock'])) {
            $pdo->prepare('INSERT INTO stock_local (producto_id, local_id, stock) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE stock = VALUES(stock)')
                ->execute([$codigo, TIENDA_LOCAL_DEFAULT_ID, max(0, (int) $b['stock'])]);
        }

        $pdo->prepare(
            'INSERT INTO tienda_producto_meta (producto_codigo, brand, compare_at_price, shipping_label, specs_json, variants_json, featured)
             VALUES (?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
               brand = VALUES(brand),
               compare_at_price = VALUES(compare_at_price),
               shipping_label = VALUES(shipping_label),
               specs_json = VALUES(specs_json),
               variants_json = VALUES(variants_json),
               featured = VALUES(featured)'
        )->execute([
            $codigo,
            trim((string) ($b['brand'] ?? 'Mercova')),
            isset($b['compareAtPrice']) && $b['compareAtPrice'] !== null ? (float) $b['compareAtPrice'] : null,
            trim((string) ($b['shippingLabel'] ?? 'Envío gratis 24h')),
            json_encode($b['specs'] ?? []),
            json_encode($b['variants'] ?? ['Estándar']),
            !empty($b['featured']) ? 1 : 0,
        ]);

        $stmt = $pdo->prepare('SELECT p.*, m.brand, m.compare_at_price, m.shipping_label, m.specs_json, m.variants_json, m.featured, m.created_at FROM producto p LEFT JOIN tienda_producto_meta m ON m.producto_codigo = p.codigo WHERE p.codigo = ?');
        $stmt->execute([$codigo]);
        $row = $stmt->fetch();
        if (!$row) {
            jsonResponse(['error' => 'Producto no encontrado.'], 404);
        }
        jsonResponse(mapProduct($row));
    }

    if ($method === 'DELETE' && preg_match('#^/products/(\d+)$#', $route, $m)) {
        requireAdmin($pdo);
        $pdo->prepare('UPDATE producto SET estado = 0 WHERE codigo = ?')->execute([(int) $m[1]]);
        jsonResponse(['ok' => true, 'id' => (int) $m[1]]);
    }

    if ($method === 'GET' && $route === '/admin/orders') {
        requireAdmin($pdo);
        $rows = $pdo->query(
            'SELECT v.*, c.tipodoc, c.nrodoc, c.razon_social, c.direccion, c.telefono, c.email,
                    l.nombre AS local_nombre,
                    t.tracking_code, t.status, t.courier, t.estimated_delivery, t.shipping_district,
                    t.shipping_reference, t.payment_method, t.payment_details, t.shipping_cost,
                    t.paid_upfront, t.created_at, t.updated_at
             FROM tienda_tracking t
             INNER JOIN venta v ON v.id = t.venta_id
             LEFT JOIN cliente c ON c.id = v.codcliente
             LEFT JOIN locales l ON l.id = v.entrega_local_id
             WHERE v.eliminado = 0
             ORDER BY v.id DESC'
        )->fetchAll();
        $out = [];
        foreach ($rows as $r) {
            $out[] = hydrateOrder($pdo, $r);
        }
        jsonResponse($out);
    }

    if ($method === 'PATCH' && preg_match('#^/admin/orders/(\d+)/status$#', $route, $m)) {
        requireAdmin($pdo);
        $ventaId = (int) $m[1];
        $b = readJsonBody();
        $status = (string) ($b['status'] ?? '');
        $meta = statusMeta($status);
        $title = trim((string) ($b['title'] ?? $meta['title']));
        $location = trim((string) ($b['location'] ?? $meta['loc']));
        $description = trim((string) ($b['description'] ?? 'Actualizado desde el panel de control.'));
        $courier = trim((string) ($b['courier'] ?? 'Mercova Express GPS'));

        $pdo->prepare('UPDATE tienda_tracking SET status = ?, courier = ?, updated_at = NOW() WHERE venta_id = ?')
            ->execute([$status, $courier, $ventaId]);
        $pdo->prepare(
            'INSERT INTO tienda_tracking_eventos (venta_id, status, title, location, description, courier, progress_percent)
             VALUES (?, ?, ?, ?, ?, ?, ?)'
        )->execute([$ventaId, $status, $title, $location, $description, $courier, $meta['progress']]);

        $stmt = $pdo->prepare(
            'SELECT v.*, c.tipodoc, c.nrodoc, c.razon_social, c.direccion, c.telefono, c.email,
                    l.nombre AS local_nombre,
                    t.tracking_code, t.status, t.courier, t.estimated_delivery, t.shipping_district,
                    t.shipping_reference, t.payment_method, t.payment_details, t.shipping_cost,
                    t.paid_upfront, t.created_at, t.updated_at
             FROM tienda_tracking t
             INNER JOIN venta v ON v.id = t.venta_id
             LEFT JOIN cliente c ON c.id = v.codcliente
             LEFT JOIN locales l ON l.id = v.entrega_local_id
             WHERE v.id = ?'
        );
        $stmt->execute([$ventaId]);
        $row = $stmt->fetch();
        if (!$row) {
            jsonResponse(['error' => 'Pedido no encontrado.'], 404);
        }
        jsonResponse(hydrateOrder($pdo, $row));
    }

    if ($method === 'GET' && $route === '/admin/stats') {
        requireAdmin($pdo);
        $revRow = $pdo->query(
            'SELECT COALESCE(SUM(v.total), 0) AS rev, COUNT(*) AS cnt
             FROM tienda_tracking t
             INNER JOIN venta v ON v.id = t.venta_id
             WHERE v.eliminado = 0'
        )->fetch();
        $activeRow = $pdo->query(
            "SELECT COUNT(*) AS cnt FROM tienda_tracking t INNER JOIN venta v ON v.id = t.venta_id WHERE v.eliminado = 0 AND t.status != 'entregado'"
        )->fetch();
        $prodRow = $pdo->query(
            'SELECT COUNT(*) AS cnt, SUM(CASE WHEN stock_actual <= 5 THEN 1 ELSE 0 END) AS low_stock FROM producto WHERE estado = 1'
        )->fetch();

        $profRow = $pdo->query("SELECT COUNT(*) AS cnt FROM venta WHERE tipocomp = '10' AND estado_sunat = 'pendiente' AND eliminado = 0")->fetch();
        $invRow = $pdo->query("SELECT COUNT(*) AS cnt FROM venta WHERE tipocomp IN ('01', '03') AND estado_sunat = 'aceptada' AND eliminado = 0")->fetch();

        $totalOrders = (int) ($revRow['cnt'] ?? 0);
        $totalRev = (float) ($revRow['rev'] ?? 0);
        jsonResponse([
            'totalRevenue' => $totalRev,
            'totalOrders' => $totalOrders,
            'activeShipments' => (int) ($activeRow['cnt'] ?? 0),
            'totalProducts' => (int) ($prodRow['cnt'] ?? 0),
            'lowStockCount' => (int) ($prodRow['low_stock'] ?? 0),
            'averageTicket' => $totalOrders > 0 ? $totalRev / $totalOrders : 0,
            'pendingProformas' => (int) ($profRow['cnt'] ?? 0),
            'emittedInvoices' => (int) ($invRow['cnt'] ?? 0),
            'dbEngine' => 'MySQL 8 / MariaDB Hostinger (u619026678_db_k7m2x9)',
            'hostingerCompatible' => 'Conectado directamente a tu ERP PHP + SUNAT',
        ]);
    }

    jsonResponse(['error' => 'Ruta API no encontrada.'], 404);
} catch (Throwable $e) {
    jsonResponse(['error' => 'Error del servidor: ' . $e->getMessage()], 500);
}
