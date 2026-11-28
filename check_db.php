<?php
require_once 'app/config/config.php';
Config::load('.env');
require_once 'app/Core/Database.php';
$pdo = Database::connection();
$stmt = $pdo->query('SELECT id, name, role_title, is_active FROM ai_employees');
$rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
echo 'Jumlah employee: ' . count($rows) . PHP_EOL;
foreach ($rows as $r) {
    echo "  [{$r['id']}] {$r['name']} - {$r['role_title']} (active={$r['is_active']})" . PHP_EOL;
}
