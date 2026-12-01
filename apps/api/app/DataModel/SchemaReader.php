<?php

namespace App\DataModel;

use Illuminate\Support\Facades\DB;

// Reads the data model from PostgreSQL's catalog and the three metadata tables, as Directus's get-schema does: three
// catalog queries (columns, single-column indexes, single-column foreign keys) for every table at once, then the
// metadata rows over them. Laravel's Schema introspection asks one table at a time, so the catalog is read here.
// Built once per request (the reader is scoped) and read again after a structure change.
class SchemaReader
{
    private const TYPES = [
        'character varying' => 'string', 'character' => 'string', 'text' => 'text', 'citext' => 'text',
        'smallint' => 'integer', 'integer' => 'integer', 'bigint' => 'bigInteger', 'numeric' => 'decimal',
        'real' => 'float', 'double precision' => 'float', 'boolean' => 'boolean', 'date' => 'date',
        'timestamp without time zone' => 'dateTime', 'timestamp with time zone' => 'timestamp',
        'time without time zone' => 'time', 'time with time zone' => 'time', 'json' => 'json', 'jsonb' => 'json', 'uuid' => 'uuid',
    ];

    private const ACTIONS = ['a' => 'NO ACTION', 'r' => 'RESTRICT', 'c' => 'CASCADE', 'n' => 'SET NULL', 'd' => 'SET DEFAULT'];

    private const JSON_META = ['translations', 'special', 'options', 'display_options'];

    private ?Overview $overview = null;

    public function overview(): Overview
    {
        return $this->overview ??= $this->read();
    }

    // After a structure change: the next overview() reads the catalog again.
    public function forget(): void
    {
        $this->overview = null;
    }

