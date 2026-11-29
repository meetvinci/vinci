<?php

namespace App;

use Illuminate\Http\Request;
use Illuminate\Pagination\Paginator;
use Symfony\Component\HttpFoundation\Response;

class DataOperations
{
    public const CATALOG = [
        ['list_tables', EntityTypes::class, 'index', '', '', 'Discover table keys and display labels. Use get_table for the fields of a chosen table.'],
        ['get_table', EntityTypes::class, 'show', 'table_key', '', 'Inspect one table before writing entries. Returns ordered fields with their keys, kinds, constraints and relation settings.'],
        ['create_table', EntityTypes::class, 'store', '', 'table_key! label plural_label icon', 'Create a table in the data model to track a category such as projects or clients.'],
        ['update_table', EntityTypes::class, 'update', 'table_key', 'label plural_label icon', 'Change a table’s labels or icon. The table key stays stable. Returns the updated definition.'],
        ['delete_table', EntityTypes::class, 'destroy', 'table_key', '', 'Delete an empty table. Archived entries and incoming field definitions can prevent deletion.'],
        ['create_field', EntityFields::class, 'store', 'table_key', 'field_key! kind! label required unique settings', 'Add a field to every entry in one table. For a relation field, supply settings.label, direction, target_table_key and many.'],
        ['update_field', EntityFields::class, 'update', 'table_key field_key', 'label required unique settings', 'Change a field label, settings or constraints for every entry in one table. Existing values must satisfy the change.'],
        ['reorder_fields', EntityFields::class, 'reorder', 'table_key', 'field_keys!', 'Set display order by supplying every field key once. Returns the ordered definitions.'],
        ['delete_field', EntityFields::class, 'destroy', 'table_key field_key', '', 'Remove a field definition. Existing values are retained.'],
        ['query_entries', Entities::class, 'query', '', 'table_key page sort order values related name name_mode state archived_after archived_before comparisons', 'Find entries by name, exact values, typed comparisons or connected entry. Returns data, page and next_page. Follow next_page until null.'],
        ['get_entry', Entities::class, 'readEntity', 'entry_id', 'include_archived', 'Read one entry by numeric ID. Set include_archived to inspect a hidden entry. Returns values and visible links.'],
        ['create_entry', Entities::class, 'store', '', 'table_key! name! values related', 'Create an entry. Set relation fields by target ID or array of IDs.'],
        ['update_entry', Entities::class, 'update', 'entry_id', 'name values related', 'Change the supplied values on one entry. Each supplied relation field replaces its connections. Omitted fields keep their values.'],
        ['archive_entry', Entities::class, 'destroy', 'entry_id', '', 'Hide an entry and its incident relations.'],
        ['restore_entry', Entities::class, 'restore', 'entry_id', '', 'Restore an archived entry by ID. Find its ID with query_entries using archived state. Links to active endpoints become visible again.'],
        ['list_relations', Relations::class, 'index', '', 'entry_id label direction page', 'List visible relations with optional endpoint filters.'],
        ['get_relation', Relations::class, 'show', 'relation_id', '', 'Read a link by relation ID. Returns its source and target entry IDs, label and values.'],
        ['create_relation', Relations::class, 'store', '', 'from_entry_id! label! to_entry_id! values', 'Save a directed relation between two active entries. The same endpoints and label reuse the relation and merge its values.'],
        ['update_relation', Relations::class, 'update', 'relation_id', 'values', 'Merge values into a relation.'],
        ['delete_relation', Relations::class, 'destroy', 'relation_id', '', 'Permanently remove the link by relation ID. Required relation fields can block removal.'],

        ['upsert_entry', Entities::class, 'upsert', '', 'table_key! match! name values related', 'Import by a declared unique field. Creates an entry when absent (name required) or patches the active match. Archived matches conflict. Returns outcome and entry.'],
        ['batch_read', Batches::class, 'read', '', 'operations!', 'Fetch independent reads together. Returns named results with data or a per-operation error. Each query has its own pagination.'],
        ['batch_write', Batches::class, 'write', '', 'idempotency_key! operations!', 'Commit related changes together. Schema edits run first, then entry creates/upserts, then links and remaining edits. Supply local refs for new IDs. A failure rolls back every write. Retry the same payload and key within 24 hours for the original results.'],
    ];

    public static function readOnly(string $name): bool
    {
        return in_array($name, ['list_tables', 'get_table', 'query_entries', 'get_entry', 'list_relations', 'get_relation', 'batch_read'], true);
    }

    public static function run(array $operation, object $input): mixed
    {
        [$name, $controller, $method, $path, $body] = $operation;
        $arguments = clone $input;
        $parameters = [];
        foreach (array_filter(explode(' ', $path)) as $key) {
            $value = $arguments->$key ?? null;
            $valid = in_array($key, ['entry_id', 'relation_id'], true) ? is_int($value) && $value > 0
                : is_string($value) && preg_match('/^[a-z][a-z0-9_]{0,63}$/D', $value);
            abort_unless($valid, 422, "Invalid $key.");
            $parameters[] = (string) $value;
            unset($arguments->$key);
        }
        $allowed = [];
        foreach (array_filter(explode(' ', $body)) as $spec) {
            $key = rtrim($spec, '!');
            abort_if(str_ends_with($spec, '!') && !isset($arguments->$key), 422, "Supply $key.");
            $allowed[] = $key;
        }
        $unknown = array_diff(array_keys((array) $arguments), $allowed);
        abort_if($unknown, 422, 'Unknown arguments: '.implode(', ', $unknown));
        if ($body !== '') {
            $arguments = DataToolPayload::arguments($name, $arguments);
            $request = Request::create('/', 'POST', server: ['CONTENT_TYPE' => 'application/json'],
                content: json_encode($arguments, JSON_THROW_ON_ERROR));
            $request->setUserResolver(request()->getUserResolver());
            array_unshift($parameters, $request);
        }
        $result = app($controller)->callAction($method, $parameters);
        if ($result instanceof Paginator) {
            $result = ['data' => $result->items(), 'page' => $result->currentPage(),
                'next_page' => $result->hasMorePages() ? $result->currentPage() + 1 : null];
        }
        if ($result instanceof Response) {
            $result = $result->getStatusCode() === 204 ? null : json_decode($result->getContent(), flags: JSON_THROW_ON_ERROR);
        }
        return DataToolPayload::result($name, $result);
    }
}
