<?php

namespace App\DataModel;

use Illuminate\Database\Schema\Blueprint;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

// Tables of the data model: real `_<key>` tables with their metadata rows. Creating one makes its primary key, the
// fields sent with it and the optional fields of Directus's new-table wizard in one transaction; the created-by and
// updated-by fields link to `users`.
class TablesController extends Controller
{
    private const PRIMARY_KEYS = ['integer', 'bigInteger', 'uuid', 'string'];

    private const OPTIONAL_FIELDS = ['archive', 'sort', 'date_created', 'date_updated', 'user_created', 'user_updated'];

    public function __construct(private readonly Structure $structure) {}

    public function index(): array
    {
        return ['data' => $this->structure->read(fn (Overview $overview) => array_values(array_map(fn (Table $table) => $table->toArray(), $overview->tables)))];
    }

    public function show(string $table): array
    {
        return ['data' => $this->structure->read(fn (Overview $overview) => $this->find($overview, $table)->toArray(true))];
    }

    public function store(Request $request): JsonResponse
    {
        $fields = is_array($request->input('fields')) ? $request->input('fields') : [];
        $optional = is_array($request->input('optional_fields')) ? $request->input('optional_fields') : [];
        $names = array_filter([$request->input('primary_key.field', 'id'), ...array_column(array_filter($fields, 'is_array'), 'field'), ...array_values($optional)], 'is_string');
        $rules = [
            'table' => ['required', ...Names::tableRules()],
            'primary_key' => ['sometimes', 'array:field,type'],
            'primary_key.field' => Names::fieldRules(),
            'primary_key.type' => [Rule::in(self::PRIMARY_KEYS)],
            'fields' => ['sometimes', 'array', 'list', 'max:200'],
            'optional_fields' => ['sometimes', 'array:'.implode(',', self::OPTIONAL_FIELDS)],
            ...array_fill_keys(array_map(fn ($name) => "optional_fields.$name", self::OPTIONAL_FIELDS), Names::fieldRules()),
            ...Metadata::tableRules('meta.', array_values($names)),
        ];
        foreach ($fields as $index => $field) {
            $rules += NewFields::rules("fields.$index.", is_array($field) ? $field : []);
        }
        $input = $request->validate($rules, ['table.not_in' => 'This table key is reserved.']);

        $key = $input['table'];
        [$definitions, $meta] = $this->definitions($input);
        $this->distinct($definitions);

        $overview = $this->structure->change(function (Overview $overview) use ($key, $definitions, $meta) {
            $physical = Names::physical($key);
            if ($overview->table($key) !== null || Schema::hasTable($physical)) {
                Structure::conflict('A table with this key already exists.');
            }
            Metadata::forgetTable($key);

            [$primary, $rest] = [$definitions[0], array_slice($definitions, 1)];
            $users = $overview->table('users');
            Schema::create($physical, function (Blueprint $blueprint) use ($physical, $primary, $rest, $users) {
                match ($primary['type']) {
                    'integer' => $blueprint->increments($primary['field']),
                    'bigInteger' => $blueprint->bigIncrements($primary['field']),
                    'uuid' => $blueprint->uuid($primary['field'])->primary(),
                    'string' => $blueprint->string($primary['field'], 255)->primary(),
                };
                foreach ($rest as $definition) {
                    isset($definition['type']) ? NewFields::add($blueprint, $physical, $definition)
                        : Relations::addColumn($blueprint, $physical, $definition['field'], $users, true, 'SET NULL');
                }
            });
            foreach ($definitions as $index => $definition) {
                if (isset($definition['type'])) {
                    NewFields::saveMeta($key, $definition, $index + 1);

                    continue;
                }
                Metadata::saveField($key, $definition['field'], ['sort' => $index + 1, ...$definition['meta']]);
                Relations::save(['many_table' => $key, 'many_field' => $definition['field'], 'one_table' => 'users']);
            }
            Metadata::saveTable($key, $meta);
        });

        return response()->json(['data' => $overview->table($key)->toArray(true)], 201);
    }

    // Metadata only: the key never changes.
    public function update(Request $request, string $table): array
    {
        $overview = $this->structure->change(function (Overview $overview) use ($request, $table) {
            $found = $this->find($overview, $table);
            $columns = array_keys(array_filter($found->fields, fn (Field $field) => $field->schema !== null));
            $input = $request->validate(['table' => ['sometimes', Rule::in([$table])], ...Metadata::tableRules('meta.', $columns)],
                ['table.in' => 'The key of a table cannot change.']);
            Metadata::saveTable($table, $input['meta'] ?? []);
        });

        return ['data' => $overview->table($table)->toArray(true)];
    }

    // The sidebar order: `[{table, meta: {sort}}]`.
    public function reorder(Request $request): array
    {
        $overview = $this->structure->change(function (Overview $overview) use ($request) {
            $input = Metadata::validateList($request, [
                '*' => ['array:table,meta'],
                '*.table' => ['required', 'string', 'distinct', Rule::in(array_keys($overview->tables))],
                '*.meta' => ['required', 'array:sort'],
                '*.meta.sort' => ['present', 'nullable', 'integer', 'between:-2147483648,2147483647'],
            ]);
            foreach ($input as $table) {
                Metadata::saveTable($table['table'], $table['meta']);
            }
        });

        return ['data' => array_values(array_map(fn (Table $table) => $table->toArray(), $overview->tables))];
    }

