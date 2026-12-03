<?php

namespace App\DataModel;

use Closure;
use Illuminate\Validation\Rule;
use InvalidArgumentException;

// The one place that says what a table or field key may be and builds the physical names that reach SQL from them:
// a data model table is `_<key>` in `public`, and constraint and index names fit PostgreSQL's 63 bytes. Every name
// built here comes from a key that passed these rules; Laravel's grammar quotes it.
final class Names
{
    // A table's physical name is `_` + its key, within PostgreSQL's 63 bytes.
    public const TABLE_LENGTH = 62;

    public const TABLE = '/^[a-z][a-z0-9_]{0,'.(self::TABLE_LENGTH - 1).'}$/D';

    public const FIELD_LENGTH = 63;

    public const FIELD = '/^[a-z][a-z0-9_]{0,'.(self::FIELD_LENGTH - 1).'}$/D';

    // PostgreSQL's own columns of every table: a column may not take their names.
    public const SYSTEM_COLUMNS = ['tableoid', 'xmin', 'cmin', 'xmax', 'cmax', 'ctid'];

    private const MAX_BYTES = 63;

    public static function tableRules(): array
    {
        return ['string', self::format(self::TABLE, 'A table', self::TABLE_LENGTH), Rule::notIn(array_keys(DeclaredTables::TABLES))];
    }

    public static function fieldRules(): array
    {
        return ['string', self::format(self::FIELD, 'A field', self::FIELD_LENGTH), Rule::notIn(self::SYSTEM_COLUMNS)];
    }

    // A refused key's message says the rule, so a person or a model can correct the key from it.
    private static function format(string $pattern, string $what, int $length): Closure
    {
        return function (string $attribute, mixed $value, Closure $fail) use ($pattern, $what, $length) {
            if (is_string($value) && preg_match($pattern, $value) !== 1) {
                $fail("$what key starts with a lowercase letter, then only lowercase letters, digits and underscores, $length characters at most.");
            }
        };
    }

    public static function isField(string $key): bool
    {
        return preg_match(self::FIELD, $key) === 1 && ! in_array($key, self::SYSTEM_COLUMNS, true);
    }

    // The table an API key names: a declared table's own, else `_` + key.
    public static function physical(string $key): string
    {
        if ($declared = DeclaredTables::find($key)) {
            return $declared['table'];
        }

        if (preg_match(self::TABLE, $key) !== 1) {
            throw new InvalidArgumentException('Not a table key.');
        }

        return '_'.$key;
    }

    // The API key of a `_<key>` table, or null for any other table name.
    public static function key(string $physical): ?string
    {
        $key = substr($physical, 1);

        return str_starts_with($physical, '_') && preg_match(self::TABLE, $key) === 1 && DeclaredTables::find($key) === null ? $key : null;
    }

    // `<table>_<fields>_<type>`, as Directus and Laravel name them; a longer one is cut and ends in a hash of the whole.
    public static function constraint(string $physical, array $fields, string $type): string
    {
        foreach ($fields as $field) {
            if (! self::isField($field)) {
                throw new InvalidArgumentException('Not a field key.');
            }
        }

        $name = $physical.'_'.implode('_', $fields).'_'.$type;
        if (strlen($name) <= self::MAX_BYTES) {
            return $name;
        }

        $suffix = '__'.hash('xxh32', $name).'_'.$type;

        return substr($name, 0, self::MAX_BYTES - strlen($suffix)).$suffix;
    }
}
