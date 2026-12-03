<?php

namespace App\DataModel;

use Illuminate\Database\Query\Expression;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

// Fields of a table: a column and its metadata row, changed together. A field's key and type never change.
class FieldsController extends Controller
{
    // The column type each API type is made with: only such a column is restated by a change.
    private const COLUMN_TYPES = [
        'string' => 'character varying', 'text' => 'text', 'integer' => 'integer', 'bigInteger' => 'bigint', 'decimal' => 'numeric',
        'float' => 'double precision', 'boolean' => 'boolean', 'date' => 'date', 'dateTime' => 'timestamp without time zone',
        'timestamp' => 'timestamp with time zone', 'time' => 'time without time zone', 'json' => 'jsonb', 'uuid' => 'uuid',
    ];

    public function __construct(private readonly Structure $structure) {}

    // One field, or a list of them, in one transaction: all are added or none.
    public function store(Request $request, string $table): JsonResponse
    {
        $body = $request->json()->all();
        $many = $body !== [] && array_is_list($body);
        $fields = [];
        $overview = $this->structure->change(function (Overview $overview) use ($request, $table, $body, $many, &$fields) {
            $found = $this->structural($overview, $table);
            $definitions = $many ? $body : [$body];
            $rules = $many ? ['*' => ['array'], '*.field' => ['distinct']] : [];
            foreach ($definitions as $index => $definition) {
                $rules += NewFields::rules($many ? "$index." : '', is_array($definition) ? $definition : []);
            }
            if (count($definitions) > 200) {
                throw ValidationException::withMessages(['body' => 'Send at most 200 fields at once.']);
            }
            $input = $request->validate($rules);
            $definitions = $many ? array_values($input) : [$input];
            foreach ($definitions as $definition) {
                if ($found->field($definition['field']) !== null) {
                    Structure::conflict("The field {$definition['field']} already exists.");
                }
            }

            Schema::table($found->physical, function (Blueprint $blueprint) use ($found, $definitions) {
                foreach ($definitions as $definition) {
                    NewFields::add($blueprint, $found->physical, $definition);
                }
            });
            $sort = Metadata::nextSort($table);
            foreach ($definitions as $index => $definition) {
                NewFields::saveMeta($table, $definition, $sort + $index);
            }
            $fields = array_column($definitions, 'field');
        });

        $added = array_map(fn (string $field) => $overview->table($table)->field($field)->toArray(), $fields);

        return response()->json(['data' => $many ? $added : $added[0]], 201);
    }

    // Metadata, and on the column: nullable, default, unique, index and text length.
    public function update(Request $request, string $table, string $field): array
    {
        $overview = $this->structure->change(function (Overview $overview) use ($request, $table, $field) {
            $found = $overview->table($table) ?? abort(404, 'There is no such table.');
            $current = $found->field($field) ?? abort(404, 'There is no such field.');
            $input = $request->validate([
                'field' => ['sometimes', Rule::in([$field])],
                'type' => ['sometimes', Rule::in([$current->type])],
                'schema' => ['sometimes', 'array:is_nullable,default_value,max_length,is_unique,is_indexed'],
                'schema.is_nullable' => ['boolean'],
                'schema.default_value' => Columns::defaultRules($current->type, $request->input('schema.max_length', $current->schema['max_length'] ?? null)),
                'schema.max_length' => $current->type === 'string' ? ['integer', 'between:1,10485760'] : ['prohibited'],
                'schema.is_unique' => ['boolean'],
                'schema.is_indexed' => ['boolean'],
                ...Metadata::fieldRules('meta.', $current->type, $current->link),
            ], ['field.in' => 'The key of a field cannot change.', 'type.in' => 'The type of a field cannot change.']);

            if (isset($input['schema'])) {
                $this->structural($overview, $table);
                $this->alter($found, $current, $input['schema']);
            }
            if (isset($input['meta'])) {
                Metadata::saveField($table, $field, $input['meta']);
            }
        });

        return ['data' => $overview->table($table)->field($field)->toArray()];
    }

    // The order of a table's fields: `[{field, meta: {sort}}]`.
    public function reorder(Request $request, string $table): array
    {
        $overview = $this->structure->change(function (Overview $overview) use ($request, $table) {
            $found = $overview->table($table) ?? abort(404, 'There is no such table.');
            $input = Metadata::validateList($request, [
                '*' => ['array:field,meta'],
                '*.field' => ['required', 'string', 'distinct', Rule::in(array_keys($found->fields))],
                '*.meta' => ['required', 'array:sort'],
                '*.meta.sort' => ['present', 'nullable', 'integer', 'between:-2147483648,2147483647'],
            ]);
            foreach ($input as $field) {
                Metadata::saveField($table, $field['field'], $field['meta']);
            }
        });

        return ['data' => array_values(array_map(fn (Field $field) => $field->toArray(), $overview->table($table)->fields))];
    }

