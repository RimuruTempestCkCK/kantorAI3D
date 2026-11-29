<?php
declare(strict_types=1);

final class Auth
{
    public static function requireAuth(): array
    {
        return [
            'id'           => 1,
            'name'         => 'Andre (Owner)',
            'email'        => 'admin@aioffice.local',
            'role'         => 'owner',
            'avatar_color' => '#f5b94a',
            'is_active'    => 1,
        ];
    }
}
