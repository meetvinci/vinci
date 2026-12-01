<?php

namespace App\DataModel;

use Illuminate\Database\Schema\Blueprint;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

// Relations between tables, keyed as Directus keys them by the field that holds the foreign key. One request makes
// a whole relation of one kind (`m2o` link to one, `o2m` linked list, `m2m` many to many) with the rows Directus's
// app writes over several requests, in one transaction. A relation goes away with its field.
class RelationsController extends Controller
{
    private const KINDS = ['m2o', 'o2m', 'm2m'];

    public function __construct(private readonly Structure $structure) {}

    public function index(): array
    {
        return ['data' => $this->structure->read(fn (Overview $overview) => $overview->relations)];
    }

    // The relations whose foreign key column is on this table.
    public function ofTable(string $table): array
    {
        return ['data' => $this->structure->read(function (Overview $overview) use ($table) {
            $overview->table($table) ?? abort(404, 'There is no such table.');

            return array_values(array_filter($overview->relations, fn (array $relation) => $relation['table'] === $table));
        })];
    }

    public function show(string $table, string $field): array
    {
        return ['data' => $this->structure->read(fn (Overview $overview) => $this->find($overview, $table, $field))];
    }

    // Answers the relations made: one, or a many to many's two, keyed by their junction columns.
    public function store(Request $request): JsonResponse
    {
        $kind = $request->validate(['kind' => ['required', Rule::in(self::KINDS)]])['kind'];
        $made = [];
        $overview = $this->structure->change(function (Overview $overview) use ($request, $kind, &$made) {
            $tables = array_keys($overview->tables);
            $input = $this->validate($request, [
                'kind' => ['required'],
                'table' => ['required', 'string', Rule::in($tables)],
                'field' => ['required', ...Names::fieldRules()],
                'related_table' => ['required', 'string', Rule::in($tables)],
                ...match ($kind) {
                    'm2o' => ['reverse_field' => ['nullable', ...Names::fieldRules()], 'on_delete' => [Rule::in(Relations::ACTIONS)],
                        'schema' => ['sometimes', 'array:is_nullable'], 'schema.is_nullable' => ['boolean']],
                    'o2m' => ['related_field' => ['required', ...Names::fieldRules()], 'on_delete' => [Rule::in(Relations::ACTIONS)],
                        'sort_field' => ['nullable', ...Names::fieldRules()], 'one_deselect_action' => [Rule::in(Relations::DESELECT)]],
                    'm2m' => ['reverse_field' => ['nullable', ...Names::fieldRules()], 'junction_table' => ['nullable', ...Names::tableRules()],
                        'sort_field' => ['nullable', ...Names::fieldRules()]],
                },
                ...Metadata::fieldRules('meta.', null),
                'meta.special' => ['prohibited'],
            ], ['meta.special.prohibited' => 'A relation field\'s special is its kind.']);
            $table = $overview->table($input['table']);
            $related = $overview->table($input['related_table']);
            $this->structural($table);

            $made = match ($kind) {
                'm2o' => $this->linkToOne($table, $related, $input),
                'o2m' => $this->linkedList($table, $related, $input),
                'm2m' => $this->manyToMany($overview, $table, $related, $input),
            };
        });

        return response()->json(['data' => array_map(fn (array $key) => $overview->relation(...$key), $made)], 201);
    }

    // `{schema: {on_delete}, meta: {one_field, sort_field, one_deselect_action}}`: the foreign key is recreated with
    // the new action, and a reverse field named or no longer named in `one_field` is added or removed.
    public function update(Request $request, string $table, string $field): array
    {
        $overview = $this->structure->change(function (Overview $overview) use ($request, $table, $field) {
            $relation = $this->find($overview, $table, $field);
            $many = $overview->table($table);
            $column = $many->field($field);
            $sortable = array_keys(array_filter($many->fields, fn (Field $other) => $other->schema !== null && $other !== $column
                && ! $other->isPrimaryKey() && in_array($other->type, ['integer', 'bigInteger'], true)));
            $input = $this->validate($request, [
                'schema' => ['sometimes', 'array:on_delete'],
                'schema.on_delete' => ['required_with:schema', Rule::in(Relations::ACTIONS)],
                'meta' => ['sometimes', 'array:one_field,sort_field,one_deselect_action'],
                'meta.one_field' => ['nullable', ...Names::fieldRules()],
                'meta.sort_field' => ['nullable', 'string', Rule::in($sortable)],
                'meta.one_deselect_action' => [Rule::in(Relations::DESELECT)],
            ]);

            if (isset($input['schema'])) {
                $foreign = $relation['schema'] ?? throw ValidationException::withMessages(['schema' => 'This relation has no foreign key to change.']);
                $onDelete = Relations::onDelete($input['schema']['on_delete'], $relation['related_table'] === $table,
                    $column->schema['is_nullable'], $column->defaultExpression !== null);
                Schema::table($many->physical, function (Blueprint $blueprint) use ($column, $overview, $relation, $onDelete, $foreign) {
                    $blueprint->dropForeign($column->foreignKey);
                    Relations::foreign($blueprint, $column->foreignKey, $column->field, $overview->table($relation['related_table']), $onDelete, $foreign['on_update']);
                });
            }
            if (isset($input['meta'])) {
                $row = [...$relation['meta'] ?? ['many_table' => $table, 'many_field' => $field, 'one_table' => $relation['related_table']], ...$input['meta']];
                unset($row['id']);
                $this->reverse($overview, $relation, $row['one_field'] ?? null);
                Relations::save($row);
            }
        });

        return ['data' => $this->find($overview, $table, $field)];
    }

