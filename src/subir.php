<?php
// MetriGEO · guarda en tu web los vídeos y portadas que se van a publicar, para que Instagram (y las demás redes)
// los descarguen por una URL pública. Vive en la carpeta que elijas; los archivos van a su subcarpeta v/.
// POST multipart  k, archivo           → {ok, url, tam}
// POST JSON       {k, accion:'borrar', url}  → borra ese archivo (lo llama n8n 24 h después de publicar)
header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');            // el panel lo sirve n8n en sandbox (origen «null»): la clave protege
header('Access-Control-Allow-Headers: Content-Type');
header('Access-Control-Allow-Methods: POST, OPTIONS');
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { exit; }
if ($_SERVER['REQUEST_METHOD'] !== 'POST') { http_response_code(405); echo json_encode(['ok' => false]); exit; }

const CLAVE = '__CLAVE_SUBIDA__';
$dir = __DIR__ . '/v';
if (!is_dir($dir)) { @mkdir($dir, 0755, true); @file_put_contents($dir . '/index.html', ''); }

function fin($a, $c = 200) { http_response_code($c); echo json_encode($a); exit; }

// Borrar
$json = json_decode(file_get_contents('php://input'), true);
if (is_array($json) && ($json['accion'] ?? '') === 'borrar') {
    if (!hash_equals(CLAVE, (string)($json['k'] ?? ''))) fin(['ok' => false, 'error' => 'clave'], 403);
    $n = basename(parse_url((string)($json['url'] ?? ''), PHP_URL_PATH));
    if (!preg_match('/^[a-f0-9]{24}\.(mp4|mov|jpg|jpeg|png)$/', $n)) fin(['ok' => false, 'error' => 'nombre'], 400);
    $ok = is_file("$dir/$n") ? @unlink("$dir/$n") : true;
    fin(['ok' => $ok]);
}

// Reservar: crea una marca una sola vez (para que dos vueltas del reloj de n8n no publiquen lo mismo dos veces)
if (is_array($json) && ($json['accion'] ?? '') === 'reservar') {
    if (!hash_equals(CLAVE, (string)($json['k'] ?? ''))) fin(['ok' => false, 'error' => 'clave'], 403);
    $id = (string)($json['id'] ?? '');
    if (!preg_match('/^[A-Za-z0-9_-]{1,80}$/', $id)) fin(['ok' => false, 'error' => 'id'], 400);
    $rd = __DIR__ . '/reservas';
    if (!is_dir($rd)) { @mkdir($rd, 0755, true); @file_put_contents($rd . '/index.html', ''); }
    $f = @fopen("$rd/$id", 'x');
    if (!$f) fin(['ok' => false, 'ya' => true]);
    fwrite($f, date('c')); fclose($f);
    fin(['ok' => true]);
}

// Subir
if (!hash_equals(CLAVE, (string)($_POST['k'] ?? ''))) fin(['ok' => false, 'error' => 'clave'], 403);
$f = $_FILES['archivo'] ?? null;
if (!$f || $f['error'] !== UPLOAD_ERR_OK) fin(['ok' => false, 'error' => 'subida ' . ($f['error'] ?? 'sin archivo')], 400);
$ext = strtolower(pathinfo($f['name'], PATHINFO_EXTENSION));
$tipos = ['mp4' => 'video/mp4', 'mov' => 'video/quicktime', 'jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png'];
if (!isset($tipos[$ext])) fin(['ok' => false, 'error' => 'tipo de archivo no admitido'], 400);
$mime = function_exists('mime_content_type') ? mime_content_type($f['tmp_name']) : '';
if ($mime && strpos($mime, explode('/', $tipos[$ext])[0] . '/') !== 0) fin(['ok' => false, 'error' => 'el archivo no es lo que dice ser'], 400);
$n = bin2hex(random_bytes(12)) . '.' . ($ext === 'jpeg' ? 'jpg' : $ext);
if (!move_uploaded_file($f['tmp_name'], "$dir/$n")) fin(['ok' => false, 'error' => 'no se pudo guardar'], 500);
fin(['ok' => true, 'url' => '__CARPETA_SUBIDA__/v/' . $n, 'tam' => filesize("$dir/$n")]);
