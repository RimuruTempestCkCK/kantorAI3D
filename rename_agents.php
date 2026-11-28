<?php
require_once 'app/config/config.php';
Config::load('.env');
require_once 'app/Core/Database.php';
$pdo = Database::connection();

// Update nama & role_title — hapus "AI " dari semua
$updates = [
    [1, 'Roni Manager',  'Manager'],
    [2, 'Dimas',         'Programmer'],
    [3, 'Sari',          'Designer'],
    [4, 'Mei Mei',       'Researcher'],
    [5, 'Tio',           'Marketing Strategist'],
    [6, 'Raka',          'Technical Writer'],
    [7, 'Bima',          'QA Engineer'],
];

$stmt = $pdo->prepare('UPDATE ai_employees SET name = ?, role_title = ? WHERE id = ?');
foreach ($updates as [$id, $name, $role]) {
    $stmt->execute([$name, $role, $id]);
    echo "Updated [$id] $name - $role\n";
}

// Update app_settings office_name
$pdo->prepare("UPDATE app_settings SET setting_value = 'Kantor — Studio Roni' WHERE setting_key = 'office_name'")->execute();
echo "Updated office_name\n";

echo "Done!\n";
