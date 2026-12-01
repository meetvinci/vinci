<?php

namespace App\DataModel;

use Illuminate\Database\Schema\Blueprint;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

// Tables of the data model: real `_<key>` tables with their metadata rows. Creating one makes its primary key, the
// fields sent with it and the optional fields of Directus's new-table wizard in one transaction.
class TablesController extends Controller
{
    private const PRIMARY_KEYS = ['integer', 'bigInteger', 'uuid', 'string'];

    private const OPTIONAL_FIELDS = ['archive', 'sort', 'date_created', 'date_updated'];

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
            'optional_fields' => ['sometimes', 'array:'.implode(',', [...self::OPTIONAL_FIELDS, 'user_created', 'user_updated'])],
            ...array_fill_keys(array_map(fn ($name) => "optional_fields.$name", self::OPTIONAL_FIELDS), Names::fieldRules()),
            'optional_fields.user_created' => ['prohibited'],
            'optional_fields.user_updated' => ['prohibited'],
            ...Metadata::tableRules('meta.', array_values($names)),
        ];
        foreach ($fields as $index => $field) {
            $rules += NewFields::rules("fields.$index.", is_array($field) ? $field : []);
        }
        $input = $request->validate($rules, [
            'table.not_in' => 'This table key is reserved.',
            'optional_fields.*.prohibited' => 'Created and updated user fields arrive with relations.',
        ]);

        $key = $input['table'];
        [$definitions, $meta] = $this->definitions($input);
        $this->distinct($definitions);

        $overview = $this->structure->change(function (Overview $overview) use ($key, $definitions, $meta) {
            $physical = Names::physical($key);
            if ($overview->table($key) !== null || Schema::hasTable($physical)) {
                Structure::conflict('A table with this key already exists.');
            }
            // Rows a table dropped outside the API left behind.
            DB::table('data_fields')->where('table_key', $key)->delete();
            DB::table('data_relations')->where('many_table', $key)->delete();
            DB::table('data_tables')->where('table_key', $key)->delete();

            [$primary, $rest] = [$definitions[0], array_slice($definitions, 1)];
            Schema::create($physical, function (Blueprint $blueprint) use ($physical, $primary, $rest) {
                match ($primary['type']) {
                    'integer' => $blueprint->increments($primary['field']),
                    'bigInteger' => $blueprint->bigIncrements($primary['field']),
                    'uuid' => $blueprint->uuid($primary['field'])->primary(),
                    'string' => $blueprint->string($primary['field'], 255)->primary(),
                };
                foreach ($rest as $definition) {
                    NewFields::add($blueprint, $physical, $definition);
                }
            });
            foreach ($definitions as $index => $definition) {
                NewFields::saveMeta($key, $definition, $index + 1);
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

    // Refused while another table links to this one: those fields go first. Junction tables go with it (relations).
    public function destroy(string $table): Response
    {
        $this->structure->change(function (Overview $overview) use ($table) {
            $found = $this->find($overview, $table);
            abort_if($found->declared, 403, 'This table belongs to the app and its structure cannot change.');
            $links = array_values(array_map(fn (array $relation) => ['table' => $relation['table'], 'field' => $relation['field']],
                array_filter($overview->relationsOf($table), fn (array $relation) => $relation['schema'] !== null && $relation['table'] !== $table)));
            if ($links !== []) {
                Structure::conflict('Other tables link to this table. Delete these fields first.', ['fields' => $links]);
            }

            Schema::drop($found->physical);
            DB::table('data_fields')->where('table_key', $table)->delete();
            DB::table('data_relations')->where('many_table', $table)->orWhere('one_table', $table)->delete();
            DB::table('data_tables')->where('table_key', $table)->delete();
        });

        return response()->noContent();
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
