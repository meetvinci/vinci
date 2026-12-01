<?php

namespace App\Mcp;

use App\DataModel\Columns;
use App\DataModel\DeclaredTables;
use App\DataModel\EntriesController;
use App\DataModel\FieldsController;
use App\DataModel\Relations;
use App\DataModel\RelationsController;
use App\DataModel\SchemaController;
use App\DataModel\TablesController;
use Illuminate\Support\Str;
use Laravel\Mcp\Server\Tool;
use Symfony\Component\HttpFoundation\Response as HttpResponse;

// The data model's tools, one per action. Each calls the controller method of its HTTP route as the acting user, so
// it runs the route's own validation inside the route's lock and transaction. `path` arguments are the route's path
// parameters, in order; `query` its query parameters; `body` its JSON body's keys, or, for the argument named in
// `whole`, the whole body. `!` marks a required argument. Schema answers are made compact for a language model.
class DataModelTool extends Tool
{
    public const TOOLS = [
        'get_schema' => ['call' => [SchemaController::class, 'show'], 'query' => 'tables',
            'description' => 'Read the data model. Without tables: every table with its display names and note (hidden tables are the junctions of many to many fields). With tables: each one\'s primary key and fields, with type; required: must have a value on create; filled_by_server: leave it out; unique; choices: the values a select takes (a json field with choices takes a list of them); relation: m2o links to one entry of table, o2m lists the entries of table whose many_field links here, m2m lists junction entries of junction.table, whose junction_field links to table.'],
        'create_table' => ['call' => [TablesController::class, 'store'], 'body' => 'table! primary_key meta fields optional_fields',
            'description' => 'Create a table, with its fields as create_fields takes them. Its primary key is an auto-increment integer id unless primary_key says otherwise (uuid: made by the server; string: written in each entry). optional_fields adds ready-made fields under the keys you give: archive (a boolean that marks an entry archived), sort, date_created, date_updated, user_created, user_updated. Links to other tables come after, with create_relation. Example: {"table": "contacts", "fields": [{"field": "name", "type": "string", "schema": {"is_nullable": false}}], "optional_fields": {"date_created": "date_created"}}'],
        'update_table' => ['call' => [TablesController::class, 'update'], 'path' => 'table', 'body' => 'meta!',
            'description' => 'Change how a table is shown: display names, note, icon, display template ("{{first_name}} {{last_name}}"), default sort field, archive field and its values. What you leave out keeps its value. The key never changes.'],
        'delete_table' => ['call' => [TablesController::class, 'destroy'], 'path' => 'table',
            'description' => 'Delete a table and all its entries for good, with its junction tables and the many to many fields through them. Refused while another table\'s link to one points at it: the error lists those fields, to delete first.'],
        'create_fields' => ['call' => [FieldsController::class, 'store'], 'path' => 'table', 'body' => 'fields!', 'whole' => 'fields',
            'description' => 'Add fields to a table, all or none. A required field has schema.is_nullable false, and needs a default_value when the table has entries. A select is a string field with meta {"interface": "select-dropdown", "options": {"choices": [{"text": "Software", "value": "software"}]}}; a multi select is a json field with the interface select-multiple-dropdown. Links to other tables are made with create_relation, not here.'],
        'update_field' => ['call' => [FieldsController::class, 'update'], 'path' => 'table field', 'body' => 'schema meta',
            'description' => 'Change a field. meta (note, names, interface, options such as a select\'s choices, hidden, width) merges into what is there. schema changes the column: is_nullable (false makes it required; refused while an entry has no value), default_value, max_length, is_unique, is_indexed. A field\'s key and type never change.'],
        'delete_field' => ['call' => [FieldsController::class, 'destroy'], 'path' => 'table field',
            'description' => 'Delete a field and its value in every entry, for good. A link to one takes its reverse list with it; a many to many takes its junction table. The primary key cannot be deleted.'],
        'reorder_fields' => ['call' => [FieldsController::class, 'reorder'], 'path' => 'table', 'body' => 'fields!', 'whole' => 'fields',
            'description' => 'Set the order in which a table\'s fields are shown: list their keys in the new order. Fields left out keep their place number.'],
        'create_relation' => ['call' => [RelationsController::class, 'store'], 'body' => 'kind! table! field! related_table! reverse_field related_field junction_table on_delete sort_field one_deselect_action schema meta',
            'description' => 'Link two tables in one step. kind m2o, link to one: adds the field to table, holding the key of one entry of related_table; reverse_field also adds the list of linking entries to related_table. {"kind": "m2o", "table": "contacts", "field": "employer", "related_table": "companies", "reverse_field": "employees"}. kind o2m, linked list: adds the list field to table, and related_field to related_table, the link back. {"kind": "o2m", "table": "companies", "field": "offices", "related_table": "offices", "related_field": "company"}. kind m2m, many to many: adds the list field to table through a new hidden junction table (<table>_<related_table>, with a link to each side: <table>_id and <related_table>_id for id keys); reverse_field adds the list on related_table. {"kind": "m2m", "table": "articles", "field": "tags", "related_table": "tags"}. users may be the related_table of m2o and m2m, without reverse_field.'],
        'update_relation' => ['call' => [RelationsController::class, 'update'], 'path' => 'table field', 'body' => 'schema meta',
            'description' => 'Change a relation, named by the table and field that hold its link: the link to one itself, the field of related_table behind a linked list (relation.many_field), or a junction field of a many to many (relation.junction). schema.on_delete replaces what deleting the linked entry does. meta.one_field names the reverse list on the other table, added or, with null, removed; meta.sort_field orders a list by a whole number field of this table; meta.one_deselect_action is what taking an entry out of a list does to it: nullify (unlink) or delete.'],
        'query_entries' => ['call' => [EntriesController::class, 'index'], 'path' => 'table', 'query' => 'fields filter search sort limit offset counts',
            'description' => 'Read the entries of a table. Answers {data, meta}; meta only with counts.'],
        'get_entry' => ['call' => [EntriesController::class, 'show'], 'path' => 'table key', 'query' => 'fields',
            'description' => 'Read one entry by its primary key.'],
        'create_entries' => ['call' => [EntriesController::class, 'store'], 'path' => 'table', 'query' => 'fields', 'body' => 'entries!', 'whole' => 'entries',
            'description' => 'Create entries, all or none, with the entries they link to, and answer them in the order sent. Leave out the primary key unless the table\'s is written by hand. Example: {"table": "contacts", "entries": [{"name": "Ada", "employer": 3}, {"name": "Bo", "employer": {"name": "Initech"}}]}'],
        'update_entries' => ['call' => [EntriesController::class, 'updateMany'], 'path' => 'table', 'query' => 'fields', 'body' => 'keys data entries', 'whole' => 'entries',
            'description' => 'Change entries, all or none: keys with data applies the same changes to each ({"keys": [1, 2], "data": {"city": "Paris"}}); entries is a list where each carries its primary key with its own changes. Only the fields sent change. Answers the entries.'],
        'delete_entries' => ['call' => [EntriesController::class, 'destroyMany'], 'path' => 'table', 'body' => 'keys!', 'whole' => 'keys',
            'description' => 'Delete entries by primary key, for good. Entries that link to them follow the link\'s on_delete; a link that refuses it is an error naming its field.'],
    ];

