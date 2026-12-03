<?php

namespace App\DataModel;

use Illuminate\Database\Query\Expression;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Database\Schema\ColumnDefinition;
use Illuminate\Validation\Rule;

// The column side of a field: the types a field may be created with, the column each makes, as Directus makes it, and
// the rules for what a request may say about a column.
final class Columns
{
    // API type to Laravel's column type. `float` is a double, `dateTime` has no time zone and `timestamp` has one.
    public const TYPES = [
        'string' => 'string', 'text' => 'text', 'integer' => 'integer', 'bigInteger' => 'bigInteger', 'decimal' => 'decimal',
        'float' => 'double', 'boolean' => 'boolean', 'date' => 'date', 'dateTime' => 'dateTime', 'timestamp' => 'timestampTz',
        'time' => 'time', 'json' => 'jsonb', 'uuid' => 'uuid',
    ];

    private const DATES = ['date', 'dateTime', 'timestamp', 'time'];

    private const NOW = ['now()', 'CURRENT_TIMESTAMP'];

    // A column definition, new or restated for a change (Laravel rewrites the whole column, so nullability and the
    // default must always be given). The default is a value of the field's type, or an Expression kept as it was read.
    public static function define(Blueprint $blueprint, string $field, string $type, array $schema, ?int $timePrecision = null): ColumnDefinition
    {
        $parameters = match ($type) {
            'string' => ['length' => $schema['max_length'] ?? 255],
            'decimal' => ['total' => $schema['numeric_precision'] ?? 10, 'places' => $schema['numeric_scale'] ?? 5],
            'dateTime', 'timestamp', 'time' => ['precision' => $timePrecision],
            default => [],
        };

        return $blueprint->addColumn(self::TYPES[$type], $field, $parameters)
            ->nullable($schema['is_nullable'] ?? true)
            ->default(self::default($type, $schema['default_value'] ?? null));
    }

    // Validation rules for the `schema` of a new field (`$prefix` ends in `schema.`), for its type and precision as sent.
    public static function rules(string $prefix, mixed $type, mixed $precision, mixed $maxLength): array
    {
        return [
            rtrim($prefix, '.') => ['sometimes', 'array:is_nullable,default_value,max_length,numeric_precision,numeric_scale,is_unique,is_indexed'],
            $prefix.'is_nullable' => ['boolean'],
            $prefix.'default_value' => self::defaultRules($type, $maxLength),
            $prefix.'max_length' => $type === 'string' ? ['integer', 'between:1,10485760'] : ['prohibited'],
            $prefix.'numeric_precision' => $type === 'decimal' ? ['integer', 'between:1,1000'] : ['prohibited'],
            $prefix.'numeric_scale' => $type === 'decimal' ? ['integer', 'between:0,'.(is_int($precision) ? $precision : 10)] : ['prohibited'],
            $prefix.'is_unique' => ['boolean'],
            $prefix.'is_indexed' => ['boolean'],
        ];
    }

    // A default must be a value of the field's type (and length), or the database's current time or a random UUID.
    public static function defaultRules(mixed $type, mixed $maxLength = null): array
    {
        $now = Rule::in(self::NOW);

        return ['nullable', ...match ($type) {
            'string' => ['string', 'max:'.(is_int($maxLength) ? $maxLength : 255)],
            'text' => ['string'],
            'integer' => ['integer', 'between:-2147483648,2147483647'],
            'bigInteger' => ['integer', 'between:-9223372036854775808,9223372036854775807'],
            'decimal', 'float' => ['numeric'],
            'boolean' => ['boolean'],
            'date' => [Rule::anyOf([['date_format:Y-m-d'], [$now]])],
            'dateTime', 'timestamp' => [Rule::anyOf([['string', 'date'], [$now]])],
            'time' => [Rule::anyOf([['date_format:H:i:s'], ['date_format:H:i'], [$now]])],
            'uuid' => [Rule::anyOf([['uuid'], [Rule::in(['gen_random_uuid()'])]])],
            default => [],
        }];
    }

    private static function default(string $type, mixed $value): mixed
    {
        return match (true) {
            $value === null, $value instanceof Expression => $value,
            in_array($type, self::DATES, true) && in_array($value, self::NOW, true) => new Expression('CURRENT_TIMESTAMP'),
            $type === 'uuid' && $value === 'gen_random_uuid()' => new Expression('gen_random_uuid()'),
            $type === 'json' => json_encode($value, JSON_THROW_ON_ERROR),
            $type === 'boolean' => filter_var($value, FILTER_VALIDATE_BOOLEAN),
            default => (string) $value,
        };
    }
}