    // Refused while another table links to this one: those fields go first. The junction tables of its many to many
    // fields go with it, with the aliases on the other tables that list entries through them, and so do the reverse
    // aliases other tables hold for its links. A junction deleted directly takes the aliases that go through it.
    public function destroy(string $table): Response
    {
        $this->structure->change(function (Overview $overview) use ($table) {
            $found = $this->find($overview, $table);
            abort_if($found->declared, 403, 'This table belongs to the app and its structure cannot change.');
            $junctions = array_diff(array_unique(array_map(fn (Field $field) => $field->link->manyTable,
                array_filter($found->fields, fn (Field $field) => $field->link?->kind === 'm2m'))), [$table]);
            $links = [];
            foreach ($overview->relations as $relation) {
                if ($relation['schema'] !== null && $relation['related_table'] === $table && $relation['table'] !== $table && ! in_array($relation['table'], $junctions, true)) {
                    $links[] = $this->linkingField($overview, $relation);
                }
            }
            if ($links !== []) {
                Structure::conflict('Other tables link to this table. Delete these fields first.', ['fields' => array_values(array_unique($links, SORT_REGULAR))]);
            }

            foreach ($junctions as $junction) {
                Relations::dropJunction($overview, $overview->table($junction));
            }
            Relations::dropAliases($overview, $table);
            Relations::dropTable($found);
        });

        return response()->noContent();
    }

    // The field to delete for a foreign key: a junction's is the many to many field that goes through it.
    private function linkingField(Overview $overview, array $relation): array
    {
        $junctionField = $relation['meta']['junction_field'] ?? null;
        $sibling = $junctionField === null ? null : $overview->relation($relation['table'], $junctionField);

        return ($sibling['meta']['one_field'] ?? null) !== null
            ? ['table' => $sibling['related_table'], 'field' => $sibling['meta']['one_field']]
            : ['table' => $relation['table'], 'field' => $relation['field']];
    }

    private function find(Overview $overview, string $table): Table
    {
        return $overview->table($table) ?? abort(404, 'There is no such table.');
    }

    // The primary key first, then the fields sent, then the optional fields, each as a new field; and the table's
    // metadata, with what the optional fields set in it.
    private function definitions(array $input): array
    {
        $primary = ['field' => $input['primary_key']['field'] ?? 'id', 'type' => $input['primary_key']['type'] ?? 'integer'];
        $primary['meta'] = match ($primary['type']) {
            'integer', 'bigInteger' => ['interface' => 'input', 'hidden' => true, 'readonly' => true],
            'uuid' => ['interface' => 'input', 'hidden' => true, 'readonly' => true, 'special' => ['uuid']],
            'string' => ['interface' => 'input', 'special' => null],
        };
        $definitions = [$primary, ...$input['fields'] ?? []];
        $meta = [];
        $optional = $input['optional_fields'] ?? [];
        if (isset($optional['archive'])) {
            $definitions[] = ['field' => $optional['archive'], 'type' => 'boolean', 'schema' => ['default_value' => false, 'is_nullable' => false],
                'meta' => ['special' => ['cast-boolean'], 'interface' => 'boolean', 'display' => 'boolean']];
            $meta += ['archive_field' => $optional['archive'], 'archive_value' => 'true', 'unarchive_value' => 'false'];
        }
        if (isset($optional['sort'])) {
            $definitions[] = ['field' => $optional['sort'], 'type' => 'integer', 'meta' => ['interface' => 'input', 'hidden' => true]];
            $meta += ['sort_field' => $optional['sort']];
        }
        foreach (['date_created' => 'date-created', 'date_updated' => 'date-updated'] as $name => $special) {
            if (isset($optional[$name])) {
                $definitions[] = ['field' => $optional[$name], 'type' => 'timestamp', 'meta' => ['special' => [$special], 'interface' => 'datetime',
                    'readonly' => true, 'hidden' => true, 'width' => 'half', 'display' => 'datetime', 'display_options' => ['relative' => true]]];
            }
        }
        // A link to `users`, with no type: the column takes the type of its primary key.
        foreach (['user_created' => 'user-created', 'user_updated' => 'user-updated'] as $name => $special) {
            if (isset($optional[$name])) {
                $definitions[] = ['field' => $optional[$name], 'meta' => ['special' => [$special], 'interface' => 'select-dropdown-m2o',
                    'readonly' => true, 'hidden' => true, 'width' => 'half']];
            }
        }

        return [$definitions, [...$meta, ...$input['meta'] ?? []]];
    }

    private function distinct(array $definitions): void
    {
        $seen = [];
        foreach ($definitions as $definition) {
            if (isset($seen[$definition['field']])) {
                throw ValidationException::withMessages(['fields' => "Two fields are named {$definition['field']}."]);
            }
            $seen[$definition['field']] = true;
        }
    }
}
