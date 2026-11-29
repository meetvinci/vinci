<?php

namespace App\Mcp;

use App\Batches;
use App\DataOperations;
use Illuminate\Database\RecordNotFoundException;
use Illuminate\Validation\ValidationException;
use Laravel\Mcp\Response;
use Laravel\Mcp\Server\Tool;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

class DataTool extends Tool
{
    public function __construct(private array $operation)
    {
        $this->name = $operation[0];
        $this->title = \Illuminate\Support\Str::headline($this->name);
        $this->description = $operation[5];
    }

    public function toArray(): array
    {
        $properties = [];
        $required = [];
        foreach (array_filter(explode(' ', trim($this->operation[3].' '.$this->operation[4]))) as $spec) {
            $key = rtrim($spec, '!');
            $properties[$key] = $this->argument($key);
            if (str_ends_with($spec, '!') || in_array($key, explode(' ', $this->operation[3]), true)) {
                $required[] = $key;
            }
        }
        $read = DataOperations::readOnly($this->name);
        $tool = parent::toArray();
        $tool['inputSchema'] = ['type' => 'object', 'properties' => (object) $properties, 'additionalProperties' => false];
        if ($required) {
            $tool['inputSchema']['required'] = $required;
        }
        $record = ['type' => 'object', 'required' => ['id', 'type', 'name', 'properties', 'related'],
            'properties' => ['id' => ['type' => 'integer'], 'type' => ['type' => 'string'], 'name' => ['type' => 'string'],
                'properties' => ['type' => 'object'], 'related' => ['type' => 'object']]];
        $link = ['type' => 'object', 'required' => ['id', 'from_entity_id', 'to_entity_id', 'label', 'properties'],
            'properties' => ['id' => ['type' => 'integer'], 'from_entity_id' => ['type' => 'integer'], 'to_entity_id' => ['type' => 'integer'],
                'label' => ['type' => 'string'], 'properties' => ['type' => 'object']]];
        $model = ['type' => 'object', 'required' => ['key', 'label', 'plural_label']];
        $attribute = ['type' => 'object', 'required' => ['key', 'kind', 'type', 'label', 'settings', 'required', 'unique']];
        $result = match ($this->name) {
            'list_models' => ['type' => 'array', 'items' => $model],
            'get_model', 'create_model', 'update_model' => $model + ['properties' => ['fields' => ['type' => 'array', 'items' => $attribute]]],
            'create_attribute', 'update_attribute' => $attribute,
            'reorder_attributes' => ['type' => 'array', 'items' => $attribute],
            'get_entity', 'create_entity', 'update_entity', 'restore_entity' => $record,
            'create_relation', 'update_relation', 'get_relation' => $link,
            'delete_model', 'delete_attribute', 'delete_relation', 'archive_entity' => ['type' => 'null'],
            'list_relations', 'query_entities' => ['type' => 'object', 'required' => ['data', 'page', 'next_page'],
                'properties' => ['data' => ['type' => 'array', 'items' => $this->name === 'query_entities' ? $record : $link], 'page' => ['type' => 'integer'], 'next_page' => ['type' => ['integer', 'null']]]],
            'upsert_entity' => ['type' => 'object', 'required' => ['entity', 'outcome'], 'properties' =>
                ['entity' => $record, 'outcome' => ['enum' => ['created', 'updated']]]],
            'batch_read', 'batch_write' => ['type' => 'object', 'required' => ['results'], 'properties' =>
                ['results' => ['type' => 'array', 'items' => ['type' => 'object', 'required' => ['ref']]]]],
        };
        $tool['outputSchema'] = ['type' => 'object', 'required' => ['result'], 'properties' => ['result' => $result]];
        if ($this->name === 'batch_write') {
            $tool['inputSchema']['examples'] = [['idempotency_key' => 'crm-import-42-1', 'operations' => [
                ['op' => 'upsert_entity', 'ref' => 'ada', 'args' => ['type' => 'contact', 'name' => 'Ada', 'match' => ['external_id' => 'P-42']]],
                ['op' => 'upsert_entity', 'ref' => 'acme', 'args' => ['type' => 'company', 'name' => 'Acme', 'match' => ['external_id' => 'C-7']]],
                ['op' => 'create_relation', 'ref' => 'employment', 'args' => ['from_entity_id' => ['ref' => 'ada'], 'label' => 'works_at', 'to_entity_id' => ['ref' => 'acme']]],
            ]]];
        }
        $tool['annotations'] = ['readOnlyHint' => $read, 'openWorldHint' => false];
        if (!$read) {
            $tool['annotations']['destructiveHint'] = !in_array($this->name, ['create_entity', 'create_model', 'create_attribute'], true);
        }
        return $tool;
    }