    private const READ_ONLY = ['get_schema', 'query_entries', 'get_entry'];

    // Writes that keep every value already there.
    private const ADDITIVE = ['create_table', 'create_fields', 'create_relation', 'reorder_fields'];

    private const FILLED = ['date-created', 'date-updated', 'user-created', 'user-updated'];

    private array $tool;

    public function __construct(string $name)
    {
        $this->tool = self::TOOLS[$name];
        $this->name = $name;
        $this->title = Str::headline($name);
        $this->description = $this->tool['description'];
    }

    public function handle()
    {
        return DataTool::answer(fn (object $arguments) => $this->run($arguments));
    }

    public function toArray(): array
    {
        $properties = $required = [];
        foreach ($this->arguments() as $place => $specs) {
            foreach ($specs as $spec) {
                $key = rtrim($spec, '!');
                $properties[$key] = $this->argument($key);
                if ($place === 'path' || str_ends_with($spec, '!')) {
                    $required[] = $key;
                }
            }
        }
        $read = in_array($this->name, self::READ_ONLY, true);
        $tool = parent::toArray();
        $tool['inputSchema'] = ['type' => 'object', 'properties' => (object) $properties, 'additionalProperties' => false];
        if ($required) {
            $tool['inputSchema']['required'] = $required;
        }
        $tool['outputSchema'] = ['type' => 'object', 'required' => ['result'], 'properties' => ['result' => $this->result()]];
        $tool['annotations'] = ['readOnlyHint' => $read, 'openWorldHint' => false];
        if (! $read) {
            // A nested write in create_entries can change, move or delete entries it links to.
            $tool['annotations']['destructiveHint'] = ! in_array($this->name, self::ADDITIVE, true);
        }

        return $tool;
    }

