<?php

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Laravel\Passport\Passport;

const DATA_MODEL_TOOLS = ['get_schema', 'create_table', 'update_table', 'delete_table', 'create_fields', 'update_field', 'delete_field', 'reorder_fields',
    'create_relation', 'update_relation', 'query_entries', 'get_entry', 'create_entries', 'update_entries', 'delete_entries'];

// One JSON-RPC call to /mcp with the user's OAuth token, as an MCP client sends it.
function mcpCall(User $user, string $method, array $params = []): array
{
    nextRequest();
    Passport::actingAs($user, ['mcp:use']);

    return test()->postJson('/mcp', ['jsonrpc' => '2.0', 'id' => 1, 'method' => $method, 'params' => $params])->assertOk()->json('result');
}

// A tool's structured result; a tool error fails the test with its text.
function useTool(User $user, string $tool, array $arguments = []): mixed
{
    $result = mcpCall($user, 'tools/call', ['name' => $tool, 'arguments' => (object) $arguments]);
    expect($result['isError'] ?? false)->toBeFalse($result['content'][0]['text'] ?? '');

    return $result['structuredContent']['result'];
}

// A tool error's JSON: status, message, and errors or fields.
function toolRefusal(User $user, string $tool, array $arguments = []): array
{
    $result = mcpCall($user, 'tools/call', ['name' => $tool, 'arguments' => $arguments]);
    expect($result['isError'] ?? false)->toBeTrue();

    return json_decode($result['content'][0]['text'], true, flags: JSON_THROW_ON_ERROR);
}

it('offers the data model tools without Files, and the file tools only with Files set up', function () {
    $user = User::factory()->withSpace()->create();

    config(['files.disk.secret' => null]);
    $without = mcpCall($user, 'tools/list')['tools'];
    config(['files.disk.secret' => 'secret']);
    $with = mcpCall($user, 'tools/list')['tools'];

    $hints = collect($without)->mapWithKeys(fn (array $tool) => [$tool['name'] => [$tool['annotations']['readOnlyHint'], $tool['annotations']['destructiveHint'] ?? null]]);
    expect(array_column($without, 'name'))->toEqualCanonicalizing(DATA_MODEL_TOOLS)
        ->and(array_column($with, 'name'))->toEqualCanonicalizing([...DATA_MODEL_TOOLS, 'upload_file', 'list_files', 'get_file', 'rename_file', 'set_file_tags',
            'trash_files', 'restore_files', 'retry_file_index', 'search_files'])
        ->and($hints['get_schema'])->toBe([true, null])
        ->and($hints['query_entries'])->toBe([true, null])
        ->and($hints['create_table'])->toBe([false, false])
        ->and($hints['delete_entries'])->toBe([false, true])
        ->and($hints['update_entries'])->toBe([false, true])
        ->and(collect($without)->every(fn (array $tool) => isset($tool['outputSchema']['properties']['result'], $tool['inputSchema']['type'])))->toBeTrue();
});

