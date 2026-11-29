<?php
declare(strict_types=1);

final class Database
{
    private static ?PDO $pdo = null;

    public static function connection(): PDO
    {
        if (self::$pdo !== null) {
            return self::$pdo;
        }

        $root = dirname(__DIR__, 2);
        $defaultPath = $root . DIRECTORY_SEPARATOR . 'storage' . DIRECTORY_SEPARATOR . 'ai_office.sqlite';
        $dbPath = Config::get('DB_SQLITE_PATH', $defaultPath);
        if ($dbPath !== '' && !preg_match('/^(?:[A-Za-z]:[\\\\\/]|[\\\\\/])/', $dbPath)) {
            $dbPath = $root . DIRECTORY_SEPARATOR . ltrim($dbPath, '\\/');
        }

        $dir = dirname($dbPath);
        if (!is_dir($dir)) {
            @mkdir($dir, 0750, true);
        }

        $isNew = !is_file($dbPath);
        self::$pdo = new PDO('sqlite:' . $dbPath, null, null, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
        self::$pdo->exec('PRAGMA foreign_keys = ON');

        if ($isNew || !self::tableExists(self::$pdo, 'users')) {
            $schemaFile = $root . DIRECTORY_SEPARATOR . 'database' . DIRECTORY_SEPARATOR . 'schema_sqlite.sql';
            if (is_file($schemaFile)) {
                $sql = file_get_contents($schemaFile);
                if ($sql !== false) {
                    self::$pdo->exec($sql);
                }
            }
        }

        return self::$pdo;
    }

    private static function tableExists(PDO $pdo, string $table): bool
    {
        $stmt = $pdo->prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?");
        $stmt->execute([$table]);
        return (bool) $stmt->fetchColumn();
    }
}
