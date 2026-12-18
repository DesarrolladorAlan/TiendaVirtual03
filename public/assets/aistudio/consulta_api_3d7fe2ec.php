<?php
header('Content-Type: application/json');
$token = 'f25a45cadb86c185dcc1a9239270ba41cf8f707e08260272d84243e86545';
$baseUrl = 'https://api.json.pe/api';
$accion = $_POST['accion'] ?? '';
if ($accion === 'CONSULTA_DNI') {
    $tipo = 'dni';
    $numero = $_POST['dni'] ?? '';
} elseif ($accion === 'CONSULTA_RUC') {
    $tipo = 'ruc';
    $numero = $_POST['ruc'] ?? '';
} elseif ($accion === 'CONSULTA_CE') {
    $tipo = 'ce';
    $numero = $_POST['ce'] ?? '';
} else {
    echo json_encode(['error' => 'Acción inválida']);
    exit;
}
$payload = [$tipo => $numero];
$ch = curl_init();
curl_setopt_array($ch, [
    CURLOPT_URL => "$baseUrl/$tipo",
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_POST => true,
    CURLOPT_HTTPHEADER => ["Authorization: Bearer $token", 'Content-Type: application/json'],
    CURLOPT_POSTFIELDS => json_encode($payload),
    CURLOPT_TIMEOUT => 10,
    CURLOPT_SSL_VERIFYPEER => false   // Cambia a true en producción si tienes certificados actualizados
]);
$resp = curl_exec($ch);
if ($resp === false) {
    echo json_encode(['success' => false, 'error' => curl_error($ch)]);
} else {
    echo $resp;
}
curl_close($ch);