it('builds contacts and companies, links them, and reads through the link with tool calls only', function () {
    $user = User::factory()->withSpace()->create();

    useTool($user, 'create_table', ['table' => 'companies', 'fields' => [
        ['field' => 'name', 'type' => 'string', 'schema' => ['is_nullable' => false]],
        ['field' => 'industry', 'type' => 'string', 'meta' => ['interface' => 'select-dropdown', 'options' => ['choices' => [
            ['text' => 'Software', 'value' => 'software'], ['text' => 'Retail', 'value' => 'retail']]]]],
    ]]);
    useTool($user, 'create_table', ['table' => 'contacts', 'fields' => [['field' => 'name', 'type' => 'string', 'schema' => ['is_nullable' => false]]]]);
    $added = useTool($user, 'create_fields', ['table' => 'contacts', 'fields' => [['field' => 'city', 'type' => 'string']]]);
    $relation = useTool($user, 'create_relation', ['kind' => 'm2o', 'table' => 'contacts', 'field' => 'employer', 'related_table' => 'companies', 'reverse_field' => 'employees']);

    $tables = useTool($user, 'get_schema');
    $schema = useTool($user, 'get_schema', ['tables' => ['contacts', 'companies']]);
    expect($added)->toBe(['city' => ['type' => 'string']])
        ->and($relation)->toBe([['table' => 'contacts', 'field' => 'employer', 'related_table' => 'companies', 'on_delete' => 'SET NULL', 'one_field' => 'employees', 'one_deselect_action' => 'nullify']])
        ->and(array_column($tables, 'table'))->toContain('companies', 'contacts', 'users')
        ->and(collect($tables)->firstWhere('table', 'users'))->toBe(['table' => 'users', 'read_only' => true])
        ->and($schema[0])->toBe(['table' => 'contacts', 'primary_key' => 'id', 'fields' => [
            'id' => ['type' => 'integer', 'primary_key' => true],
            'name' => ['type' => 'string', 'required' => true],
            'city' => ['type' => 'string'],
            'employer' => ['type' => 'integer', 'relation' => ['type' => 'm2o', 'table' => 'companies']],
        ]])
        ->and($schema[1]['fields']['industry'])->toBe(['type' => 'string', 'choices' => ['software', 'retail']])
        ->and($schema[1]['fields']['employees']['relation'])->toBe(['type' => 'o2m', 'table' => 'contacts', 'many_field' => 'employer', 'sort_field' => null, 'one_deselect_action' => 'nullify']);

    [$acme] = useTool($user, 'create_entries', ['table' => 'companies', 'entries' => [['name' => 'Acme', 'industry' => 'software'], ['name' => 'Shop', 'industry' => 'retail']]]);
    [$ada] = useTool($user, 'create_entries', ['table' => 'contacts', 'entries' => [['name' => 'Ada', 'city' => 'London'], ['name' => 'Bo', 'city' => 'Paris', 'employer' => 2]]]);
    $updated = useTool($user, 'update_entries', ['table' => 'contacts', 'keys' => [$ada['id']], 'data' => ['employer' => $acme['id']], 'fields' => ['name', 'employer.name']]);

    $read = useTool($user, 'get_entry', ['table' => 'contacts', 'key' => $ada['id'], 'fields' => ['name', 'city', 'employer.name']]);
    $found = useTool($user, 'query_entries', ['table' => 'contacts', 'filter' => ['employer' => ['industry' => ['_eq' => 'software']]], 'fields' => ['name'], 'counts' => true]);
    expect($updated)->toBe([['name' => 'Ada', 'employer' => ['name' => 'Acme']]])
        ->and($read)->toBe(['name' => 'Ada', 'city' => 'London', 'employer' => ['name' => 'Acme']])
        ->and($found)->toBe(['data' => [['name' => 'Ada']], 'meta' => ['total_count' => 2, 'filter_count' => 1]]);
});