    // In Directus's order: the foreign key, the reverse alias and the relation row; the column; the table's references
    // to the field; its row. A linked list's alias leaves the column on the other table; a many to many's takes its
    // junction table and the alias on the other side with it.
    public function destroy(string $table, string $field): Response
    {
        $this->structure->change(function (Overview $overview) use ($table, $field) {
            $found = $this->structural($overview, $table);
            $current = $found->field($field) ?? abort(404, 'There is no such field.');
            if ($current->isPrimaryKey()) {
                Structure::conflict('The primary key cannot be deleted.');
            }
            $relation = $current->schema === null ? null : $overview->relation($table, $field);
            if (($relation['meta']['junction_field'] ?? null) !== null) {
                Structure::conflict('This field is half of a many to many: delete the many to many field instead.');
            }

            $link = $current->link;
            match ($link?->kind) {
                'm2m' => Relations::dropJunction($overview, $overview->table($link->manyTable)),
                'o2m' => DB::table('data_relations')->where('many_table', $link->manyTable)->where('many_field', $link->manyField)->update(['one_field' => null]),
                default => null,
            };
            if ($current->foreignKey !== null) {
                Schema::table($found->physical, fn (Blueprint $blueprint) => $blueprint->dropForeign($current->foreignKey));
            }
            if (($relation['meta']['one_field'] ?? null) !== null) {
                DB::table('data_fields')->where('table_key', $relation['related_table'])->where('field_key', $relation['meta']['one_field'])->delete();
            }
            DB::table('data_relations')->where('many_table', $table)->where('many_field', $field)->delete();
            if ($current->schema !== null) {
                Schema::table($found->physical, fn (Blueprint $blueprint) => $blueprint->dropColumn($field));
            }
            DB::table('data_tables')->where('table_key', $table)->where('sort_field', $field)->update(['sort_field' => null]);
            DB::table('data_tables')->where('table_key', $table)->where('archive_field', $field)->update(['archive_field' => null]);
            DB::table('data_relations')->where('many_table', $table)->where('sort_field', $field)->update(['sort_field' => null]);
            DB::table('data_fields')->where('table_key', $table)->where('field_key', $field)->delete();
        });

        return response()->noContent();
    }

    // A table whose structure may change: 404 for an unknown one, 403 for a declared one.
    private function structural(Overview $overview, string $table): Table
    {
        $found = $overview->table($table) ?? abort(404, 'There is no such table.');
        abort_if($found->declared, 403, 'This table belongs to the app and its structure cannot change.');

        return $found;
    }

    private function alter(Table $table, Field $field, array $changes): void
    {
        $refuse = fn (string $message) => throw ValidationException::withMessages(['schema' => $message]);
        match (true) {
            $field->schema === null => $refuse('An alias field has no column.'),
            $field->isPrimaryKey() => $refuse('The primary key\'s column cannot change.'),
            default => null,
        };

        // Laravel's boolean rule lets 1, 0, "1" and "0" through as they are.
        $changes = array_map(fn ($value) => is_bool($value) || in_array($value, [0, 1, '0', '1'], true) ? (bool) $value : $value,
            array_intersect_key($changes, array_flip(['is_nullable', 'is_unique', 'is_indexed']))) + $changes;
        $restate = array_intersect_key($changes, array_flip(['is_nullable', 'default_value', 'max_length'])) !== [];
        $type = array_search($field->schema['data_type'], self::COLUMN_TYPES, true);
        if ($restate && ($type === false || $field->schema['has_auto_increment'])) {
            $refuse('This column\'s type is not one the API changes.');
        }
        if (($changes['is_nullable'] ?? true) === false && $field->schema['is_nullable']
            && DB::table($table->physical)->whereNull($field->field)->exists()) {
            Structure::conflict('Existing entries have no value in this field.');
        }

        Schema::table($table->physical, function (Blueprint $blueprint) use ($table, $field, $changes, $restate, $type) {
            if ($restate) {
                // Laravel restates the whole column: what the change leaves out keeps its current value.
                $current = [...$field->schema, 'default_value' => $field->defaultExpression === null ? null : new Expression($field->defaultExpression)];
                Columns::define($blueprint, $field->field, $type, [...$current, ...$changes], $field->timePrecision)->change();
            }
            $unique = $changes['is_unique'] ?? null;
            if ($unique === true && $field->uniques === []) {
                $blueprint->unique([$field->field], Names::constraint($table->physical, [$field->field], 'unique'));
            }
            foreach ($unique === false ? $field->uniques : [] as $index) {
                $index['constraint'] ? $blueprint->dropUnique($index['name']) : $blueprint->dropIndex($index['name']);
            }
            $indexed = $changes['is_indexed'] ?? null;
            if ($indexed === true && $field->indexes === []) {
                $blueprint->index([$field->field], Names::constraint($table->physical, [$field->field], 'index'));
            }
            foreach ($indexed === false ? $field->indexes : [] as $index) {
                $blueprint->dropIndex($index);
            }
        });
    }
}
