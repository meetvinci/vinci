<?php

namespace App\DataModel;

// Application tables the data model exposes, declared here rather than made through it: each maps an API key to an
// existing table, with the columns shown and whether entries may be written. Their keys are reserved, and they refuse
// every structure change; their metadata (icon, names, order) may still be set.
final class DeclaredTables
{
    /** @var array<string, array{table: string, columns: list<string>, writable: bool}> */
    public const TABLES = [
        // Only `id` and `name`: an email would show every user's address to every user and bot.
        'users' => ['table' => 'users', 'columns' => ['id', 'name'], 'writable' => false],
    ];

    /** @return array{table: string, columns: list<string>, writable: bool}|null */
    public static function find(string $key): ?array
    {
        return self::TABLES[$key] ?? null;
    }

    // The API key of a declared table, from its table name.
    public static function key(string $table): ?string
    {
        foreach (self::TABLES as $key => $declared) {
            if ($declared['table'] === $table) {
                return $key;
            }
        }

        return null;
    }
}