it('creates, writes and reads a many to many through the tools', function () {
    $user = User::factory()->withSpace()->create();
    useTool($user, 'create_table', ['table' => 'articles', 'fields' => [['field' => 'title', 'type' => 'string']]]);
    useTool($user, 'create_table', ['table' => 'tags', 'fields' => [['field' => 'name', 'type' => 'string']]]);

    $made = useTool($user, 'create_relation', ['kind' => 'm2m', 'table' => 'articles', 'field' => 'tags', 'related_table' => 'tags']);
    $schema = useTool($user, 'get_schema', ['tables' => ['articles']]);
    [$red] = useTool($user, 'create_entries', ['table' => 'tags', 'entries' => [['name' => 'red']]]);
    [$article] = useTool($user, 'create_entries', ['table' => 'articles', 'entries' => [['title' => 'Hello', 'tags' => [['tags_id' => $red['id']], ['tags_id' => ['name' => 'new']]]]],
        'fields' => ['id', 'title', 'tags.tags_id.name']]);
    $junctions = useTool($user, 'get_entry', ['table' => 'articles', 'key' => $article['id'], 'fields' => ['tags']])['tags'];
    $removed = useTool($user, 'update_entries', ['table' => 'articles', 'entries' => [['id' => $article['id'], 'tags' => ['delete' => [$junctions[0]]]]],
        'fields' => ['tags.tags_id.name']]);

    expect(array_column($made, 'table'))->toBe(['articles_tags', 'articles_tags'])
        ->and($schema[0]['fields']['tags']['relation'])->toBe(['type' => 'm2m', 'table' => 'tags',
            'junction' => ['table' => 'articles_tags', 'many_field' => 'articles_id', 'junction_field' => 'tags_id'], 'sort_field' => null, 'one_deselect_action' => 'delete'])
        ->and($article)->toBe(['id' => 1, 'title' => 'Hello', 'tags' => [['tags_id' => ['name' => 'red']], ['tags_id' => ['name' => 'new']]]])
        ->and($removed)->toBe([['tags' => [['tags_id' => ['name' => 'new']]]]])
        ->and(useTool($user, 'query_entries', ['table' => 'articles', 'filter' => ['tags' => ['tags_id' => ['name' => ['_eq' => 'new']]]], 'fields' => ['title']])['data'])
        ->toBe([['title' => 'Hello']]);
});

it('answers each refusal of the API as a tool error with its message and where it is', function () {
    $user = User::factory()->withSpace()->create();
    useTool($user, 'create_table', ['table' => 'companies', 'fields' => [['field' => 'name', 'type' => 'string', 'schema' => ['is_nullable' => false]]]]);
    useTool($user, 'create_table', ['table' => 'contacts']);
    useTool($user, 'create_relation', ['kind' => 'm2o', 'table' => 'contacts', 'field' => 'employer', 'related_table' => 'companies']);

    expect(toolRefusal($user, 'create_fields', ['table' => 'users', 'fields' => [['field' => 'age', 'type' => 'integer']]]))
        ->toBe(['status' => 403, 'message' => 'This table belongs to the app and its structure cannot change.'])
        ->and(toolRefusal($user, 'create_entries', ['table' => 'users', 'entries' => [['name' => 'Eve']]]))
        ->toBe(['status' => 403, 'message' => 'The entries of users belong to the app and cannot be changed here.'])
        ->and(toolRefusal($user, 'get_entry', ['table' => 'companies', 'key' => 99]))->toBe(['status' => 404, 'message' => 'There is no such entry.'])
        ->and(toolRefusal($user, 'get_schema', ['tables' => ['nothing']]))->toBe(['status' => 404, 'message' => 'There is no table nothing.'])
        ->and(toolRefusal($user, 'delete_table', ['table' => 'companies']))->toBe(['status' => 409, 'message' => 'Other tables link to this table. Delete these fields first.',
            'fields' => [['table' => 'contacts', 'field' => 'employer']]])
        ->and(toolRefusal($user, 'create_entries', ['table' => 'contacts', 'entries' => [['employer' => ['name' => 'Acme']], ['employer' => ['nmae' => 'Initech']]]]))
        ->toMatchArray(['status' => 422, 'errors' => ['1.employer.nmae' => ['There is no field nmae in companies.']]])
        ->and(toolRefusal($user, 'update_entries', ['table' => 'contacts', 'keys' => [1], 'entries' => [['id' => 1]]]))
        ->toBe(['status' => 422, 'message' => 'Send keys, or entries, not both.'])
        ->and(toolRefusal($user, 'create_fields', ['table' => 'contacts', 'fields' => ['field' => 'city', 'type' => 'string']]))
        ->toBe(['status' => 422, 'message' => 'Send fields as a list.'])
        ->and(toolRefusal($user, 'create_table', ['table' => 'Bad Name']))->toMatchArray(['status' => 422, 'errors' => ['table' => [
            'A table key starts with a lowercase letter, then only lowercase letters, digits and underscores, 62 characters at most.',
        ]]])
        ->and(DB::table('_companies')->count())->toBe(0);
});

