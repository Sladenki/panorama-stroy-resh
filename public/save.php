<?php

header('Content-Type: application/json; charset=utf-8');

$configFile = __DIR__ . '/save-config.php';
$config = is_file($configFile) ? require $configFile : ['key' => ''];
$key = is_array($config) ? (string) ($config['key'] ?? '') : '';
$configured = $key !== '';

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    echo json_encode(['ok' => true, 'configured' => $configured], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['ok' => false, 'error' => 'Нужен запрос POST.'], JSON_UNESCAPED_UNICODE);
    exit;
}

if (!$configured) {
    http_response_code(503);
    echo json_encode(['ok' => false, 'error' => 'На хостинге не задан пароль записи. Его один раз вписывают в save-config.php.'], JSON_UNESCAPED_UNICODE);
    exit;
}

$given = (string) ($_POST['key'] ?? ($_SERVER['HTTP_X_SAVE_KEY'] ?? ''));
if (!hash_equals($key, $given)) {
    http_response_code(403);
    echo json_encode(['ok' => false, 'error' => 'Пароль записи не подошёл.'], JSON_UNESCAPED_UNICODE);
    exit;
}

if (($_POST['action'] ?? '') === 'check') {
    echo json_encode(['ok' => true], JSON_UNESCAPED_UNICODE);
    exit;
}