    private function read(): Overview
    {
        $declared = array_column(DeclaredTables::TABLES, 'table');
        // The data model's tables: `_*` and the declared ones, base tables in `public`.
        $where = "n.nspname = 'public' AND c.relkind = 'r' AND (c.relname LIKE '\\_%' OR c.relname IN (".implode(',', array_fill(0, count($declared), '?')).'))';

        $columns = DB::select("SELECT c.relname AS table_name, a.attname AS name, a.atttypid::regtype::text AS data_type,
                NOT a.attnotnull AS is_nullable, pg_get_expr(d.adbin, d.adrelid) AS default_value,
                a.attidentity <> '' AS is_identity, a.attgenerated <> '' AS is_generated,
                CASE WHEN a.atttypid IN (1042, 1043) AND a.atttypmod > 0 THEN a.atttypmod - 4 END AS max_length,
                CASE a.atttypid WHEN 21 THEN 16 WHEN 23 THEN 32 WHEN 20 THEN 64 WHEN 700 THEN 24 WHEN 701 THEN 53
                    WHEN 1700 THEN CASE WHEN a.atttypmod > 0 THEN ((a.atttypmod - 4) >> 16) & 65535 END END AS numeric_precision,
                CASE WHEN a.atttypid IN (21, 23, 20) THEN 0
                    WHEN a.atttypid = 1700 AND a.atttypmod > 0 THEN (a.atttypmod - 4) & 65535 END AS numeric_scale,
                CASE WHEN a.atttypid IN (1083, 1114, 1184, 1266) AND a.atttypmod >= 0 THEN a.atttypmod END AS time_precision
            FROM pg_attribute a
            JOIN pg_class c ON c.oid = a.attrelid
            JOIN pg_namespace n ON n.oid = c.relnamespace
            LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
            WHERE $where AND a.attnum > 0 AND NOT a.attisdropped
            ORDER BY c.relname, a.attnum", $declared);

        // Indexes on one column, without an expression or a condition: the primary key, unique and plain ones.
        $indexes = DB::select("SELECT c.relname AS table_name, a.attname AS column_name, ic.relname AS name,
                i.indisprimary AS is_primary, i.indisunique AS is_unique,
                EXISTS (SELECT 1 FROM pg_constraint k WHERE k.conindid = i.indexrelid AND k.contype IN ('p', 'u')) AS is_constraint
            FROM pg_index i
            JOIN pg_class c ON c.oid = i.indrelid
            JOIN pg_namespace n ON n.oid = c.relnamespace
            JOIN pg_class ic ON ic.oid = i.indexrelid
            JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = i.indkey[0]
            WHERE $where AND i.indnatts = 1 AND i.indexprs IS NULL AND i.indpred IS NULL", $declared);

        $foreignKeys = DB::select("SELECT c.relname AS table_name, a.attname AS column_name, k.conname AS name,
                fc.relname AS foreign_table, fa.attname AS foreign_column, k.confupdtype AS on_update, k.confdeltype AS on_delete
            FROM pg_constraint k
            JOIN pg_class c ON c.oid = k.conrelid
            JOIN pg_namespace n ON n.oid = c.relnamespace
            JOIN pg_class fc ON fc.oid = k.confrelid
            JOIN pg_namespace fn ON fn.oid = fc.relnamespace AND fn.nspname = 'public'
            JOIN pg_attribute a ON a.attrelid = k.conrelid AND a.attnum = k.conkey[1]
            JOIN pg_attribute fa ON fa.attrelid = k.confrelid AND fa.attnum = k.confkey[1]
            WHERE $where AND k.contype = 'f' AND cardinality(k.conkey) = 1", $declared);

        return $this->merge($columns, $indexes, $foreignKeys);
    }

    private function merge(array $columns, array $indexes, array $foreignKeys): Overview
    {
        // Physical name to API key, for the tables the overview keeps: a single-column primary key, as Directus asks.
        $primaryKeys = [];
        foreach ($indexes as $index) {
            if ($index->is_primary) {
                $primaryKeys[$index->table_name] = $index->column_name;
            }
        }
        $keys = [];
        foreach (array_keys($primaryKeys) as $physical) {
            $key = Names::key($physical) ?? DeclaredTables::key($physical);
            if ($key !== null) {
                $keys[$physical] = $key;
            }
        }

        $byColumn = [];
        foreach ($indexes as $index) {
            if (! $index->is_primary) {
                $byColumn[$index->table_name][$index->column_name][] = $index;
            }
        }
        $links = [];
        foreach ($foreignKeys as $foreignKey) {
            $links[$foreignKey->table_name][$foreignKey->column_name] = $foreignKey;
        }

        $tableRows = DB::table('data_tables')->get()->keyBy('table_key');
        $fieldRows = DB::table('data_fields')->orderBy('id')->get()->groupBy('table_key');
        $relationRows = DB::table('data_relations')->orderBy('id')->get();

        $tables = [];
        foreach (collect($columns)->groupBy('table_name') as $physical => $tableColumns) {
            if (! isset($keys[$physical])) {
                continue;
            }
            $key = $keys[$physical];
            $declared = DeclaredTables::find($key);
            $rows = collect($fieldRows->get($key, []))->keyBy('field_key');
            $fields = [];
            foreach ($tableColumns as $column) {
                if ($declared && ! in_array($column->name, $declared['columns'], true)) {
                    continue;
                }
                $row = $rows->pull($column->name);
                $fields[$column->name] = $this->column($key, $column, $byColumn[$physical][$column->name] ?? [],
                    $links[$physical][$column->name] ?? null, $keys, $primaryKeys[$physical] === $column->name, $row ? $this->meta($row) : null);
            }
            // Alias fields: a metadata row with no column. A declared table has only its declared columns.
            foreach ($declared ? [] : $rows as $row) {
                $fields[$row->field_key] = new Field($key, $row->field_key, 'alias', null, $this->meta($row));
            }
            uasort($fields, fn (Field $a, Field $b) => ($a->meta['sort'] ?? PHP_INT_MAX) <=> ($b->meta['sort'] ?? PHP_INT_MAX));

            $tables[$key] = new Table($key, $physical, $tableRows->has($key) ? $this->meta($tableRows[$key]) : null,
                $declared !== null, $declared['writable'] ?? true, $primaryKeys[$physical], $fields);
        }
        uasort($tables, fn (Table $a, Table $b) => [$a->meta['sort'] ?? PHP_INT_MAX, $a->table] <=> [$b->meta['sort'] ?? PHP_INT_MAX, $b->table]);

        return new Overview($tables, $this->relations($tables, $foreignKeys, $keys, $relationRows));
    }

    private function column(string $table, object $column, array $indexes, ?object $link, array $keys, bool $isPrimary, ?array $meta): Field
    {
        $autoIncrement = $column->is_identity || str_starts_with((string) $column->default_value, 'nextval(');
        $type = self::TYPES[$column->data_type] ?? 'unknown';
        $uniques = array_values(array_map(fn ($index) => ['name' => $index->name, 'constraint' => $index->is_constraint], array_filter($indexes, fn ($index) => $index->is_unique)));
        $plain = array_values(array_map(fn ($index) => $index->name, array_filter($indexes, fn ($index) => ! $index->is_unique)));
        $linked = $link && isset($keys[$link->foreign_table]);

        $schema = [
            'data_type' => $column->data_type,
            'default_value' => $autoIncrement || $column->is_generated ? null : $this->defaultValue($column->default_value, $type),
            'max_length' => $column->max_length,
            'numeric_precision' => $column->numeric_precision,
            'numeric_scale' => $column->numeric_scale,
            'is_nullable' => $column->is_nullable,
            'is_unique' => $isPrimary || $uniques !== [],
            'is_indexed' => $plain !== [],
            'is_primary_key' => $isPrimary,
            'has_auto_increment' => $autoIncrement,
            'foreign_key_table' => $linked ? $keys[$link->foreign_table] : null,
            'foreign_key_column' => $linked ? $link->foreign_column : null,
        ];

        // As Directus: a cast or a uuid special says what the value is, whatever the column holds.
        $special = $meta['special'] ?? [];
        $type = match (true) {
            in_array('cast-json', $special, true) => 'json',
            in_array('uuid', $special, true) => 'uuid',
            default => $type,
        };

        return new Field($table, $column->name, $type, $schema, $meta, $uniques, $plain, $linked ? $link->name : null, $column->time_precision,
            $autoIncrement || $column->is_generated ? null : $column->default_value);
    }

    // A column default as PostgreSQL prints it (`'text'::character varying`, `42`, `now()`), as a value of the field's type.
    private function defaultValue(?string $expression, string $type): mixed
    {
        if ($expression === null || preg_match('/^NULL(::.*)?$/i', $expression)) {
            return null;
        }
        $literal = preg_match("/^'((?:[^']|'')*)'(::.+)?$/s", $expression, $match) ? str_replace("''", "'", $match[1])
            : preg_replace('/^\((.*)\)$/', '$1', explode('::', $expression)[0]);

        return match ($type) {
            'integer', 'bigInteger' => is_numeric($literal) ? (int) $literal : $literal,
            'float' => is_numeric($literal) ? (float) $literal : $literal,
            'boolean' => in_array($literal, ['true', 'false'], true) ? $literal === 'true' : $literal,
            'json' => json_validate($literal) ? json_decode($literal, true) : $literal,
            default => $literal,
        };
    }

    // A metadata row as sent: its JSON decoded, without the keys that name it.
    private function meta(object $row): array
    {
        $meta = (array) $row;
        foreach (self::JSON_META as $column) {
            if (array_key_exists($column, $meta) && is_string($meta[$column])) {
                $meta[$column] = json_decode($meta[$column], true);
            }
        }

        return array_diff_key($meta, array_flip(['table_key', 'field_key']));
    }

    // Foreign keys between tables of the overview, each with its relation row if it has one, then the relation rows
    // with no foreign key, as Directus stitches them.
    private function relations(array $tables, array $foreignKeys, array $keys, $rows): array
    {
        $rows = $rows->keyBy(fn ($row) => $row->many_table.'.'.$row->many_field);
        $relations = [];
        foreach ($foreignKeys as $foreignKey) {
            $table = $keys[$foreignKey->table_name] ?? null;
            $related = $keys[$foreignKey->foreign_table] ?? null;
            if ($table === null || $related === null || ! isset($tables[$table]->fields[$foreignKey->column_name])) {
                continue;
            }
            $row = $rows->pull("$table.$foreignKey->column_name");
            $relations[] = ['table' => $table, 'field' => $foreignKey->column_name, 'related_table' => $related,
                'schema' => ['table' => $table, 'column' => $foreignKey->column_name, 'foreign_key_table' => $related,
                    'foreign_key_column' => $foreignKey->foreign_column, 'on_update' => self::ACTIONS[$foreignKey->on_update],
                    'on_delete' => self::ACTIONS[$foreignKey->on_delete]],
                'meta' => $row ? (array) $row : null];
        }
        foreach ($rows as $row) {
            if (isset($tables[$row->many_table])) {
                $relations[] = ['table' => $row->many_table, 'field' => $row->many_field, 'related_table' => $row->one_table, 'schema' => null, 'meta' => (array) $row];
            }
        }

        return $relations;
    }
}
