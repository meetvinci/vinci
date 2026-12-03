<?php

namespace App\DataModel;

use Illuminate\Database\Schema\Blueprint;
use Illuminate\Validation\Rule;

// A new field as a request describes it, `{field, type, schema?, meta?}`: its rules, its column with the unique
// constraint or index it asks for, and its metadata row. Adding fields to a table and creating a table both use it.
final class NewFields
{
    /** @param array<string, mixed> $input the definition as sent, for the rules that depend on its type */
    public static function rules(string $prefix, array $input): array
    {
        $type = $input['type'] ?? null;

        return [
            $prefix.'field' => ['required', ...Names::fieldRules()],
            $prefix.'type' => ['required', 'string', Rule::in(array_keys(Columns::TYPES))],
            ...Columns::rules($prefix.'schema.', $type, $input['schema']['numeric_precision'] ?? null, $input['schema']['max_length'] ?? null),
            ...Metadata::fieldRules($prefix.'meta.', $type),
        ];
    }

    public static function add(Blueprint $blueprint, string $physical, array $definition): void
    {
        $field = $definition['field'];
        $schema = $definition['schema'] ?? [];
        Columns::define($blueprint, $field, $definition['type'], $schema);
        if ($schema['is_unique'] ?? false) {
            $blueprint->unique([$field], Names::constraint($physical, [$field], 'unique'));
        }
        if ($schema['is_indexed'] ?? false) {
            $blueprint->index([$field], Names::constraint($physical, [$field], 'index'));
        }
    }

    public static function saveMeta(string $table, array $definition, int $sort): void
    {
        Metadata::saveField($table, $definition['field'], ['special' => Metadata::special($definition['type']), 'sort' => $sort, ...$definition['meta'] ?? []]);
    }
}