function deny(string $message, int $status = 400): void
{
    http_response_code($status);
    echo json_encode(['ok' => false, 'error' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

function normalizeRelative(string $relative): string
{
    $relative = str_replace('\\', '/', $relative);
    if (str_contains($relative, '%')) {
        $relative = rawurldecode($relative);
        $relative = str_replace('\\', '/', $relative);
    }
    return '/' . ltrim($relative, '/');
}

function allowedRelative(string $relative): bool
{
    if ($relative === '/data/index.json') {
        return true;
    }
    foreach (['/data/spaces/', '/panoramas/', '/images/', '/plans/', '/documents/'] as $prefix) {
        if (str_starts_with($relative, $prefix)) {
            return true;
        }
    }
    return false;
}

function insideRoot(string $rootReal, string $path): bool
{
    $root = rtrim(str_replace('\\', '/', $rootReal), '/');
    $normalized = rtrim(str_replace('\\', '/', $path), '/');
    return $normalized === $root || str_starts_with($normalized . '/', $root . '/');
}

function repairDirectory(string $path): void
{
    if (!is_dir($path)) {
        @chmod($path, 0755);
    }
    if (!is_dir($path)) {
        return;
    }
    $perms = @fileperms($path);
    if ($perms === false || (($perms & 0700) !== 0700)) {
        @chmod($path, 0755);
    }
}

function ensureDirectory(string $rootReal, string $directory): string|false
{
    $root = rtrim(str_replace('\\', '/', $rootReal), '/');
    $normalized = rtrim(str_replace('\\', '/', $directory), '/');
    if (!insideRoot($rootReal, $normalized)) {
        return false;
    }
    $relative = substr($normalized, strlen($root));
    $current = $root;
    $parts = array_values(array_filter(explode('/', trim((string) $relative, '/')), static fn(string $part): bool => $part !== ''));
    foreach ($parts as $part) {
        if ($part === '.' || $part === '..') {
            return false;
        }
        $current .= '/' . $part;
        $fs = str_replace('/', DIRECTORY_SEPARATOR, $current);
        repairDirectory($fs);
        if (!is_dir($fs) && !mkdir($fs, 0755) && !is_dir($fs)) {
            repairDirectory($fs);
            if (!is_dir($fs)) {
                return false;
            }
        }
        repairDirectory($fs);
        $real = realpath($fs);
        if ($real !== false && !insideRoot($rootReal, $real)) {
            return false;
        }
    }
    $real = realpath(str_replace('/', DIRECTORY_SEPARATOR, $current));
    if ($real !== false) {
        return insideRoot($rootReal, $real) ? $real : false;
    }
    return insideRoot($rootReal, $current) ? str_replace('/', DIRECTORY_SEPARATOR, $current) : false;
}

function writePath(string $root, string $relative): string|false
{
    $relative = normalizeRelative($relative);
    if ($relative === '/' || str_contains($relative, '..') || str_contains($relative, '//') || str_contains($relative, "\0")) {
        return false;
    }
    if (!allowedRelative($relative)) {
        return false;
    }
    $isJson = $relative === '/data/index.json' || str_starts_with($relative, '/data/spaces/');
    if ($isJson && !str_ends_with(strtolower($relative), '.json')) {
        return false;
    }
    if (!$isJson && !preg_match('/\.(jpe?g|png|webp|gif|pdf)$/i', $relative)) {
        return false;
    }
    $rootReal = realpath($root);
    if ($rootReal === false) {
        return false;
    }
    $target = rtrim(str_replace('\\', '/', $rootReal), '/') . $relative;
    $targetFs = str_replace('/', DIRECTORY_SEPARATOR, $target);
    $parent = dirname($targetFs);
    $parentReady = ensureDirectory($rootReal, $parent);
    if ($parentReady === false) {
        return false;
    }
    return $parentReady . DIRECTORY_SEPARATOR . basename($targetFs);
}

function putFile(string $path, string $contents): bool
{
    $temporary = $path . '.tmp';
    if (file_put_contents($temporary, $contents) === false) {
        return false;
    }
    return rename($temporary, $path);
}

$projects = json_decode((string) ($_POST['projects'] ?? ''), true);
$index = json_decode((string) ($_POST['index'] ?? ''), true);
if (!is_array($projects) || !is_array($index)) {
    deny('В запросе нет данных объекта.');
}

$lockPath = __DIR__ . '/data/.save-lock';
$stampPath = __DIR__ . '/data/.save-stamp';
if (!is_dir(__DIR__ . '/data') && !mkdir(__DIR__ . '/data', 0775, true) && !is_dir(__DIR__ . '/data')) {
    deny('Не удалось открыть запись на хостинге.');
}
$lock = fopen($lockPath, 'c');
if ($lock === false) {
    deny('Не удалось открыть запись на хостинге.');
}
flock($lock, LOCK_EX);
$stamp = (int) ($_POST['stamp'] ?? 0);
$previous = is_file($stampPath) ? (int) file_get_contents($stampPath) : 0;
if ($stamp !== 0 && $stamp < $previous) {
    flock($lock, LOCK_UN);
    fclose($lock);
    http_response_code(409);
    echo json_encode(['ok' => false, 'stale' => true, 'error' => 'На сайт уже записана более новая версия.'], JSON_UNESCAPED_UNICODE);
    exit;
}

$count = (int) ($_POST['fileCount'] ?? 0);
if ($count > 120) {
    deny('Слишком много файлов за один раз.');
}
for ($i = 0; $i < $count; $i++) {
    $relative = (string) ($_POST['path_' . $i] ?? '');
    $upload = $_FILES['file_' . $i] ?? null;
    if (!is_array($upload)) {
        deny('Не пришёл файл ' . $relative);
    }
    if (($upload['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
        deny('Хостинг не принял файл. Часто это лимит размера панорамы в настройках PHP.');
    }
    $target = writePath(__DIR__, $relative);
    if ($target === false) {
        deny('Не удалось сохранить файл по пути: ' . normalizeRelative($relative));
    }
    if (!move_uploaded_file((string) $upload['tmp_name'], $target)) {
        deny('Не удалось положить файл на хостинг: ' . $relative);
    }
}

$projectList = [];
foreach ($projects as $project) {
    if (!is_array($project)) {
        deny('Объект повреждён.');
    }
    $id = (string) ($project['id'] ?? '');
    if (!preg_match('/^[a-z0-9-]{1,64}$/', $id) || !isset($project['title'], $project['rooms']) || !is_array($project['rooms'])) {
        deny('У объекта нет корректного идентификатора, названия или списка помещений.');
    }
    $target = writePath(__DIR__, '/data/spaces/' . $id . '.json');
    if ($target === false || !putFile($target, json_encode($project, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT))) {
        deny('Не удалось записать JSON объекта. Проверьте права папки data на хостинге.');
    }
    $projectList[] = ['id' => $id, 'file' => '/data/spaces/' . $id . '.json'];
}

$index['projects'] = $projectList;
$indexTarget = writePath(__DIR__, '/data/index.json');
if ($indexTarget === false || !putFile($indexTarget, json_encode($index, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT))) {
    deny('Не удалось записать список объектов.');
}

file_put_contents($stampPath, (string) max($stamp, $previous));
flock($lock, LOCK_UN);
fclose($lock);

echo json_encode(['ok' => true], JSON_UNESCAPED_UNICODE);