    /** @return array{path: list<string>, query: list<string>, body: list<string>} */
    private function arguments(): array
    {
        return array_map(fn (string $place) => array_values(array_filter(explode(' ', $this->tool[$place] ?? ''))), ['path' => 'path', 'query' => 'query', 'body' => 'body']);
    }

    private function run(object $input): mixed
    {
        $arguments = $this->arguments();
        $names = array_map(fn (string $spec) => rtrim($spec, '!'), array_merge(...array_values($arguments)));
        $unknown = array_diff(array_keys((array) $input), $names);
        abort_if($unknown !== [], 422, 'Unknown arguments: '.implode(', ', $unknown));
        foreach ([...$arguments['path'], ...$arguments['query'], ...$arguments['body']] as $spec) {
            $key = rtrim($spec, '!');
            abort_if((in_array($spec, $arguments['path'], true) || str_ends_with($spec, '!')) && ! isset($input->$key), 422, "Supply $key.");
        }

        $parameters = [];
        foreach ($arguments['path'] as $key) {
            $value = $input->$key;
            abort_unless(is_string($value) || is_int($value), 422, "Send $key as text.");
            $parameters[] = (string) $value;
        }
        if ($this->name === 'get_schema') {
            return $this->tables($input->tables ?? null);
        }
        $query = [];
        foreach ($arguments['query'] as $key) {
            if (isset($input->$key)) {
                $query[$key] = match ($key) {
                    'filter' => json_encode($input->filter, JSON_THROW_ON_ERROR),
                    'counts' => null,
                    default => $input->$key,
                };
            }
        }
        if (($input->counts ?? false) === true) {
            $query['meta'] = '*';
        }
        if ($arguments['body'] !== [] || $arguments['query'] !== []) {
            array_unshift($parameters, DataTool::request(array_filter($query, fn ($value) => $value !== null), $this->body($input, $arguments['body'])));
        }

        [$controller, $method] = $this->tool['call'];
        $result = app($controller)->callAction($method, $parameters);
        if ($result instanceof HttpResponse) {
            $result = $result->getStatusCode() === 204 ? null : json_decode($result->getContent(), flags: JSON_THROW_ON_ERROR);
        }

        return $this->answer($result);
    }

    // The route's body: the argument named `whole` when it is sent, else an object of the body arguments sent.
    private function body(object $input, array $specs): mixed
    {
        if ($specs === []) {
            return null;
        }
        $whole = $this->tool['whole'] ?? null;
        $sent = array_intersect_key((array) $input, array_flip(array_map(fn (string $spec) => rtrim($spec, '!'), $specs)));
        if ($whole !== null && isset($input->$whole)) {
            abort_if(count($sent) > 1, 422, 'Send '.implode(' and ', array_keys(array_diff_key($sent, [$whole => true]))).", or $whole, not both.");

            return $this->name === 'reorder_fields' && is_array($input->fields)
                ? array_map(fn ($field, int $index) => ['field' => $field, 'meta' => ['sort' => $index + 1]], $input->fields, array_keys($input->fields))
                : $input->$whole;
        }

        return (object) $sent;
    }

    // What the route answered, as the tool answers it: entries as they are, the structure compact.
    private function answer(mixed $result): mixed
    {
        if ($result === null || $this->name === 'query_entries') {
            return $result;
        }
        $data = is_array($result) ? $result['data'] : $result->data;
        $plain = json_decode(json_encode($data, JSON_THROW_ON_ERROR), true);

        return match ($this->name) {
            'create_table', 'update_table' => self::table($plain, true),
            'create_fields', 'reorder_fields' => self::fields($plain),
            'update_field' => self::fields([$plain]),
            'create_relation' => array_map(self::relation(...), $plain),
            'update_relation' => self::relation($plain),
            default => $data,
        };
    }

    private function tables(mixed $keys): array
    {
        abort_unless($keys === null || (is_array($keys) && array_filter($keys, 'is_string') === $keys), 422, 'Send tables as a list of table keys.');
        $tables = array_column(app(SchemaController::class)->show()['data']['tables'], null, 'table');
        if ($keys === null || $keys === []) {
            return array_values(array_map(fn (array $table) => self::table($table, false), $tables));
        }

        return array_map(fn (string $key) => self::table($tables[$key] ?? abort(404, "There is no table $key."), true), array_values(array_unique($keys)));
    }

