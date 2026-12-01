<?php

use App\Models\LibraryFile;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Laravel\Passport\Passport;

// The object store, Qdrant and the indexer are other services: none is reached in these tests.
beforeEach(function () {
    Http::preventStrayRequests();
    Queue::fake();
});

// Every route of the Files library, with input it accepts.
function filesRoutes(string $file): array
{
    $one = ['file_ids' => [$file]];

    return [
        ['POST', '/api/files', ['filename' => 'notes.txt', 'size' => 5]],
        ['GET', '/api/files', []],
        ['DELETE', '/api/files', $one],
        ['GET', '/api/files/summary', []],
        ['PATCH', '/api/files/bulk', [...$one, 'add_tags' => ['work']]],
        ['POST', '/api/files/trash', $one],
        ['POST', '/api/files/restore', $one],
        ['POST', '/api/files/reindex', ['file_id' => $file]],
        ['POST', '/api/files/download', $one],
        ['POST', '/api/files/search', ['query' => 'contract']],
        ['GET', "/api/files/{$file}", []],
        ['PATCH', "/api/files/{$file}", ['name' => 'renamed.txt']],
        ['GET', "/api/files/{$file}/passages", []],
        ['GET', "/api/files/{$file}/pages/1", []],
        ['GET', "/api/files/{$file}/content", []],
    ];
}

it('refuses every Files route to an account without an active personal space', function (Closure $account) {
    $account = $account();
    $file = LibraryFile::factory()->create()->id;

    $answers = collect(filesRoutes($file))
        ->mapWithKeys(fn (array $route) => ["{$route[0]} {$route[1]}" => nextRequest()->actingAs($account)->json(...$route)->status()]);

    expect($answers->reject(fn (int $status) => $status === 403)->all())->toBe([]);
})->with([
    'an admin-only account' => [fn () => User::factory()->admin()->create()],
    'a user whose personal space is off' => [fn () => User::factory()->withSpace(['is_enabled' => false])->create()],
    'a user whose daemon is marked removed' => [fn () => User::factory()->withSpace(['removed_at' => now()])->create()],
]);

it('refuses an upload whose account lost its personal space after the ticket was issued', function () {
    $user = User::factory()->withSpace()->create();
    $ticket = $this->actingAs($user)->postJson('/api/files', ['filename' => 'notes.txt', 'size' => 5])->assertOk()->json('upload_token');

    $user->daemon->update(['is_enabled' => false]);

    nextRequest()->withToken($ticket)->call('PUT', '/api/files/upload-content', [], [], [], ['CONTENT_TYPE' => 'application/octet-stream'], 'hello')
        ->assertForbidden();
    expect(LibraryFile::query()->count())->toBe(0);
});

it('keeps each user\'s files to themselves: another user can neither read, download nor change them', function () {
    $owner = User::factory()->withSpace()->create();
    $other = User::factory()->withSpace()->create();
    $file = LibraryFile::factory()->ownedBy($owner)->create(['name' => 'contract.pdf']);
    DB::table('file_chunks')->insert(['file_id' => $file->id, 'ordinal' => 0, 'text' => 'The signed contract.']);
    DB::table('file_pages')->insert(['file_id' => $file->id, 'number' => 1, 'width' => 100, 'height' => 100]);

    $tries = [
        ['GET', "/api/files/{$file->id}", []],
        ['GET', "/api/files/{$file->id}/passages", []],
        ['GET', "/api/files/{$file->id}/pages/1", []],
        ['GET', "/api/files/{$file->id}/content", []],
        ['POST', '/api/files/download', ['file_ids' => [$file->id]]],
        ['PATCH', "/api/files/{$file->id}", ['name' => 'mine.pdf']],
        ['PATCH', '/api/files/bulk', ['file_ids' => [$file->id], 'add_tags' => ['mine']]],
        ['POST', '/api/files/trash', ['file_ids' => [$file->id]]],
    ];
    $answers = collect($tries)->mapWithKeys(fn (array $try) => ["{$try[0]} {$try[1]}" => nextRequest()->actingAs($other)->json(...$try)->status()]);

    expect($answers->reject(fn (int $status) => $status === 404)->all())->toBe([]);
    nextRequest()->actingAs($other)->getJson('/api/files')->assertOk()->assertJsonPath('data', []);

    // Nothing changed for the owner, who still reads their file.
    nextRequest()->actingAs($owner)->getJson("/api/files/{$file->id}")->assertOk()
        ->assertJsonPath('name', 'contract.pdf')->assertJsonPath('tags', [])->assertJsonPath('trashed_at', null);
    nextRequest()->actingAs($owner)->getJson("/api/files/{$file->id}/passages")->assertOk()->assertJsonPath('data.0.text', 'The signed contract.');
});

it('shows a file and its search hits without entries or value sources', function () {
    // The search runs on words alone when the indexer cannot embed the query.
    Http::fake(fn () => Http::response(null, 422));
    $owner = User::factory()->withSpace()->create();
    $file = LibraryFile::factory()->ownedBy($owner)->create(['name' => 'contract.pdf']);
    DB::table('file_chunks')->insert(['file_id' => $file->id, 'ordinal' => 0, 'text' => 'The signed contract.']);

    $detail = $this->actingAs($owner)->getJson("/api/files/{$file->id}")->assertOk()->assertJsonPath('id', $file->id)->json();
    $found = nextRequest()->actingAs($owner)->postJson('/api/files/search', ['query' => 'contract'])->assertOk()
        ->assertJsonPath('files.0.file.id', $file->id)->assertJsonPath('files.0.hits.0.text', 'The signed contract.')->json('files.0');

    expect($detail)->not->toHaveKeys(['entries', 'value_sources'])
        ->and($found['file'])->not->toHaveKey('entries')
        ->and($found['hits'][0])->not->toHaveKey('value_source');
});

it('offers the nine file tools over MCP and nothing of a data model', function () {
    config(['files.disk.secret' => 'secret']);
    $user = User::factory()->withSpace()->create();
    $file = LibraryFile::factory()->ownedBy($user)->create();
    $mcp = function (string $method, array $params = []) use ($user) {
        nextRequest();
        Passport::actingAs($user, ['mcp:use']);

        return test()->postJson('/mcp', ['jsonrpc' => '2.0', 'id' => 1, 'method' => $method, 'params' => $params])->assertOk();
    };

    $tools = $mcp('tools/list')->json('result.tools.*.name');
    $read = $mcp('tools/call', ['name' => 'get_file', 'arguments' => ['file_id' => $file->id]])->assertJsonPath('result.structuredContent.result.id', $file->id)->json('result.structuredContent.result');

    expect($tools)->toEqualCanonicalizing(['upload_file', 'list_files', 'get_file', 'rename_file', 'set_file_tags', 'trash_files', 'restore_files',
        'retry_file_index', 'search_files'])->and($read)->not->toHaveKeys(['entries', 'value_sources']);
});
