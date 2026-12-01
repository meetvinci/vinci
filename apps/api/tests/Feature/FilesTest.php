<?php

use App\Models\LibraryFile;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;

// The object store, Qdrant and the indexer are other services: none is reached in these tests.
beforeEach(function () {
    Http::preventStrayRequests();
    Queue::fake();
});

// An entry of the data model, made through the API as any signed-in account may.
function makeEntry(User $account): string
{
    nextRequest()->actingAs($account)->postJson('/api/tables', ['table_key' => 'contact'])->assertSuccessful();

    return (string) nextRequest()->actingAs($account)->postJson('/api/entries', ['table_key' => 'contact', 'name' => 'Ada'])->assertSuccessful()->json('id');
}

// Every route of the Files library, with input it accepts.
function filesRoutes(string $file, string $entry): array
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
        ['PUT', "/api/files/{$file}/entries/{$entry}", []],
        ['DELETE', "/api/files/{$file}/entries/{$entry}", []],
        ['GET', "/api/entries/{$entry}/files", []],
        ['PUT', "/api/entries/{$entry}/sources/name", ['file_id' => $file, 'passage_id' => '1']],
        ['DELETE', "/api/entries/{$entry}/sources/name", []],
    ];
}

it('refuses every Files route to an account without an active personal space', function (Closure $account) {
    $account = $account();
    $file = LibraryFile::factory()->create()->id;
    $entry = makeEntry($account);

    $answers = collect(filesRoutes($file, $entry))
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

it('keeps each user\'s files to themselves: another user can neither read, download, change nor link them', function () {
    $owner = User::factory()->withSpace()->create();
    $other = User::factory()->withSpace()->create();
    $file = LibraryFile::factory()->ownedBy($owner)->create(['name' => 'contract.pdf']);
    DB::table('file_chunks')->insert(['file_id' => $file->id, 'ordinal' => 0, 'text' => 'The signed contract.']);
    DB::table('file_pages')->insert(['file_id' => $file->id, 'number' => 1, 'width' => 100, 'height' => 100]);
    $entry = makeEntry($other);
    $passage = (string) DB::table('file_chunks')->where('file_id', $file->id)->value('id');

    $tries = [
        ['GET', "/api/files/{$file->id}", []],
        ['GET', "/api/files/{$file->id}/passages", []],
        ['GET', "/api/files/{$file->id}/pages/1", []],
        ['GET', "/api/files/{$file->id}/content", []],
        ['POST', '/api/files/download', ['file_ids' => [$file->id]]],
        ['PATCH', "/api/files/{$file->id}", ['name' => 'mine.pdf']],
        ['PATCH', '/api/files/bulk', ['file_ids' => [$file->id], 'add_tags' => ['mine']]],
        ['POST', '/api/files/trash', ['file_ids' => [$file->id]]],
        ['PUT', "/api/files/{$file->id}/entries/{$entry}", []],
        ['PUT', "/api/entries/{$entry}/sources/name", ['file_id' => $file->id, 'passage_id' => $passage]],
    ];
    $answers = collect($tries)->mapWithKeys(fn (array $try) => ["{$try[0]} {$try[1]}" => nextRequest()->actingAs($other)->json(...$try)->status()]);

    expect($answers->reject(fn (int $status) => $status === 404)->all())->toBe([]);
    nextRequest()->actingAs($other)->getJson('/api/files')->assertOk()->assertJsonPath('data', []);
    nextRequest()->actingAs($other)->getJson("/api/entries/{$entry}/files")->assertOk()->assertJsonPath('files', []);

    // Nothing changed for the owner, who still reads and links their file.
    nextRequest()->actingAs($owner)->getJson("/api/files/{$file->id}")->assertOk()
        ->assertJsonPath('name', 'contract.pdf')->assertJsonPath('tags', [])->assertJsonPath('trashed_at', null)->assertJsonPath('entries', []);
    nextRequest()->actingAs($owner)->getJson("/api/files/{$file->id}/passages")->assertOk()->assertJsonPath('data.0.text', 'The signed contract.');
    nextRequest()->actingAs($owner)->putJson("/api/files/{$file->id}/entries/{$entry}")->assertNoContent();
    nextRequest()->actingAs($owner)->getJson("/api/entries/{$entry}/files")->assertOk()->assertJsonPath('files.0.id', $file->id);
    nextRequest()->actingAs($other)->getJson("/api/entries/{$entry}/files")->assertOk()->assertJsonPath('files', []);
});
