<?php

namespace App;

use Illuminate\Http\Request;
use Illuminate\Pagination\Paginator;
use Symfony\Component\HttpFoundation\Response;

class DataOperations
{
    public const CATALOG = [
        ['list_models', EntityTypes::class, 'index', '', '', 'Discover model keys and display labels. Use get_model for the attributes of a chosen model.'],
        ['get_model', EntityTypes::class, 'show', 'type', '', 'Inspect one model before writing entities. Returns ordered attributes with their keys, kinds, constraints and relation settings.'],
        ['create_model', EntityTypes::class, 'store', '', 'key! label plural_label icon', 'Create an entity model.'],
        ['update_model', EntityTypes::class, 'update', 'type', 'label plural_label icon', 'Change a model’s labels or icon. The model key stays stable. Returns the updated definition.'],
        ['delete_model', EntityTypes::class, 'destroy', 'type', '', 'Delete an empty model. Archived records and incoming attribute definitions can prevent deletion.'],
        ['create_attribute', EntityFields::class, 'store', 'type', 'key! kind! label required unique settings', 'Define an attribute. For choices use settings.options. For relations supply label, direction, target_type and many in settings.'],
        ['update_attribute', EntityFields::class, 'update', 'type field', 'label required unique settings', 'Patch an attribute’s label, settings or constraints. Its key and kind stay stable. Existing values must satisfy the new definition.'],
        ['reorder_attributes', EntityFields::class, 'reorder', 'type', 'keys!', 'Set display order by supplying every attribute key once. Returns the ordered definitions.'],
        ['delete_attribute', EntityFields::class, 'destroy', 'type field', '', 'Remove an attribute definition. Existing values are retained.'],
        ['query_entities', Entities::class, 'query', '', 'type page sort order properties related name name_mode state archived_after archived_before comparisons', 'Find entities by name, exact properties, typed comparisons or connected entity. Returns data, page and next_page. Follow next_page until null.'],
        ['get_entity', Entities::class, 'readEntity', 'entity', 'include_archived', 'Read one entity by numeric ID. Set include_archived to inspect a hidden record. Returns properties and visible links.'],
        ['create_entity', Entities::class, 'store', '', 'type! name! properties related', 'Create an entity. Set relation attributes by target ID or array of IDs.'],
        ['update_entity', Entities::class, 'update', 'entity', 'name properties related', 'Patch the name or supplied properties. Each supplied relation attribute replaces its links. Omitted keys retain their values. Returns the updated entity.'],
        ['archive_entity', Entities::class, 'destroy', 'entity', '', 'Hide an entity and its incident relations.'],
        ['restore_entity', Entities::class, 'restore', 'entity', '', 'Restore an archived entity by ID. Find its ID with query_entities using archived state. Links to active endpoints become visible again.'],
        ['list_relations', Relations::class, 'index', '', 'entity_id label direction page', 'List visible relations with optional endpoint filters.'],
        ['get_relation', Relations::class, 'show', 'relation', '', 'Read a link by relation ID. Returns its source and target entity IDs, label and properties.'],
        ['create_relation', Relations::class, 'store', '', 'from_entity_id! label! to_entity_id! properties', 'Connect two active entities. Reusing the same endpoints and label merges properties.'],
        ['update_relation', Relations::class, 'update', 'relation', 'properties', 'Merge properties into a relation.'],
        ['delete_relation', Relations::class, 'destroy', 'relation', '', 'Permanently remove the link by relation ID. Required relation attributes can block removal.'],

        ['upsert_entity', Entities::class, 'upsert', '', 'type! match! name properties related', 'Import by a declared unique attribute. Creates a record when absent (name required) or patches the active match. Archived matches conflict. Returns outcome and entity.'],
        ['batch_read', Batches::class, 'read', '', 'operations!', 'Fetch independent reads together. Returns named results with data or a per-operation error. Each query has its own pagination.'],
        ['batch_write', Batches::class, 'write', '', 'idempotency_key! operations!', 'Commit related changes together. Schema edits run first, then entity creates/upserts, then links and remaining edits. Supply local refs for new IDs. A failure rolls back every write. Retry the same payload and key within 24 hours for the original results.'],
    ];

    public static function readOnly(string $name): bool
    {
        return in_array($name, ['list_models', 'get_model', 'query_entities', 'get_entity', 'list_relations', 'get_relation', 'batch_read'], true);
    }

    public static function run(array $operation, object $input): mixed
    {
        [, $controller, $method, $path, $body] = $operation;
        $arguments = clone $input;
        $parameters = [];
        foreach (array_filter(explode(' ', $path)) as $key) {
            $value = $arguments->$key ?? null;
            $valid = in_array($key, ['entity', 'relation'], true) ? is_int($value) && $value > 0
                : is_string($value) && preg_match('/^[a-z][a-z0-9_]{0,63}$/D', $value);
            abort_unless($valid, 422, "Invalid $key.");
            $parameters[] = (string) $value;
            unset($arguments->$key);
        }
        $allowed = array_map(fn ($key) => rtrim($key, '!'), explode(' ', $body));
        $unknown = array_diff(array_keys((array) $arguments), $allowed);
        abort_if($unknown, 422, 'Unknown arguments: '.implode(', ', $unknown));
        if ($body !== '') {
            $request = Request::create('/', 'POST', server: ['CONTENT_TYPE' => 'application/json'],
                content: json_encode($arguments, JSON_THROW_ON_ERROR));
            $request->setUserResolver(request()->getUserResolver());
            array_unshift($parameters, $request);
        }
        $result = app($controller)->callAction($method, $parameters);
        if ($result instanceof Paginator) {
            return ['data' => $result->items(), 'page' => $result->currentPage(),
                'next_page' => $result->hasMorePages() ? $result->currentPage() + 1 : null];
        }
        if ($result instanceof Response) {
            return $result->getStatusCode() === 204 ? null : json_decode($result->getContent(), flags: JSON_THROW_ON_ERROR);
        }
        return $result;
    }
}
