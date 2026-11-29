<?php

namespace App;

class DataToolPayload
{
    // Only rename structural keys. Values, match keys, and relation field names belong to the user.
    private static function rename(object $object, array $keys): object
    {
        $copy = clone $object;
        foreach ($keys as $from => $to) {
            if (property_exists($object, $from)) {
                $copy->$to = $object->$from;
                unset($copy->$from);
            }
        }
        return $copy;
    }

    public static function arguments(string $name, object $args): object
    {
        $args = self::rename($args, [
            'table_key' => $name === 'create_table' ? 'key' : 'type',
            'field_key' => 'key', 'field_keys' => 'keys', 'values' => 'properties',
            'entry_id' => 'entity_id', 'from_entry_id' => 'from_entity_id', 'to_entry_id' => 'to_entity_id',
        ]);
        if (is_object($args->settings ?? null)) {
            abort_if(property_exists($args->settings, 'target_type'), 422, 'Use settings.target_table_key.');
            $args->settings = self::rename($args->settings, ['target_table_key' => 'target_type']);
        }
        if ($name === 'query_entries' && is_object($args->related ?? null)) {
            abort_if(property_exists($args->related, 'entity_id'), 422, 'Use related.entry_id.');
            $args->related = self::rename($args->related, ['entry_id' => 'entity_id']);
        }
        if (is_array($args->comparisons ?? null)) {
            foreach ($args->comparisons as $index => $comparison) {
                if (is_object($comparison)) {
                    abort_if(property_exists($comparison, 'field'), 422, 'Use comparisons[].field_key.');
                    $args->comparisons[$index] = self::rename($comparison, ['field_key' => 'field']);
                }
            }
        }
        return $args;
    }

    private static function field(object $row): object
    {
        $field = self::rename($row, ['type' => 'table_key', 'key' => 'field_key']);
        $field->settings = self::rename($field->settings, ['target_type' => 'target_table_key']);
        return $field;
    }

    private static function table(object $row): object
    {
        $table = self::rename($row, ['key' => 'table_key']);
        if (isset($table->fields)) {
            $table->fields = collect($table->fields)->map(self::field(...))->values()->all();
        }
        return $table;
    }

    private static function entry(object $row): object
    {
        return self::rename($row, ['type' => 'table_key', 'properties' => 'values']);
    }

    private static function relation(object $row): object
    {
        return self::rename($row, ['from_entity_id' => 'from_entry_id', 'to_entity_id' => 'to_entry_id', 'properties' => 'values']);
    }

    public static function result(string $name, mixed $result): mixed
    {
        return match ($name) {
            'list_tables' => collect($result)->map(self::table(...))->values()->all(),
            'get_table', 'create_table', 'update_table' => self::table($result),
            'create_field', 'update_field' => self::field($result),
            'reorder_fields' => collect($result)->map(self::field(...))->values()->all(),
            'get_entry', 'create_entry', 'update_entry', 'restore_entry' => self::entry($result),
            'upsert_entry' => ['outcome' => $result['outcome'], 'entry' => self::entry($result['entity'])],
            'create_relation', 'get_relation', 'update_relation' => self::relation($result),
            'query_entries', 'list_relations' => ['data' => collect($result['data'])
                ->map($name === 'query_entries' ? self::entry(...) : self::relation(...))->values()->all()] + $result,
            default => $result,
        };
    }
}
