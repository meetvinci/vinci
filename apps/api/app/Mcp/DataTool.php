<?php

namespace App\Mcp;

use App\Batches;
use App\DataOperations;
use App\Files;
use App\FileSearch;
use App\Models\LibraryFile;
use Illuminate\Database\RecordsNotFoundException;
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
            // The host names where a file or value came from, never the model.
            if ($key === 'source') {
                continue;
            }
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
        $entry = ['type' => 'object', 'required' => ['id', 'table_key', 'name', 'values', 'related'],
            'properties' => ['id' => ['type' => 'integer'], 'table_key' => ['type' => 'string'], 'name' => ['type' => 'string'],
                'values' => ['type' => 'object'], 'related' => ['type' => 'object']]];
        $link = ['type' => 'object', 'required' => ['id', 'from_entry_id', 'to_entry_id', 'label', 'values'],
            'properties' => ['id' => ['type' => 'integer'], 'from_entry_id' => ['type' => 'integer'], 'to_entry_id' => ['type' => 'integer'],
                'label' => ['type' => 'string'], 'values' => ['type' => 'object']]];
        $table = ['type' => 'object', 'required' => ['table_key', 'label', 'plural_label']];
        $field = ['type' => 'object', 'required' => ['field_key', 'kind', 'table_key', 'label', 'settings', 'required', 'unique']];
        $file = ['type' => 'object', 'required' => ['id', 'name', 'kind', 'tags', 'status', 'download_url']];
        $result = match ($this->name) {
            'upload_file' => ['type' => 'object', 'required' => ['upload_url', 'upload_token']],
            'retry_file_index', 'set_file_tags', 'rename_file' => $file,
            'get_file' => ['required' => [...$file['required'], 'entries', 'value_sources', 'similar']] + $file,
            'list_files' => ['type' => 'object', 'required' => ['data', 'next_page'], 'properties' => ['data' => ['type' => 'array', 'items' => $file], 'next_page' => ['type' => ['integer', 'null']]]],
            'trash_files', 'restore_files' => ['type' => 'object', 'required' => ['data'], 'properties' => ['data' => ['type' => 'array', 'items' => $file]]],
            'search_files' => ['type' => 'object', 'required' => ['results', 'searched', 'reading', 'unreadable', 'total'], 'properties' => ['results' => ['type' => 'array', 'items' => ['type' => 'object',
                'required' => ['file_id', 'name', 'passage_id', 'closeness', 'text', 'page', 'download_url'], 'properties' => ['file_id' => ['type' => 'string'], 'passage_id' => ['type' => ['string', 'null']],
                    'closeness' => ['enum' => ['words', ...array_keys(FileSearch::CLOSENESS), null]], 'text' => ['type' => ['string', 'null']], 'page' => ['type' => ['integer', 'null']]]]]]],
            'set_value_source' => ['type' => 'object', 'required' => ['entry_id', 'field_key', 'value', 'file_id', 'passage_id', 'page', 'quote']],
            'list_tables' => ['type' => 'array', 'items' => $table],
            'get_table', 'create_table', 'update_table' => $table + ['properties' => ['fields' => ['type' => 'array', 'items' => $field]]],
            'create_field', 'update_field' => $field,
            'reorder_fields' => ['type' => 'array', 'items' => $field],
            'get_entry', 'create_entry', 'update_entry', 'restore_entry' => $entry,
            'create_relation', 'update_relation', 'get_relation' => $link,
            'delete_table', 'delete_field', 'delete_relation', 'archive_entry', 'link_file', 'unlink_file' => ['type' => 'null'],
            'list_relations', 'query_entries' => ['type' => 'object', 'required' => ['data', 'page', 'next_page'],
                'properties' => ['data' => ['type' => 'array', 'items' => $this->name === 'query_entries' ? $entry : $link], 'page' => ['type' => 'integer'], 'next_page' => ['type' => ['integer', 'null']]]],
            'upsert_entry' => ['type' => 'object', 'required' => ['entry', 'outcome'], 'properties' =>
                ['entry' => $entry, 'outcome' => ['enum' => ['created', 'updated']]]],
            'batch_read', 'batch_write' => ['type' => 'object', 'required' => ['results'], 'properties' =>
                ['results' => ['type' => 'array', 'items' => ['type' => 'object', 'required' => ['ref']]]]],
        };
        $tool['outputSchema'] = ['type' => 'object', 'required' => ['result'], 'properties' => ['result' => $result]];
        if ($this->name === 'batch_write') {
            $tool['inputSchema']['examples'] = [['idempotency_key' => 'crm-import-42-1', 'operations' => [
                ['op' => 'upsert_entry', 'ref' => 'ada', 'args' => ['table_key' => 'contact', 'name' => 'Ada', 'match' => ['external_id' => 'P-42']]],
                ['op' => 'upsert_entry', 'ref' => 'acme', 'args' => ['table_key' => 'company', 'name' => 'Acme', 'match' => ['external_id' => 'C-7']]],
                ['op' => 'create_relation', 'ref' => 'employment', 'args' => ['from_entry_id' => ['ref' => 'ada'], 'label' => 'works_at', 'to_entry_id' => ['ref' => 'acme']]],
            ]]];
        }
        $tool['annotations'] = ['readOnlyHint' => $read, 'openWorldHint' => false];
        if (!$read) {
            $tool['annotations']['destructiveHint'] = !in_array($this->name, ['create_entry', 'create_table', 'create_field', 'upload_file', 'link_file', 'restore_files'], true);
        }
        return $tool;
    }

    private function argument(string $key): array
    {
        $string = ['type' => 'string'];
        $identifier = $string + ['pattern' => '^[a-z][a-z0-9_]{0,63}$'];
        $id = ['type' => 'integer', 'minimum' => 1];
        $object = ['type' => 'object'];
        $file = in_array($this->name, ['list_files', 'search_files', 'rename_file'], true);
        $direction = $string + ['enum' => ['incoming', 'outgoing'], 'description' => 'Direction relative to the result entry.'];
        return match ($key) {
            'entry_id', 'from_entry_id', 'to_entry_id' => $id + ['description' => 'Entry ID from a query or entry write.'],
            'relation_id' => $id + ['description' => 'Relation ID from list_relations or create_relation.'],
            'filename' => $string,
            'tag' => $string + ['description' => 'Only files with this tag.'],
            'query' => $string + ['minLength' => 1, 'maxLength' => 1000, 'description' => 'Words or a question. "Quoted words" must stand there exactly.'],
            'file_id' => $string + ['format' => 'uuid', 'description' => 'File ID from list_files, search_files or an upload.'],
            'file_ids' => ['type' => 'array', 'items' => $string + ['format' => 'uuid'], 'minItems' => 1, 'maxItems' => 200, 'uniqueItems' => true],
            'passage_id' => $string + ['pattern' => '^[0-9]{1,18}$', 'description' => 'Passage ID from search_files, of the same file.'],
            'added_after', 'added_before' => $string + ['format' => 'date-time', 'description' => 'When the file was saved. Lower bound inclusive, upper bound exclusive.'],
            'limit' => $id + ['maximum' => 40, 'default' => 40, 'description' => 'Most passages to return.'],
            'size' => ['type' => 'integer', 'minimum' => 1, 'maximum' => Files::MAX_BYTES],
            'tags' => ['type' => 'array', 'items' => $string, 'maxItems' => 20],
            'table_key' => $identifier + ['description' => $this->name === 'create_table' ? 'New immutable table key, such as project.' : 'Table key from list_tables.'],
            'field_key' => $identifier + ['description' => $this->name === 'create_field' ? 'New immutable field key in this table, such as budget.' : 'Field key from get_table.'],
            'kind' => $file ? $string + ['enum' => LibraryFile::KINDS, 'description' => 'Only files of this kind.'] : $string + ['enum' => ['text', 'number', 'boolean', 'date', 'datetime', 'url', 'select', 'multi_select', 'relation']],
            'required' => ['type' => 'boolean', 'description' => 'Require a value on every entry, including existing entries.'],
            'unique' => ['type' => 'boolean', 'description' => 'Enforce distinct non-null scalar values across active and archived entries of this table. Enables upsert_entry.'],
            'include_archived' => ['type' => 'boolean', 'default' => false],
            'field_keys' => ['type' => 'array', 'items' => $identifier, 'uniqueItems' => true, 'description' => 'All field keys from get_table, in the desired order.'],
            'settings' => $object + ['description' => 'For select and multi_select supply options. For relation supply all four link settings.',
                'properties' => ['options' => ['type' => 'array', 'items' => $object + ['properties' => ['value' => $string, 'label' => $string, 'color' => $string], 'required' => ['value', 'label']]],
                    'target_table_key' => $identifier, 'direction' => $direction, 'label' => $identifier, 'many' => ['type' => 'boolean']]],
            'values' => $object + ['description' => $this->name === 'query_entries' ? 'Exact JSON values to match by property key.' : 'JSON values keyed by scalar field or extra property. Omitted keys retain their values on update.'],
            'match' => $object + ['minProperties' => 1, 'maxProperties' => 1, 'description' => 'One declared unique field and its non-null value, e.g. {"external_id":"P-42"}.'],
            'related' => $this->name === 'query_entries'
                ? $object + ['properties' => ['entry_id' => $id, 'label' => $identifier, 'direction' => $direction], 'required' => ['entry_id'], 'additionalProperties' => false]
                : $object + ['description' => 'Map each relation field key to an entry ID or null (single) or an array of IDs (many). Each supplied key replaces its current links.'],
            'comparisons' => ['type' => 'array', 'maxItems' => 20, 'description' => 'AND filters on the specified table’s number, date or datetime fields.',
                'items' => $object + ['properties' => ['field_key' => $identifier, 'op' => $string + ['enum' => ['lt', 'lte', 'gt', 'gte']], 'value' => ['type' => ['number', 'string']]],
                    'required' => ['field_key', 'op', 'value'], 'additionalProperties' => false]],
            'state' => $string + ['enum' => ['active', 'archived', 'all'], 'default' => 'active'],
            'name_mode' => $string + ['enum' => ['exact', 'contains'], 'default' => 'exact', 'description' => 'Contains matches a literal case-insensitive substring.'],
            'archived_after', 'archived_before' => $string + ['format' => 'date-time', 'description' => 'Archive timestamp bound. Use archived or all state. Lower bound inclusive, upper bound exclusive.'],
            'page' => $id + ['default' => 1, 'description' => 'Use next_page from the previous result. Each page holds up to 50.'],
            'sort' => $identifier + ['description' => 'Sort by id, name or a property key. Defaults to id.'],
            'order' => $string + ['enum' => ['asc', 'desc'], 'default' => 'asc'],
            'direction' => $direction,
            'name' => $file ? $string + ['minLength' => 1, 'maxLength' => 255, 'description' => 'New file name with its extension.'] : $string + ['description' => $this->name === 'query_entries' ? 'Display name to find using name_mode.' : 'Entry display name. Required when creating an entry.'],
            'label' => in_array($this->name, ['create_relation', 'list_relations'], true) ? $identifier + ['description' => 'Directed link label, e.g. works_at.'] : $string + ['description' => 'Human-readable display label.'],
            'plural_label' => $string + ['description' => 'Display label for multiple entries of this table.'],
            'icon' => ['type' => ['string', 'null'], 'description' => 'Table icon name. Supply null to clear it.'],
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
                        : 'Use the named write tool’s arguments. In entry ID positions or relation fields, {"ref":"ada"} uses the entry created or upserted by operation ada in this batch.']]]];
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
        } catch (ValidationException|RecordsNotFoundException|HttpExceptionInterface $error) {
            return Response::error(Batches::message($error));
        }
    }
}