    private function argument(string $key): array
    {
        $string = ['type' => 'string'];
        $identifier = $string + ['pattern' => '^[a-z][a-z0-9_]{0,63}$'];
        $id = ['type' => 'integer', 'minimum' => 1];
        $object = ['type' => 'object'];
        $direction = $string + ['enum' => ['incoming', 'outgoing'], 'description' => 'Direction relative to the result entity.'];
        return match ($key) {
            'entity', 'entity_id', 'from_entity_id', 'to_entity_id' => $id + ['description' => 'Entity ID from a query or entity write.'],
            'relation' => $id + ['description' => 'Relation ID from list_relations or create_relation.'],
            'type' => $identifier + ['description' => 'Model key from list_models.'],
            'field' => $identifier + ['description' => 'Attribute key from get_model.'],
            'key' => $identifier + ['description' => 'Immutable API key, such as company or external_id.'],
            'kind' => $string + ['enum' => ['text', 'number', 'boolean', 'date', 'datetime', 'url', 'select', 'multi_select', 'relation']],
            'required' => ['type' => 'boolean', 'description' => 'Require a value on every entity, including existing records.'],
            'unique' => ['type' => 'boolean', 'description' => 'Enforce distinct non-null scalar values across active and archived records of this model. Enables upsert_entity.'],
            'include_archived' => ['type' => 'boolean', 'default' => false],
            'keys' => ['type' => 'array', 'items' => $identifier, 'uniqueItems' => true, 'description' => 'All attribute keys from get_model, in the desired order.'],
            'settings' => $object + ['description' => 'For select and multi_select supply options. For relation supply all four link settings.',
                'properties' => ['options' => ['type' => 'array', 'items' => $object + ['properties' => ['value' => $string, 'label' => $string, 'color' => $string], 'required' => ['value', 'label']]],
                    'target_type' => $identifier, 'direction' => $direction, 'label' => $identifier, 'many' => ['type' => 'boolean']]],
            'properties' => $object + ['description' => $this->name === 'query_entities' ? 'Exact JSON values to match by property key.' : 'JSON values keyed by scalar attribute or extra property. Omitted keys retain their values on update.'],
            'match' => $object + ['minProperties' => 1, 'maxProperties' => 1, 'description' => 'One declared unique attribute and its non-null value, e.g. {"external_id":"P-42"}.'],
            'related' => $this->name === 'query_entities'
                ? $object + ['properties' => ['entity_id' => $id, 'label' => $identifier, 'direction' => $direction], 'required' => ['entity_id'], 'additionalProperties' => false]
                : $object + ['description' => 'Map each relation attribute key to an entity ID or null (single) or an array of IDs (many). Each supplied key replaces its current links.'],
            'comparisons' => ['type' => 'array', 'maxItems' => 20, 'description' => 'AND filters on the specified model’s number, date or datetime attributes.',
                'items' => $object + ['properties' => ['field' => $identifier, 'op' => $string + ['enum' => ['lt', 'lte', 'gt', 'gte']], 'value' => ['type' => ['number', 'string']]],
                    'required' => ['field', 'op', 'value'], 'additionalProperties' => false]],
            'state' => $string + ['enum' => ['active', 'archived', 'all'], 'default' => 'active'],
            'name_mode' => $string + ['enum' => ['exact', 'contains'], 'default' => 'exact', 'description' => 'Contains matches a literal case-insensitive substring.'],
            'archived_after', 'archived_before' => $string + ['format' => 'date-time', 'description' => 'Archive timestamp bound. Use archived or all state. Lower bound inclusive, upper bound exclusive.'],
            'page' => $id + ['default' => 1, 'description' => 'Use next_page from the previous result. Each page holds up to 50 records.'],
            'sort' => $identifier + ['description' => 'Sort by id, name or a property key. Defaults to id.'],
            'order' => $string + ['enum' => ['asc', 'desc'], 'default' => 'asc'],
            'direction' => $direction,
            'name' => $string + ['description' => $this->name === 'query_entities' ? 'Display name to find using name_mode.' : 'Entity display name. Required when creating an entity.'],
            'label' => in_array($this->name, ['create_relation', 'list_relations'], true) ? $identifier + ['description' => 'Directed link label, e.g. works_at.'] : $string + ['description' => 'Human-readable display label.'],
            'plural_label' => $string + ['description' => 'Display label for multiple entities of this model.'],
            'icon' => ['type' => ['string', 'null'], 'description' => 'Model icon name. Supply null to clear it.'],
            'idempotency_key' => $string + ['minLength' => 1, 'maxLength' => 128, 'description' => 'Unique per account and logical batch. Retry with the identical ordered payload within 24 hours.'],
            'operations' => $this->operations(),
        };
    }

    private function operations(): array
    {
        $read = $this->name === 'batch_read';
        $names = array_column(array_filter(DataOperations::CATALOG, fn ($op) => $op[1] !== Batches::class && DataOperations::readOnly($op[0]) === $read), 0);
        return ['type' => 'array', 'minItems' => 1, 'maxItems' => 100, 'description' => 'Request and response limit 1 MiB.',
            'items' => ['type' => 'object', 'required' => ['op', 'ref', 'args'], 'additionalProperties' => false,
                'properties' => ['op' => ['type' => 'string', 'enum' => $names],
                    'ref' => ['type' => 'string', 'pattern' => '^[a-zA-Z][a-zA-Z0-9_-]{0,63}$', 'description' => 'Unique operation label returned with its outcome.'],
                    'args' => ['type' => 'object', 'description' => $read ? 'Use the named read tool’s arguments.'
                        : 'Use the named write tool’s arguments. In entity ID positions or relation attributes, {"ref":"ada"} uses the entity created or upserted by operation ada in this batch.']]]];
    }

    public function handle()
    {
        $arguments = json_decode(request()->getContent())->params->arguments ?? (object) [];
        if (!is_object($arguments)) {
            return Response::error('Send tool arguments as a JSON object.');
        }
        try {
            $result = DataOperations::run($this->operation, $arguments);
            $text = $result === null ? Response::text('Done.') : Response::json($result);
            return Response::make($text)->withStructuredContent(['result' => $result]);
        } catch (ValidationException|RecordNotFoundException|HttpExceptionInterface $error) {
            return Response::error(Batches::message($error));
        }
    }
}
