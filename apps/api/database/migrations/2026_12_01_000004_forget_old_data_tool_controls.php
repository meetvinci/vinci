<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

// The first data model's MCP tools are gone, and several of their names now belong to new tools. A person's Allow or
// Ask for one of those names on the data server (`tools.policy`, and the template's as `tools.policyDefaults`) would
// apply to the new tool with nobody asked, so those controls go and every data model tool starts from the default.
// The daemon names the data server by its URL, `<API URL>/internal/mcp`, which differs from one install to the next.
// Controls for the file tools, for the whole server and for every other server stay.
return new class extends Migration
{
    private const OLD_TOOLS = ['list_tables', 'get_table', 'create_table', 'update_table', 'delete_table', 'create_field', 'update_field',
        'reorder_fields', 'delete_field', 'query_entries', 'get_entry', 'create_entry', 'update_entry', 'archive_entry', 'restore_entry',
        'list_relations', 'get_relation', 'create_relation', 'update_relation', 'delete_relation', 'upsert_entry', 'batch_read', 'batch_write',
        'link_file', 'unlink_file', 'set_value_source'];

    public function up(): void
    {
        $rows = DB::table('daemon_settings')->whereIn('key', ['tools.policy', 'tools.policyDefaults'])->get(['id', 'value']);
        foreach ($rows as $row) {
            $policy = json_decode($row->value, true);
            if (! is_array($policy['controls'] ?? null)) {
                continue;
            }
            $kept = array_values(array_filter($policy['controls'], fn ($control) => ! $this->stale($control)));
            if (count($kept) === count($policy['controls'])) {
                continue;
            }
            $policy['controls'] = $kept;
            DB::table('daemon_settings')->where('id', $row->id)->update([
                'value' => json_encode($policy, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE),
                'updated_at' => (int) floor(microtime(true) * 1000),
            ]);
        }
    }

    private function stale(mixed $control): bool
    {
        return is_array($control) && in_array($control['tool'] ?? null, self::OLD_TOOLS, true) && is_string($control['server'] ?? null)
            && str_ends_with((string) parse_url($control['server'], PHP_URL_PATH), '/internal/mcp');
    }
};