    private function linkToOne(Table $table, Table $related, array $input): array
    {
        $field = $input['field'];
        $reverse = $input['reverse_field'] ?? null;
        $this->free([[$table, $field], ...($reverse === null ? [] : [[$this->structural($related), $reverse]])]);
        $nullable = filter_var($input['schema']['is_nullable'] ?? true, FILTER_VALIDATE_BOOLEAN);
        $onDelete = Relations::onDelete($input['on_delete'] ?? null, $table === $related, $nullable);

        Schema::table($table->physical, fn (Blueprint $blueprint) => Relations::addColumn($blueprint, $table->physical, $field, $related, $nullable, $onDelete));
        Relations::saveField($table->table, $field, ['special' => ['m2o'], 'interface' => 'select-dropdown-m2o', ...$input['meta'] ?? []]);
        if ($reverse !== null) {
            Relations::saveAlias($related->table, $reverse, 'o2m');
        }
        Relations::save(['many_table' => $table->table, 'many_field' => $field, 'one_table' => $related->table, 'one_field' => $reverse]);

        return [[$table->table, $field]];
    }

    // `table` is the one side and gets the alias; `related_table` gets the foreign key column, and the sort column
    // when it does not have it yet.
    private function linkedList(Table $table, Table $related, array $input): array
    {
        $this->structural($related);
        [$field, $column, $sort] = [$input['field'], $input['related_field'], $input['sort_field'] ?? null];
        $newSort = $sort !== null && $related->field($sort) === null;
        $this->free([[$table, $field], [$related, $column], ...($newSort ? [[$related, $sort]] : [])]);
        if ($sort !== null && ! $newSort && ! in_array($related->field($sort)->type, ['integer', 'bigInteger'], true)) {
            throw ValidationException::withMessages(['sort_field' => 'The sort field must be a whole number field of the related table.']);
        }
        $onDelete = Relations::onDelete($input['on_delete'] ?? null, $table === $related, true);

        Schema::table($related->physical, function (Blueprint $blueprint) use ($related, $column, $table, $onDelete, $sort, $newSort) {
            Relations::addColumn($blueprint, $related->physical, $column, $table, true, $onDelete);
            if ($newSort) {
                $blueprint->integer($sort)->nullable();
            }
        });
        Relations::saveAlias($table->table, $field, 'o2m', $input['meta'] ?? []);
        Relations::saveField($related->table, $column, ['special' => ['m2o'], 'interface' => 'select-dropdown-m2o', 'hidden' => true]);
        if ($newSort) {
            Relations::saveField($related->table, $sort, ['hidden' => true]);
        }
        Relations::save(['many_table' => $related->table, 'many_field' => $column, 'one_table' => $table->table, 'one_field' => $field,
            'sort_field' => $sort, 'one_deselect_action' => $input['one_deselect_action'] ?? 'nullify']);

        return [[$related->table, $column]];
    }

