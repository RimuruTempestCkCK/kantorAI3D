<?php
declare(strict_types=1);

final class Validator
{
    public static function requireString(array $data, string $field, int $min = 1, int $max = 5000): string
    {
        $val = isset($data[$field]) ? trim((string) $data[$field]) : '';
        if (mb_strlen($val) < $min) {
            Response::error("Field '{$field}' wajib diisi (minimal {$min} karakter).", 422);
        }
        if (mb_strlen($val) > $max) {
            Response::error("Field '{$field}' maksimal {$max} karakter.", 422);
        }
        return $val;
    }

    public static function optionalString(array $data, string $field, int $max = 20000): ?string
    {
        if (!isset($data[$field]) || $data[$field] === null) {
            return null;
        }
        $val = trim((string) $data[$field]);
        if ($val === '') {
            return null;
        }
        if (mb_strlen($val) > $max) {
            Response::error("Field '{$field}' maksimal {$max} karakter.", 422);
        }
        return $val;
    }

    public static function enum(string $value, array $allowed, string $field): string
    {
        if (!in_array($value, $allowed, true)) {
            Response::error("Nilai '{$field}' tidak valid.", 422);
        }
        return $value;
    }
}
