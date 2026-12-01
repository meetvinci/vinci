<?php

namespace App;

use Illuminate\Database\Query\Builder;
use Illuminate\Database\QueryException;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class EntryStorage
{
    private static function identifier(string $key): string
    {
        if (! preg_match('/^[a-z][a-z0-9_]{0,63}$/D', $key)) {
            throw new \InvalidArgumentException('Invalid entry storage key');
        }

        return strlen($key) <= 63 ? $key : '_'.substr(hash('sha256', $key), 0, 62);
    }

    public static function table(string $tableKey): string
    {
        return 'data.'.self::identifier($tableKey);
    }

    public static function column(string $key): string
    {
        // These names are occupied by Vinci or PostgreSQL. API keys cannot start with an underscore.
        if (in_array($key, ['entry_id', 'table_key', 'api_format', 'tableoid', 'xmin', 'cmin', 'xmax', 'cmax', 'ctid'], true)) {
            return '_'.$key;
        }

        return self::identifier($key);
    }

    public static function sqlTable(string $tableKey): string
    {
        return DB::connection()->getQueryGrammar()->wrapTable(self::table($tableKey));
    }

    public static function create(string $tableKey): void
    {
        $table = self::sqlTable($tableKey);
        $primary = '_pk_'.substr(hash('sha256', $tableKey), 0, 58);
        DB::statement("CREATE TABLE $table (
            entry_id bigint CONSTRAINT $primary PRIMARY KEY,
            table_key varchar(64) GENERATED ALWAYS AS ('$tableKey'::varchar) STORED,
            api_format jsonb NOT NULL DEFAULT '{}',
            FOREIGN KEY (entry_id, table_key) REFERENCES entries(id, table_key) ON DELETE CASCADE)");
    }

    // PostgreSQL timestamps lose their input spelling and a NULL column cannot distinguish omitted from explicit null.
    // api_format keeps only that wire information. A changed native timestamp always wins over a stale spelling.
    private static function jsonValue(object $field): string
    {
        $column = 'd."'.self::column($field->field_key).'"';
        $format = "d.api_format -> '$field->field_key'";
        $value = "to_jsonb($column)";
        if ($field->kind === 'datetime') {
            $value = "CASE WHEN (d.api_format ->> '$field->field_key')::timestamptz = $column THEN $format ELSE $value END";
        }

        return "CASE WHEN $column IS NOT NULL THEN $value WHEN $format = 'null'::jsonb THEN 'null'::jsonb END";
    }

    public static function rows(string $tableKey, Collection $fields): Builder
    {
        $query = DB::table('entries as e')->join(self::table($tableKey).' as d', 'd.entry_id', '=', 'e.id')
            ->where('e.table_key', $tableKey)->select('e.id', 'e.table_key', 'e.name', 'e.deleted_at');
        $pairs = [];
        foreach ($fields->where('kind', '!=', 'relation') as $field) {
            $pairs[] = "('$field->field_key', ".self::jsonValue($field).')';
        }
        if (! $pairs) {
            return $query->addSelect('e.values');
        }
        // Filtering SQL NULL here retains explicit JSON null and omits absent fields.
        $values = implode(', ', $pairs);

        return $query->selectRaw("e.values || COALESCE((SELECT jsonb_object_agg(k, v)
            FROM (VALUES $values) AS p(k, v) WHERE v IS NOT NULL), '{}'::jsonb) AS values");
    }

    public static function filter(Builder $query, object $field, mixed $value): void
    {
        $native = match ($field->kind) {
            'text', 'url', 'select' => is_string($value),
            'boolean' => is_bool($value),
            'number' => is_float($value) || is_int($value),
            default => false,
        };
        if ($native) {
            $parameter = $field->kind === 'number' ? json_encode($value, JSON_THROW_ON_ERROR) : $value;
            $query->where('d.'.self::column($field->field_key), '=', $parameter);
        } else {
            // Preserve exact JSON semantics for dates with offsets, missing values, and heterogeneous inputs.
            $query->whereRaw('('.self::jsonValue($field).') = ?::jsonb', [json_encode($value, JSON_THROW_ON_ERROR)]);
        }
    }

    public static function sort(Builder $query, object $field, string $order): void
    {
        $column = 'd."'.self::column($field->field_key).'"';
        if ($field->kind === 'multi_select') {
            // The API compares JSON arrays by length first, unlike SQL arrays.
            $query->orderByRaw('('.self::jsonValue($field).") $order NULLS LAST");
        } elseif ($field->kind === 'datetime' || $field->required) {
            $query->orderByRaw("$column $order NULLS LAST");
        } else {
            // A JSON null precedes scalar values in ascending order. Missing keys sort last in either direction.
            $explicitNull = "($column IS NULL AND jsonb_exists(d.api_format, '$field->field_key'))";
            if ($order === 'asc') {
                $query->orderByRaw("$explicitNull DESC");
            }
            $query->orderByRaw("$column $order NULLS LAST");
            if ($order === 'desc') {
                $query->orderByRaw("$explicitNull DESC");
            }
        }
    }

    public static function promote(object $field): void
    {
        $table = self::sqlTable($field->table_key);
        $column = '"'.self::column($field->field_key).'"';
        $kind = match ($field->kind) {
            'text', 'select', 'url' => 'text', 'boolean' => 'boolean', 'number' => 'numeric',
            'date' => 'date', 'datetime' => 'timestamptz', 'multi_select' => 'text[]',
        };
        try {
            DB::statement("ALTER TABLE $table ADD COLUMN $column $kind");
        } catch (QueryException $error) {
            if ($error->getCode() === '54011') {
                abort(422, "PostgreSQL has no remaining column slots for table {$field->table_key}. Dropped columns also consume slots.");
            }
            throw $error;
        }
        DB::statement("UPDATE $table d SET $column = v.$column,
            api_format = CASE WHEN e.values->? = 'null'::jsonb OR ? = 'datetime'
                THEN d.api_format || jsonb_build_object(?::text, e.values->?) ELSE d.api_format END
            FROM entries e CROSS JOIN LATERAL jsonb_populate_record(NULL::$table, jsonb_build_object(?::text, e.values->?)) v
            WHERE d.entry_id = e.id AND e.table_key = ? AND jsonb_exists(e.values, ?)",
            [$field->field_key, $field->kind, $field->field_key, $field->field_key, self::column($field->field_key), $field->field_key, $field->table_key, $field->field_key]);
        DB::update('UPDATE entries SET values = values - ?::text WHERE table_key = ? AND jsonb_exists(values, ?)',
            [$field->field_key, $field->table_key, $field->field_key]);
    }

    public static function required(object $field): void
    {
        $table = self::sqlTable($field->table_key);
        $column = '"'.self::column($field->field_key).'"';
        $action = $field->required ? 'SET' : 'DROP';
        DB::statement("ALTER TABLE $table ALTER COLUMN $column $action NOT NULL");
    }

    public static function demote(object $field): void
    {
        $table = self::sqlTable($field->table_key);
        $column = '"'.self::column($field->field_key).'"';
        $value = self::jsonValue($field);
        DB::update("UPDATE entries e SET values = e.values || jsonb_build_object(?::text, $value)
            FROM $table d WHERE e.id = d.entry_id AND ($value) IS NOT NULL", [$field->field_key]);
        DB::update("UPDATE $table SET api_format = api_format - ?::text WHERE jsonb_exists(api_format, ?)", [$field->field_key, $field->field_key]);
        DB::statement("ALTER TABLE $table DROP COLUMN $column");
    }

    public static function write(string $tableKey, int $id, Collection $fields, object $patch, bool $create): void
    {
        $table = self::sqlTable($tableKey);
        $values = [];
        $format = [];
        $keys = [];
        foreach ($fields->where('kind', '!=', 'relation') as $field) {
            if (! $create && ! property_exists($patch, $field->field_key)) {
                continue;
            }
            $value = $patch->{$field->field_key} ?? null;
            Fields::checkValue($field, $value);
            if (property_exists($patch, $field->field_key)) {
                $values[self::column($field->field_key)] = $value;
                $keys[] = $field->field_key;
                if ($value === null || $field->kind === 'datetime') {
                    $format[$field->field_key] = $value;
                }
                unset($patch->{$field->field_key});
            }
        }
        $columns = array_map(fn ($key) => '"'.$key.'"', array_keys($values));
        $values['api_format'] = (object) $format;
        $json = json_encode($values, JSON_THROW_ON_ERROR);
        $source = "jsonb_populate_record(NULL::$table, ?::jsonb) v";
        if ($create) {
            $names = implode(', ', [...$columns, 'api_format']);
            DB::insert("INSERT INTO $table (entry_id, $names) SELECT ?, $names FROM $source", [$id, $json]);
        } elseif ($columns) {
            $assign = array_map(fn ($col) => "$col = v.$col", $columns);
            $assign[] = 'api_format = (d.api_format - ARRAY(SELECT jsonb_array_elements_text(?::jsonb))) || v.api_format';
            DB::update("UPDATE $table d SET ".implode(', ', $assign)." FROM $source WHERE d.entry_id = ?",
                [json_encode($keys, JSON_THROW_ON_ERROR), $json, $id]);
        }
    }
}