    // A table as get_schema shows it: its key, display names and note; with its fields, its primary key and the
    // settings an entry writer needs (archive, sort, display template).
    private static function table(array $table, bool $withFields): array
    {
        $meta = $table['meta'] ?? [];
        $answer = array_filter([
            'table' => $table['table'],
            'names' => $meta['translations'] ?? null,
            'note' => $meta['note'] ?? null,
            'hidden' => ($meta['hidden'] ?? false) ?: null,
            'read_only' => DeclaredTables::find($table['table']) !== null && ! DeclaredTables::find($table['table'])['writable'] ? true : null,
        ], fn ($value) => $value !== null);
        if (! $withFields) {
            return $answer;
        }
        $primary = array_values(array_filter($table['fields'], fn (array $field) => $field['schema']['is_primary_key'] ?? false))[0]['field'] ?? null;

        return [...$answer, ...array_filter([
            'primary_key' => $primary,
            'display_template' => $meta['display_template'] ?? null,
            'sort_field' => $meta['sort_field'] ?? null,
            'archive_field' => $meta['archive_field'] ?? null,
            'archive_value' => isset($meta['archive_field']) ? $meta['archive_value'] : null,
            'unarchive_value' => isset($meta['archive_field']) ? $meta['unarchive_value'] : null,
        ], fn ($value) => $value !== null), 'fields' => self::fields($table['fields'])];
    }

    // Fields by key, each with what a writer needs: type, whether it must be sent or left out, choices and relation.
    private static function fields(array $fields): array
    {
        $answer = [];
        foreach ($fields as $field) {
            $schema = $field['schema'];
            $special = $field['meta']['special'] ?? [];
            $filled = array_intersect($special, self::FILLED) !== [];
            $choices = $field['meta']['options']['choices'] ?? null;
            $answer[$field['field']] = array_filter([
                'type' => $field['type'],
                'primary_key' => ($schema['is_primary_key'] ?? false) ?: null,
                'required' => $schema !== null && ! $schema['is_nullable'] && $schema['default_value'] === null && ! $schema['has_auto_increment']
                    && ! $filled && ! in_array('uuid', $special, true) ?: null,
                'filled_by_server' => $filled ?: null,
                'unique' => ($schema['is_unique'] ?? false) && ! $schema['is_primary_key'] ?: null,
                'note' => $field['meta']['note'] ?? null,
                'names' => $field['meta']['translations'] ?? null,
                'choices' => is_array($choices) ? array_column($choices, 'value') : null,
                'relation' => $field['relation'],
            ], fn ($value) => $value !== null);
        }

        return $answer;
    }

    private static function relation(array $relation): array
    {
        return array_filter([
            'table' => $relation['table'],
            'field' => $relation['field'],
            'related_table' => $relation['related_table'],
            'on_delete' => $relation['schema']['on_delete'] ?? null,
            ...array_intersect_key($relation['meta'] ?? [], array_flip(['one_field', 'junction_field', 'sort_field', 'one_deselect_action'])),
        ], fn ($value) => $value !== null);
    }