it('fills a created-by field with the user the bot acts for', function () {
    $user = User::factory()->withSpace()->create();
    useTool($user, 'create_table', ['table' => 'notes', 'fields' => [['field' => 'text', 'type' => 'text']], 'optional_fields' => ['user_created' => 'author']]);
    $token = $user->daemon->mcpToken();

    nextRequest();
    $result = $this->withToken($token)->postJson('/internal/mcp', ['jsonrpc' => '2.0', 'id' => 1, 'method' => 'tools/call',
        'params' => ['name' => 'create_entries', 'arguments' => ['table' => 'notes', 'entries' => [['text' => 'Call Ada']], 'fields' => ['text', 'author.name']]]])
        ->assertOk()->json('result');
    $refused = toolRefusal($user, 'create_entries', ['table' => 'notes', 'entries' => [['text' => 'Mine', 'author' => $user->id]]]);

    expect($result['structuredContent']['result'])->toBe([['text' => 'Call Ada', 'author' => ['name' => $user->name]]])
        ->and(useTool($user, 'get_schema', ['tables' => ['notes']])[0]['fields']['author'])
        ->toBe(['type' => 'bigInteger', 'filled_by_server' => true, 'relation' => ['type' => 'm2o', 'table' => 'users']])
        ->and($refused['status'])->toBe(422)->and(array_keys($refused['errors']))->toBe(['0.author']);
});

it('forgets saved Allow and Ask choices for the old data tools on the data server only', function () {
    $user = User::factory()->withSpace()->create();
    $server = 'http://api:8000/internal/mcp';
    $controls = [
        ['server' => $server, 'tool' => 'create_table', 'behavior' => 'allow'],
        ['server' => $server, 'tool' => 'batch_write', 'behavior' => 'ask'],
        ['server' => $server, 'tool' => 'get_file', 'behavior' => 'allow'],
        ['server' => $server, 'tool' => null, 'behavior' => 'ask'],
        ['server' => 'https://mcp.linear.app/mcp', 'tool' => 'create_table', 'behavior' => 'allow'],
        ['server' => null, 'tool' => 'bash', 'behavior' => 'ask'],
    ];
    $save = fn (string $key, array $policy) => DB::table('daemon_settings')->insert(['id' => (string) Str::uuid7(), 'daemon_id' => $user->daemon->id, 'key' => $key,
        'value' => json_encode($policy, JSON_UNESCAPED_SLASHES), 'updated_at' => 1]);
    $save('tools.policy', ['controls' => $controls, 'trusted' => ['https://mcp.linear.app/mcp']]);
    $save('tools.policyDefaults', ['controls' => [['server' => 'https://vinci.example/api/internal/mcp', 'tool' => 'query_entries', 'behavior' => 'allow']], 'trusted' => []]);
    $save('tools.approvalRules', [['when' => 'create_table', 'behavior' => 'allow']]);

    (require database_path('migrations/2026_12_01_000004_forget_old_data_tool_controls.php'))->up();

    $stored = DB::table('daemon_settings')->pluck('value', 'key')->map(fn (string $value) => json_decode($value, true));
    expect($stored['tools.policy'])->toBe(['controls' => array_values(array_slice($controls, 2)), 'trusted' => ['https://mcp.linear.app/mcp']])
        ->and($stored['tools.policyDefaults'])->toBe(['controls' => [], 'trusted' => []])
        ->and($stored['tools.approvalRules'])->toBe([['when' => 'create_table', 'behavior' => 'allow']])
        ->and(DB::table('daemon_settings')->where('key', 'tools.approvalRules')->value('updated_at'))->toBe(1);
});
