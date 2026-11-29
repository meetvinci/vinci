<?php

namespace App\Mcp;

use App\Entities;
use App\EntityFields;
use App\EntityTypes;
use App\Relations;
use Laravel\Mcp\Server;

class DataServer extends Server
{
    public int $defaultPaginationLength = 50;
    protected string $name = 'Vinci Data';
    protected string $instructions = 'Use list_models and get_model to inspect the schema. Queries return pages of up to 50 records.';

    protected function boot(): void
    {
        // Required arguments carry a trailing !. Route arguments are separate from the JSON body.
        $operations = [
            ['list_models', EntityTypes::class, 'index', '', '', 'List all entity models.'],
            ['get_model', EntityTypes::class, 'show', 'type', '', 'Read a model with its ordered attributes.'],
            ['create_model', EntityTypes::class, 'store', '', 'key! label plural_label icon', 'Create an entity model.'],
            ['update_model', EntityTypes::class, 'update', 'type', 'label plural_label icon', 'Edit model display metadata.'],
            ['delete_model', EntityTypes::class, 'destroy', 'type', '', 'Remove an empty model.'],
            ['create_attribute', EntityFields::class, 'store', 'type', 'key! kind! label required settings', 'Define an attribute. For choices use settings.options. For relations supply label, direction, target_type and many in settings.'],
            ['update_attribute', EntityFields::class, 'update', 'type field', 'label required settings', 'Change attribute settings or label.'],
            ['reorder_attributes', EntityFields::class, 'reorder', 'type', 'keys!', 'Supply every attribute key once in display order.'],
            ['delete_attribute', EntityFields::class, 'destroy', 'type field', '', 'Remove an attribute definition. Existing values are retained.'],
            ['query_entities', Entities::class, 'query', '', 'type page sort order properties related', 'Find entities by model, exact properties or a related entity. related accepts entity_id, label and direction.'],
            ['get_entity', Entities::class, 'show', 'entity', '', 'Read an active entity and its links.'],
            ['create_entity', Entities::class, 'store', '', 'type! name! properties related', 'Create an entity. Set relation attributes by target ID or array of IDs.'],
            ['update_entity', Entities::class, 'update', 'entity', 'name properties related', 'Patch an entity, retaining omitted properties.'],
            ['archive_entity', Entities::class, 'destroy', 'entity', '', 'Hide an entity and its incident relations.'],
            ['restore_entity', Entities::class, 'restore', 'entity', '', 'Restore an archived entity and links to active entities.'],
            ['list_relations', Relations::class, 'index', '', 'entity_id label direction page', 'List visible relations with optional endpoint filters.'],
            ['get_relation', Relations::class, 'show', 'relation', '', 'Read a visible relation.'],
            ['create_relation', Relations::class, 'store', '', 'from_entity_id! label! to_entity_id! properties', 'Connect two active entities. Reusing the same endpoints and label merges properties.'],
            ['update_relation', Relations::class, 'update', 'relation', 'properties', 'Merge properties into a relation.'],
            ['delete_relation', Relations::class, 'destroy', 'relation', '', 'Disconnect two entities.'],
        ];
        foreach ($operations as $operation) {
            $this->tools[] = new DataTool(...$operation);
        }
    }
}
