<?php
declare(strict_types=1);

final class Database
{
    private static ?PDO $pdo = null;

    public static function driver(): string
    {
        return strtolower((string) Config::get('DB_DRIVER', 'mysql'));
    }

    public static function connection(): PDO
    {
        if (self::$pdo !== null) {
            return self::$pdo;
        }

        $options = [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ];

        if (self::driver() === 'sqlite') {
            $root = dirname(__DIR__, 2);
            $dbPath = Config::get('DB_SQLITE_PATH', $root . DIRECTORY_SEPARATOR . 'storage' . DIRECTORY_SEPARATOR . 'ai_office.sqlite');
            $dir = dirname($dbPath);
            if (!is_dir($dir)) {
                @mkdir($dir, 0750, true);
            }
            $isNew = !is_file($dbPath);
            self::$pdo = new PDO('sqlite:' . $dbPath, null, null, $options);
            self::$pdo->exec('PRAGMA foreign_keys = ON');

            // Register NOW() compatibility for queries shared with MySQL
            // PHP 8.5+: gunakan Pdo\Sqlite::createFunction jika tersedia
            if (self::$pdo instanceof \Pdo\Sqlite) {
                self::$pdo->createFunction('NOW', fn(): string => date('Y-m-d H:i:s'), 0);
            } elseif (method_exists(self::$pdo, 'sqliteCreateFunction')) {
                @self::$pdo->sqliteCreateFunction('NOW', fn(): string => date('Y-m-d H:i:s'), 0);
            }

            if ($isNew || !self::sqliteTableExists(self::$pdo, 'users')) {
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

        $host = Config::get('DB_HOST', '127.0.0.1');
        $port = Config::get('DB_PORT', '3306');
        $name = Config::get('DB_NAME', 'ai_office');
        $user = Config::get('DB_USER', 'root');
        $pass = Config::get('DB_PASS', '');

        $dsn = sprintf('mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4', $host, $port, $name);
        self::$pdo = new PDO($dsn, (string) $user, (string) $pass, $options);
        return self::$pdo;
    }

    private static function sqliteTableExists(PDO $pdo, string $table): bool
    {
        $stmt = $pdo->prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?");
        $stmt->execute([$table]);
        return (bool) $stmt->fetchColumn();
    }
}