    // A hidden junction table with its own `id` and a column for each side, named as Directus's app names them.
    // Removing an entry removes its links, and removing a link deletes its junction row.
    private function manyToMany(Overview $overview, Table $table, Table $related, array $input): array
    {
        [$field, $reverse, $sort] = [$input['field'], $input['reverse_field'] ?? null, $input['sort_field'] ?? null];
        $this->free([[$table, $field], ...($reverse === null ? [] : [[$this->structural($related), $reverse]])]);
        $junction = $input['junction_table'] ?? $this->junctionKey($overview, $table->table, $related->table);
        if ($overview->table($junction) !== null || Schema::hasTable(Names::physical($junction))) {
            Structure::conflict('A table with this key already exists.');
        }
        $one = "{$table->table}_{$table->primaryKey}";
        $other = "{$related->table}_{$related->primaryKey}";
        $other = $one === $other ? "related_$other" : $other;
        if (! Names::isField($one) || ! Names::isField($other)) {
            throw ValidationException::withMessages(['related_table' => 'The junction\'s columns would have names longer than 63 characters.']);
        }
        if ($sort !== null && in_array($sort, ['id', $one, $other], true)) {
            throw ValidationException::withMessages(['sort_field' => 'The sort field needs a name of its own in the junction table.']);
        }

        $physical = Names::physical($junction);
        Metadata::forgetTable($junction);
        Schema::create($physical, function (Blueprint $blueprint) use ($physical, $table, $related, $one, $other, $sort) {
            $blueprint->increments('id');
            Relations::addColumn($blueprint, $physical, $one, $table, true, 'CASCADE');
            Relations::addColumn($blueprint, $physical, $other, $related, true, 'CASCADE');
            if ($sort !== null) {
                $blueprint->integer($sort)->nullable();
            }
        });
        Metadata::saveTable($junction, ['hidden' => true]);
        foreach (array_filter(['id', $one, $other, $sort]) as $column) {
            Relations::saveField($junction, $column, ['hidden' => true]);
        }
        Relations::saveAlias($table->table, $field, 'm2m', $input['meta'] ?? []);
        if ($reverse !== null) {
            Relations::saveAlias($related->table, $reverse, 'm2m');
        }
        Relations::save(['many_table' => $junction, 'many_field' => $one, 'one_table' => $table->table, 'one_field' => $field,
            'junction_field' => $other, 'sort_field' => $sort, 'one_deselect_action' => 'delete']);
        Relations::save(['many_table' => $junction, 'many_field' => $other, 'one_table' => $related->table, 'one_field' => $reverse,
            'junction_field' => $one, 'one_deselect_action' => 'delete']);

        return [[$junction, $one], [$junction, $other]];
    }

    // `<table>_<related>`, then `_1`, `_2`… while taken, as Directus's app names a junction.
    private function junctionKey(Overview $overview, string $table, string $related): string
    {
        for ($suffix = 0; ; $suffix++) {
            $key = "{$table}_{$related}".($suffix === 0 ? '' : "_$suffix");
            if (preg_match(Names::TABLE, $key) !== 1) {
                throw ValidationException::withMessages(['junction_table' => 'Name the junction table: the one made from the two keys is too long.']);
            }
            if ($overview->table($key) === null && ! Schema::hasTable(Names::physical($key))) {
                return $key;
            }
        }
    }

    // Adds, removes or replaces the alias a relation row names on its related table. A many to many keeps one of its
    // two aliases: removing the last is deleting the field.
    private function reverse(Overview $overview, array $relation, ?string $alias): void
    {
        $current = $relation['meta']['one_field'] ?? null;
        if ($alias === $current) {
            return;
        }
        $related = $overview->table($relation['related_table']);
        $junctionField = $relation['meta']['junction_field'] ?? null;
        if ($current !== null) {
            if ($alias === null && $junctionField !== null && ($overview->relation($relation['table'], $junctionField)['meta']['one_field'] ?? null) === null) {
                Structure::conflict('This is the many to many\'s last field: delete the field instead.');
            }
            DB::table('data_fields')->where('table_key', $related->table)->where('field_key', $current)->delete();
        }
        if ($alias !== null) {
            $this->free([[$this->structural($related), $alias]]);
            Relations::saveAlias($related->table, $alias, $junctionField === null ? 'o2m' : 'm2m');
        }
    }

    // The new fields' names: free on their tables, and distinct among themselves.
    private function free(array $fields): void
    {
        $seen = [];
        foreach ($fields as [$table, $field]) {
            if ($table->field($field) !== null) {
                Structure::conflict("The field $field already exists in $table->table.");
            }
            if (isset($seen["$table->table.$field"])) {
                throw ValidationException::withMessages(['field' => "Two new fields of $table->table are named $field."]);
            }
            $seen["$table->table.$field"] = true;
        }
    }

    // As Laravel validates, and a key the rules do not name is refused rather than ignored.
    private function validate(Request $request, array $rules, array $messages = []): array
    {
        $unknown = array_diff(array_keys($request->json()->all()), array_filter(array_keys($rules), fn (string $key) => ! str_contains($key, '.')));
        if ($unknown !== []) {
            throw ValidationException::withMessages(array_fill_keys($unknown, 'This setting is not one this request takes.'));
        }

        return $request->validate($rules, $messages);
    }

    // A table whose structure may change: a declared one is 403.
    private function structural(Table $table): Table
    {
        abort_if($table->declared, 403, 'This table belongs to the app and its structure cannot change.');

        return $table;
    }

    private function find(Overview $overview, string $table, string $field): array
    {
        $overview->table($table) ?? abort(404, 'There is no such table.');

        return $overview->relation($table, $field) ?? abort(404, 'There is no such relation.');
    }
}