    private function argument(string $key): array
    {
        $string = ['type' => 'string'];
        $tableKey = $string + ['pattern' => '^[a-z][a-z0-9_]{0,61}$'];
        $fieldKey = $string + ['pattern' => '^[a-z][a-z0-9_]{0,62}$'];
        $fieldOrNull = ['type' => ['string', 'null']] + $fieldKey;
        $entryKey = ['type' => ['integer', 'string']];
        $translations = fn (array $names) => ['type' => 'array', 'maxItems' => 100, 'items' => ['type' => 'object', 'required' => ['language'], 'additionalProperties' => false,
            'properties' => ['language' => $string + ['description' => 'Such as en or pt-PT.'], ...array_fill_keys($names, ['type' => ['string', 'null']])]]];
        $fieldMeta = ['type' => 'object', 'additionalProperties' => false, 'description' => 'How the field is shown and edited.', 'properties' => [
            'interface' => ['type' => ['string', 'null'], 'description' => 'input, input-multiline, boolean, datetime, select-dropdown, select-multiple-dropdown…'],
            'options' => ['type' => ['object', 'null'], 'description' => 'The interface\'s settings: a select\'s {"choices": [{"text", "value", "color"}]}.'],
            'special' => ['type' => ['array', 'null'], 'items' => $string, 'description' => 'date-created or date-updated on a date field: filled by the server.'],
            'note' => ['type' => ['string', 'null']], 'translations' => $translations(['translation']), 'hidden' => ['type' => 'boolean'],
            'readonly' => ['type' => 'boolean'], 'width' => ['enum' => ['half', 'full', 'fill']], 'sort' => ['type' => ['integer', 'null']],
            'display' => ['type' => ['string', 'null']], 'display_options' => ['type' => ['object', 'null']],
        ]];
        $newField = ['type' => 'object', 'required' => ['field', 'type'], 'additionalProperties' => false, 'properties' => [
            'field' => $fieldKey,
            'type' => ['enum' => array_keys(Columns::TYPES), 'description' => 'string: text up to max_length (255); text: long text; decimal: exact number; timestamp: date and time with a zone; dateTime: without.'],
            'schema' => ['type' => 'object', 'additionalProperties' => false, 'properties' => [
                'is_nullable' => ['type' => 'boolean', 'default' => true, 'description' => 'false makes the field required.'],
                'default_value' => ['description' => 'A value of the type; now() for a date or time, gen_random_uuid() for a uuid.'],
                'max_length' => ['type' => 'integer', 'minimum' => 1, 'description' => 'string only.'],
                'numeric_precision' => ['type' => 'integer', 'description' => 'decimal only: digits in all (10).'],
                'numeric_scale' => ['type' => 'integer', 'description' => 'decimal only: digits after the point (5).'],
                'is_unique' => ['type' => 'boolean'], 'is_indexed' => ['type' => 'boolean'],
            ]],
            'meta' => $fieldMeta,
        ]];
        $fields = ['type' => 'array', 'items' => $string, 'minItems' => 1, 'description' => 'The fields to return. Dot paths read through relations: ["name", "employer.name", "tags.tags_id.name"]. By default every field of the table, with relations as keys.'];
        $entries = ['type' => 'array', 'minItems' => 1, 'maxItems' => 1000];

        return match ("$this->name.$key") {
            'create_table.fields' => ['type' => 'array', 'maxItems' => 200, 'items' => $newField],
            'create_fields.fields' => ['type' => 'array', 'minItems' => 1, 'maxItems' => 200, 'items' => $newField],
            'reorder_fields.fields' => ['type' => 'array', 'minItems' => 1, 'items' => $fieldKey],
            'create_table.meta', 'update_table.meta' => ['type' => 'object', 'additionalProperties' => false, 'properties' => [
                'translations' => $translations(['singular', 'plural']) + ['description' => 'Display names per language.'],
                'note' => ['type' => ['string', 'null']], 'icon' => ['type' => ['string', 'null']], 'color' => ['type' => ['string', 'null']],
                'display_template' => ['type' => ['string', 'null']], 'hidden' => ['type' => 'boolean'], 'sort' => ['type' => ['integer', 'null'], 'description' => 'Place in the sidebar.'],
                'sort_field' => $fieldOrNull + ['description' => 'The field entries are sorted by when no sort is asked.'],
                'archive_field' => $fieldOrNull + ['description' => 'The field that marks an entry archived.'],
                'archive_value' => ['type' => ['string', 'null']], 'unarchive_value' => ['type' => ['string', 'null']],
            ]],
            'update_field.meta', 'create_relation.meta' => $fieldMeta,
            'update_field.schema' => ['type' => 'object', 'additionalProperties' => false, 'properties' => array_intersect_key($newField['properties']['schema']['properties'],
                array_flip(['is_nullable', 'default_value', 'max_length', 'is_unique', 'is_indexed']))],
            'create_relation.schema' => ['type' => 'object', 'additionalProperties' => false, 'description' => 'm2o only.',
                'properties' => ['is_nullable' => ['type' => 'boolean', 'description' => 'false makes the link required.']]],
            'update_relation.schema' => ['type' => 'object', 'additionalProperties' => false, 'required' => ['on_delete'], 'properties' => ['on_delete' => $this->argument('on_delete')]],
            'update_relation.meta' => ['type' => 'object', 'additionalProperties' => false, 'properties' => [
                'one_field' => $fieldOrNull, 'sort_field' => $fieldOrNull,
                'one_deselect_action' => $this->argument('one_deselect_action')]],
            'create_entries.entries' => $entries + ['items' => ['type' => 'object'], 'description' => 'Each entry as {field: value}.'],
            'update_entries.entries' => $entries + ['items' => ['type' => 'object'], 'description' => 'Each with its primary key and the fields to change.'],
            'update_entries.data' => ['type' => 'object', 'description' => 'The fields to change, with their new values.'],
            default => match ($key) {
                'table' => $tableKey + ['description' => 'Table key from get_schema.'],
                'field' => $fieldKey,
                'related_table', 'junction_table' => $tableKey,
                'reverse_field', 'related_field', 'sort_field' => $fieldKey,
                'tables' => ['type' => 'array', 'items' => $tableKey, 'maxItems' => 50],
                'primary_key' => ['type' => 'object', 'additionalProperties' => false, 'properties' => ['field' => $fieldKey + ['default' => 'id'],
                    'type' => ['enum' => ['integer', 'bigInteger', 'uuid', 'string'], 'default' => 'integer']]],
                'optional_fields' => ['type' => 'object', 'additionalProperties' => false, 'description' => 'For each ready-made field wanted, its key.',
                    'properties' => array_fill_keys(['archive', 'sort', 'date_created', 'date_updated', 'user_created', 'user_updated'], $fieldKey)],
                'kind' => ['enum' => ['m2o', 'o2m', 'm2m']],
                'on_delete' => ['enum' => Relations::ACTIONS, 'description' => 'What deleting the linked entry does to the entries that link to it: SET NULL unlinks them (default), CASCADE deletes them, RESTRICT and NO ACTION refuse the delete.'],
                'one_deselect_action' => ['enum' => Relations::DESELECT],
                'key' => $entryKey + ['description' => 'The entry\'s primary key.'],
                'keys' => ['type' => 'array', 'items' => $entryKey, 'minItems' => 1, 'maxItems' => 1000, 'description' => 'Primary keys of existing entries.'],
                'fields' => $fields,
                'filter' => ['type' => 'object', 'description' => <<<'TEXT'
                    {field: {operator: value}}; a bare value means _eq, several operators all apply, and _and and _or take a list of filters. Every type takes _eq _neq _in _nin _null _nnull (boolean: no _in _nin; json: only _null _nnull); numbers, dates and times also _lt _lte _gt _gte _between ([low, high]); text also _contains _icontains _starts_with _empty. A relation takes a filter on its table's fields; through a list, an entry matches when one linked entry does. Example: {"employer": {"industry": {"_eq": "software"}}, "city": {"_in": ["London", "Paris"]}}
                    TEXT],
                'search' => $string + ['maxLength' => 1000, 'description' => 'Entries with this text in any text field, in any case.'],
                'sort' => ['type' => 'array', 'items' => $string, 'description' => 'Field keys of this table, - first for descending: ["-date_created", "name"].'],
                'limit' => ['type' => 'integer', 'minimum' => 0, 'maximum' => 1000, 'default' => 100],
                'offset' => ['type' => 'integer', 'minimum' => 0, 'default' => 0],
                'counts' => ['type' => 'boolean', 'description' => 'Also answer meta.total_count (entries in the table) and meta.filter_count (entries the filter and search match).'],
            },
        };
    }

    private function result(): array
    {
        $field = ['type' => 'object', 'required' => ['type'], 'properties' => ['type' => ['type' => 'string'], 'relation' => ['type' => 'object']]];
        $fields = ['type' => 'object', 'additionalProperties' => $field];
        $table = ['type' => 'object', 'required' => ['table'], 'properties' => ['table' => ['type' => 'string'], 'primary_key' => ['type' => 'string'], 'fields' => $fields]];
        $relation = ['type' => 'object', 'required' => ['table', 'field', 'related_table'], 'properties' => ['table' => ['type' => 'string'], 'field' => ['type' => 'string'], 'related_table' => ['type' => ['string', 'null']]]];
        $entries = ['type' => 'array', 'items' => ['type' => 'object']];

        return match ($this->name) {
            'get_schema' => ['type' => 'array', 'items' => $table],
            'create_table', 'update_table' => ['required' => ['table', 'primary_key', 'fields']] + $table,
            'create_fields', 'update_field', 'reorder_fields' => $fields,
            'create_relation' => ['type' => 'array', 'items' => $relation],
            'update_relation' => $relation,
            'query_entries' => ['type' => 'object', 'required' => ['data'], 'properties' => ['data' => $entries,
                'meta' => ['type' => 'object', 'properties' => ['total_count' => ['type' => 'integer'], 'filter_count' => ['type' => 'integer']]]]],
            'get_entry' => ['type' => 'object'],
            'create_entries', 'update_entries' => $entries,
            'delete_table', 'delete_field', 'delete_entries' => ['type' => 'null'],
        };
    }
}
