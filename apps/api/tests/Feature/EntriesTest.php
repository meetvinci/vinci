<?php

use App\Models\User;
use Illuminate\Support\Facades\DB;

// Entries of the data model through /api/entries: reads with fields, filters, sorts and pages; writes with the
// entries they link to; values checked before SQL and database refusals answered by field.
beforeEach(function () {
    $this->user = User::factory()->withSpace()->create(['name' => 'Ada']);
    $this->actingAs($this->user);
});

function addTable(string $table, array $fields = [], array $body = []): void
{
    test()->postJson('/api/tables', ['table' => $table, 'fields' => $fields, ...$body])->assertCreated();
}

function addRelation(array $body): void
{
    test()->postJson('/api/relations', $body)->assertCreated();
}

function readEntries(string $table, array $query = []): array
{
    return test()->getJson("/api/entries/$table?".http_build_query($query))->assertOk()->json();
}

function createEntry(string $table, array $data, array $query = []): array
{
    return test()->postJson("/api/entries/$table?".http_build_query($query), $data)->assertCreated()->json('data');
}

// Authors write articles; articles have comments (a linked list) and tags (a many to many).
function library(): void
{
    addTable('authors', [['field' => 'name', 'type' => 'string', 'schema' => ['is_nullable' => false]]]);
    addTable('articles', [['field' => 'title', 'type' => 'string', 'schema' => ['max_length' => 20]], ['field' => 'views', 'type' => 'integer']]);
    addTable('comments', [['field' => 'text', 'type' => 'text']]);
    addTable('tags', [['field' => 'name', 'type' => 'string']]);
    addRelation(['kind' => 'm2o', 'table' => 'articles', 'field' => 'author', 'related_table' => 'authors', 'reverse_field' => 'articles']);
    addRelation(['kind' => 'o2m', 'table' => 'articles', 'field' => 'comments', 'related_table' => 'comments', 'related_field' => 'article']);
    addRelation(['kind' => 'm2m', 'table' => 'articles', 'field' => 'tags', 'related_table' => 'tags', 'reverse_field' => 'articles']);
}

it('creates, reads, changes and deletes an entry', function () {
    library();

    $made = createEntry('authors', ['name' => 'Ana']);
    expect($made)->toBe(['id' => 1, 'name' => 'Ana', 'articles' => []]);

    $this->getJson('/api/entries/authors/1')->assertOk()->assertExactJson(['data' => ['id' => 1, 'name' => 'Ana', 'articles' => []]]);
    $this->patchJson('/api/entries/authors/1', ['name' => 'Ana B'])->assertOk()->assertJsonPath('data.name', 'Ana B');
    expect(readEntries('authors')['data'])->toBe([['id' => 1, 'name' => 'Ana B', 'articles' => []]]);

    $this->deleteJson('/api/entries/authors/1')->assertNoContent();
    $this->getJson('/api/entries/authors/1')->assertNotFound();
    $this->deleteJson('/api/entries/authors/1')->assertNotFound();
    $this->patchJson('/api/entries/authors/1', ['name' => 'x'])->assertNotFound();
    $this->getJson('/api/entries/authors/abc')->assertNotFound();
    $this->getJson('/api/entries/nothing')->assertNotFound();
});

it('reads fields two levels deep through each kind of relation', function () {
    library();
    $article = createEntry('articles', ['title' => 'One', 'author' => ['name' => 'Ana'], 'comments' => [['text' => 'First'], ['text' => 'Second']],
        'tags' => [['tags_id' => ['name' => 'red']], ['tags_id' => ['name' => 'blue']]]], ['fields' => 'id']);

    $read = $this->getJson('/api/entries/articles/'.$article['id'].'?fields=title,author.name,author.articles.title,comments.text,comments.article.title,tags.tags_id.name')
        ->assertOk()->json('data');

    expect($read)->toBe(['title' => 'One',
        'author' => ['name' => 'Ana', 'articles' => [['title' => 'One']]],
        'comments' => [['text' => 'First', 'article' => ['title' => 'One']], ['text' => 'Second', 'article' => ['title' => 'One']]],
        'tags' => [['tags_id' => ['name' => 'red']], ['tags_id' => ['name' => 'blue']]]]);

    // A relation with no fields of its own is its key, or its list of keys (a many to many's are the junction entries').
    expect($this->getJson('/api/entries/articles/1?fields=author,comments,tags')->json('data'))->toBe(['author' => 1, 'comments' => [1, 2], 'tags' => [1, 2]])
        ->and($this->getJson('/api/entries/articles/1?fields=author.*')->json('data'))->toBe(['author' => ['id' => 1, 'name' => 'Ana', 'articles' => [1]]])
        ->and($this->getJson('/api/entries/articles/1?fields[]=tags.tags_id&fields[]=id')->json('data'))->toBe(['tags' => [['tags_id' => 1], ['tags_id' => 2]], 'id' => 1]);
});

it('answers each type in its format', function () {
    DB::statement('CREATE TABLE _things (id serial PRIMARY KEY, spot point)');
    $this->postJson('/api/fields/things', [
        ['field' => 'a_string', 'type' => 'string'], ['field' => 'a_text', 'type' => 'text'], ['field' => 'an_integer', 'type' => 'integer'],
        ['field' => 'a_big', 'type' => 'bigInteger'], ['field' => 'a_decimal', 'type' => 'decimal'],
        ['field' => 'a_wide', 'type' => 'decimal', 'schema' => ['numeric_precision' => 20, 'numeric_scale' => 4]], ['field' => 'a_float', 'type' => 'float'],
        ['field' => 'a_boolean', 'type' => 'boolean'], ['field' => 'a_date', 'type' => 'date'], ['field' => 'a_datetime', 'type' => 'dateTime'],
        ['field' => 'a_timestamp', 'type' => 'timestamp'], ['field' => 'a_time', 'type' => 'time'], ['field' => 'a_json', 'type' => 'json'],
        ['field' => 'an_object', 'type' => 'json'], ['field' => 'a_uuid', 'type' => 'uuid'],
    ])->assertCreated();
    DB::table('_things')->insert(['spot' => DB::raw('point(1, 2)')]);

    $made = $this->postJson('/api/entries/things', ['a_string' => 'Hello', 'a_text' => "Long\ntext", 'an_integer' => -42, 'a_big' => 9007199254740993, 'a_decimal' => 12.5,
        'a_wide' => '1234567890123456.5', 'a_float' => 1.25, 'a_boolean' => false, 'a_date' => '2026-12-01', 'a_datetime' => '2026-12-01T10:30:15',
        'a_timestamp' => '2026-12-01T10:30:00.250+02:00', 'a_time' => '09:05', 'a_json' => ['a' => [1, 2], 'b' => null], 'an_object' => ['x' => new stdClass],
        'a_uuid' => 'B3C1C5A2-6A0B-4C4E-9E43-3E4D4B1F1A2C'])->assertCreated()->getContent();

    // As sent: an empty object stays one.
    expect(json_encode(json_decode($made)->data))->toBe('{"a_string":"Hello","a_text":"Long\ntext","an_integer":-42,"a_big":9007199254740993,"a_decimal":12.5,'
        .'"a_wide":"1234567890123456.5000","a_float":1.25,"a_boolean":false,"a_date":"2026-12-01","a_datetime":"2026-12-01T10:30:15",'
        .'"a_timestamp":"2026-12-01T08:30:00.250Z","a_time":"09:05:00","a_json":{"a":[1,2],"b":null},"an_object":{"x":{}},'
        .'"a_uuid":"b3c1c5a2-6a0b-4c4e-9e43-3e4d4b1f1a2c","id":2,"spot":null}')
        ->and(readEntries('things', ['fields' => 'spot,a_boolean'])['data'][0])->toBe(['spot' => '(1,2)', 'a_boolean' => null])
        ->and(readEntries('things', ['filter' => ['spot' => ['_eq' => '(1,2)']], 'fields' => 'id'])['data'])->toBe([['id' => 1]]);
});

function filtered(array|string $filter, string $table = 'articles'): array
{
    return array_column(readEntries($table, ['filter' => is_array($filter) ? json_encode($filter) : $filter, 'fields' => 'id', 'limit' => 1000])['data'], 'id');
}

it('filters with each operator, combined, and through each kind of relation', function () {
    library();
    $ana = createEntry('authors', ['name' => 'Ana'])['id'];
    createEntry('authors', ['name' => 'Bo']);
    createEntry('articles', ['title' => 'Apples', 'views' => 10, 'author' => $ana, 'comments' => [['text' => 'Nice']], 'tags' => [['tags_id' => ['name' => 'red']]]]);
    createEntry('articles', ['title' => 'Bananas 50%', 'views' => 20, 'author' => 2]);
    createEntry('articles', ['title' => '', 'views' => null]);

    expect(filtered(['title' => ['_eq' => 'Apples']]))->toBe([1])
        ->and(filtered(['title' => 'Apples']))->toBe([1])
        ->and(filtered(['views' => ['_neq' => 10]]))->toBe([2])
        ->and(filtered(['views' => ['_in' => [10, 20]]]))->toBe([1, 2])
        ->and(filtered(['views' => ['_nin' => [10]]]))->toBe([2])
        ->and(filtered(['views' => ['_null' => true]]))->toBe([3])
        ->and(filtered(['views' => ['_nnull' => true]]))->toBe([1, 2])
        ->and(filtered(['views' => ['_lt' => 20]]))->toBe([1])
        ->and(filtered(['views' => ['_lte' => 20]]))->toBe([1, 2])
        ->and(filtered(['views' => ['_gt' => 10]]))->toBe([2])
        ->and(filtered(['views' => ['_gte' => 10]]))->toBe([1, 2])
        ->and(filtered(['views' => ['_between' => [15, 25]]]))->toBe([2])
        ->and(filtered(['title' => ['_contains' => '50%']]))->toBe([2])
        ->and(filtered(['title' => ['_contains' => 'apples']]))->toBe([])
        ->and(filtered(['title' => ['_icontains' => 'APPLES']]))->toBe([1])
        ->and(filtered(['title' => ['_starts_with' => 'Ban']]))->toBe([2])
        ->and(filtered(['title' => ['_empty' => true]]))->toBe([3])
        ->and(filtered(['title' => ['_empty' => false]]))->toBe([1, 2])
        ->and(filtered(['_or' => [['views' => ['_eq' => 10]], ['title' => ['_empty' => true]]]]))->toBe([1, 3])
        ->and(filtered(['_and' => [['views' => ['_gte' => 10]], ['title' => ['_starts_with' => 'B']]]]))->toBe([2])
        ->and(filtered(['author' => ['name' => ['_eq' => 'Ana']]]))->toBe([1])
        ->and(filtered(['author' => ['_eq' => 2]]))->toBe([2])
        ->and(filtered(['comments' => ['text' => ['_eq' => 'Nice']]]))->toBe([1])
        ->and(filtered(['tags' => ['tags_id' => ['name' => ['_eq' => 'red']]]]))->toBe([1])
        ->and(filtered(['articles' => ['tags' => ['tags_id' => ['name' => 'red']]]], 'authors'))->toBe([1])
        // As bracket parameters: values are text.
        ->and(array_column(readEntries('articles', ['filter' => ['views' => ['_gte' => '20']], 'fields' => 'id'])['data'], 'id'))->toBe([2])
        ->and(array_column(readEntries('articles', ['filter' => ['views' => ['_in' => '10,20']], 'fields' => 'id'])['data'], 'id'))->toBe([1, 2]);

    // An author with two matching articles comes once.
    createEntry('articles', ['title' => 'Apricots', 'author' => $ana]);
    expect(filtered(['articles' => ['title' => ['_starts_with' => 'Ap']]], 'authors'))->toBe([1]);
});

it('refuses a filter with an unknown field, an operator the type does not take, or a value of the wrong type', function (array|string $filter, string $error) {
    library();

    $this->getJson('/api/entries/articles?'.http_build_query(['filter' => is_array($filter) ? json_encode($filter) : $filter]))
        ->assertUnprocessable()->assertJsonValidationErrors([$error]);
})->with([
    'an unknown field' => [['nothing' => ['_eq' => 1]], 'filter.nothing'],
    'an unknown field through a relation' => [['author' => ['email' => ['_eq' => 'x']]], 'filter.author.email'],
    'an unknown operator' => [['views' => ['_like' => 1]], 'filter.views._like'],
    'an operator the type does not take' => [['views' => ['_contains' => '1']], 'filter.views._contains'],
    'a value of the wrong type' => [['views' => ['_eq' => 'many']], 'filter.views._eq'],
    'a list where a value goes' => [['views' => ['_between' => [1]]], 'filter.views._between'],
    'a field that is not a relation' => [['title' => ['name' => ['_eq' => 'x']]], 'filter.title'],
    'a list field with an operator' => [['comments' => ['_null' => true]], 'filter.comments._null'],
    'text that is not JSON' => ['{"title":', 'filter'],
]);

it('sorts, pages, searches and counts', function () {
    library();
    foreach (['Cherry' => 5, 'apple' => 30, 'Banana' => 30, 'Date 30' => 1] as $title => $views) {
        createEntry('articles', ['title' => $title, 'views' => $views]);
    }
    $titles = fn (array $query) => array_column(readEntries('articles', [...$query, 'fields' => 'title'])['data'], 'title');

    expect($titles([]))->toBe(['Cherry', 'apple', 'Banana', 'Date 30'])
        ->and($titles(['sort' => 'title']))->toBe(['Banana', 'Cherry', 'Date 30', 'apple'])
        ->and($titles(['sort' => '-views,title']))->toBe(['Banana', 'apple', 'Cherry', 'Date 30'])
        ->and($titles(['sort' => ['-views', 'title']]))->toBe(['Banana', 'apple', 'Cherry', 'Date 30'])
        ->and($titles(['sort' => 'id', 'limit' => 2]))->toBe(['Cherry', 'apple'])
        ->and($titles(['sort' => 'id', 'limit' => 2, 'offset' => 1]))->toBe(['apple', 'Banana'])
        ->and($titles(['sort' => 'id', 'limit' => 3, 'page' => 2]))->toBe(['Date 30'])
        ->and($titles(['search' => 'AN']))->toBe(['Banana'])
        ->and($titles(['search' => '30']))->toBe(['apple', 'Banana', 'Date 30'])
        ->and(readEntries('articles', ['search' => 'an', 'meta' => 'total_count,filter_count', 'limit' => 0]))->toBe(['data' => [], 'meta' => ['total_count' => 4, 'filter_count' => 1]])
        ->and(readEntries('articles', ['filter' => json_encode(['views' => ['_gt' => 4]]), 'meta' => 'filter_count', 'limit' => 1])['meta'])->toBe(['filter_count' => 3])
        ->and(readEntries('articles', ['limit' => 1]))->not->toHaveKey('meta');

    // The table's sort field orders by default.
    $this->patchJson('/api/tables/articles', ['meta' => ['sort_field' => 'views']])->assertOk();
    expect($titles([]))->toBe(['Date 30', 'Cherry', 'apple', 'Banana']);

    foreach ([['sort' => 'nothing'], ['sort' => 'comments'], ['limit' => 1001], ['limit' => -1], ['offset' => 1, 'page' => 1], ['page' => 0], ['meta' => 'everything'], ['fields' => 'nothing'],
        ['fields' => 'title.name']] as $query) {
        $this->getJson('/api/entries/articles?'.http_build_query($query))->assertUnprocessable();
    }
});

it('returns at most 100 entries of a list per parent, in the list\'s order', function () {
    library();
    $this->postJson('/api/fields/comments', ['field' => 'position', 'type' => 'integer'])->assertCreated();
    $this->patchJson('/api/relations/comments/article', ['meta' => ['sort_field' => 'position']])->assertOk();
    createEntry('articles', ['title' => 'One']);
    createEntry('articles', ['title' => 'Two']);
    DB::table('_comments')->insert(array_map(fn (int $index) => ['article' => 1 + $index % 2, 'text' => "c$index", 'position' => 1000 - $index], range(0, 299)));

    $read = readEntries('articles', ['fields' => 'id,comments.position'])['data'];

    expect(array_map(fn (array $article) => count($article['comments']), $read))->toBe([100, 100])
        ->and(array_slice(array_column($read[0]['comments'], 'position'), 0, 3))->toBe([702, 704, 706])
        ->and(array_slice(array_column($read[1]['comments'], 'position'), 0, 3))->toBe([701, 703, 705]);
});

it('checks each value against its field\'s type before any SQL', function (string $field, mixed $value) {
    DB::statement('CREATE TABLE _things (id serial PRIMARY KEY, small smallint, spot point)');
    $this->postJson('/api/fields/things', [
        ['field' => 'a_string', 'type' => 'string', 'schema' => ['max_length' => 5]], ['field' => 'a_text', 'type' => 'text'],
        ['field' => 'an_integer', 'type' => 'integer'], ['field' => 'a_big', 'type' => 'bigInteger'], ['field' => 'a_decimal', 'type' => 'decimal'],
        ['field' => 'a_float', 'type' => 'float'], ['field' => 'a_boolean', 'type' => 'boolean'], ['field' => 'a_date', 'type' => 'date'],
        ['field' => 'a_datetime', 'type' => 'dateTime'], ['field' => 'a_timestamp', 'type' => 'timestamp'], ['field' => 'a_time', 'type' => 'time'],
        ['field' => 'a_uuid', 'type' => 'uuid'], ['field' => 'a_required', 'type' => 'string', 'schema' => ['is_nullable' => false, 'default_value' => 'x']],
    ])->assertCreated();
    addTable('notes');
    addRelation(['kind' => 'm2o', 'table' => 'things', 'field' => 'note', 'related_table' => 'notes']);

    $this->postJson('/api/entries/things', [$field => $value])->assertUnprocessable()->assertJsonValidationErrors([$field]);
    expect(DB::table('_things')->count())->toBe(0);
})->with([
    'a number for text' => ['a_string', 5],
    'text longer than the field' => ['a_string', 'abcdef'],
    'a list for text' => ['a_text', ['a']],
    'a decimal for an integer' => ['an_integer', 1.5],
    'an integer out of range' => ['an_integer', 2147483648],
    'a smallint out of range' => ['small', 40000],
    'text for a big integer' => ['a_big', 'many'],
    'text for a decimal' => ['a_decimal', 'ten'],
    'too many digits for a decimal' => ['a_decimal', 123456.5],
    'a boolean for a float' => ['a_float', true],
    'text for a boolean' => ['a_boolean', 'yes'],
    'a date that does not exist' => ['a_date', '2026-02-30'],
    'a date with a time' => ['a_date', '2026-02-03T10:00:00'],
    'a date and time with a zone' => ['a_datetime', '2026-02-03T10:00:00Z'],
    'a moment that is not ISO' => ['a_timestamp', 'yesterday'],
    'an hour that does not exist' => ['a_time', '25:00'],
    'a uuid that is not one' => ['a_uuid', 'not-a-uuid'],
    'null for a required field' => ['a_required', null],
    'a key of the wrong type for a link' => ['note', 'one'],
    'a value for a column of an unknown type' => ['spot', '(1,2)'],
    'a field that does not exist' => ['nothing', 1],
]);

it('refuses a required field left out on create, and accepts the values each type takes', function () {
    addTable('things', [['field' => 'name', 'type' => 'string', 'schema' => ['is_nullable' => false]], ['field' => 'n', 'type' => 'bigInteger'],
        ['field' => 'price', 'type' => 'decimal'], ['field' => 'ok', 'type' => 'boolean'], ['field' => 'at', 'type' => 'dateTime']]);

    $this->postJson('/api/entries/things', ['n' => 1])->assertUnprocessable()->assertJsonValidationErrors(['name' => 'required']);
    $this->postJson('/api/entries/things', [['name' => 'a'], ['n' => 1]])->assertUnprocessable()->assertJsonValidationErrors(['1.name']);
    $made = createEntry('things', ['name' => 'a', 'n' => '9223372036854775807', 'price' => '-99999.12345', 'ok' => true, 'at' => '2026-12-01']);
    expect($made)->toMatchArray(['n' => PHP_INT_MAX, 'price' => -99999.12345, 'ok' => true, 'at' => '2026-12-01T00:00:00']);
    $this->patchJson("/api/entries/things/{$made['id']}", ['name' => null])->assertUnprocessable()->assertJsonValidationErrors(['name']);
    $this->patchJson("/api/entries/things/{$made['id']}", ['id' => 99])->assertUnprocessable()->assertJsonValidationErrors(['id']);
});

it('fills in the uuid, created and updated fields for the user the request acts for', function () {
    addTable('notes', [['field' => 'text', 'type' => 'text']], ['primary_key' => ['field' => 'id', 'type' => 'uuid'],
        'optional_fields' => ['date_created' => 'date_created', 'date_updated' => 'date_updated', 'user_created' => 'user_created', 'user_updated' => 'user_updated']]);

    $made = createEntry('notes', ['text' => 'Hi'], ['fields' => '*,user_created.name']);
    expect($made['id'])->toMatch('/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/')
        ->and($made['date_created'])->toMatch('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/')
        ->and($made['user_created'])->toBe(['name' => 'Ada'])
        ->and($made['date_updated'])->toBeNull()->and($made['user_updated'])->toBeNull();

    $other = User::factory()->withSpace()->create();
    $changed = $this->actingAs($other)->patchJson("/api/entries/notes/{$made['id']}", ['text' => 'Hello'])->assertOk()->json('data');
    expect($changed['date_updated'])->not->toBeNull()->and($changed['user_updated'])->toBe($other->id)->and($changed['user_created'])->toBe($this->user->id);

    foreach (['date_created' => '2026-01-01T00:00:00Z', 'user_created' => 1, 'date_updated' => null, 'user_updated' => 1] as $field => $value) {
        $this->postJson('/api/entries/notes', ['text' => 'x', $field => $value])->assertUnprocessable()->assertJsonValidationErrors([$field]);
    }
    expect(createEntry('notes', ['id' => 'b3c1c5a2-6a0b-4c4e-9e43-3e4d4b1f1a2c'])['id'])->toBe('b3c1c5a2-6a0b-4c4e-9e43-3e4d4b1f1a2c');
});

it('writes a link to one as a key, null, a new entry or a change to an existing one', function () {
    library();
    $ana = createEntry('authors', ['name' => 'Ana'])['id'];

    $article = createEntry('articles', ['title' => 'One', 'author' => $ana], ['fields' => 'id,author.name']);
    expect($article['author'])->toBe(['name' => 'Ana']);
    $this->patchJson('/api/entries/articles/1?fields=author', ['author' => null])->assertOk()->assertJsonPath('data.author', null);
    $this->patchJson('/api/entries/articles/1?fields=author.*', ['author' => ['name' => 'Bo']])->assertOk()->assertJsonPath('data.author.name', 'Bo')->assertJsonPath('data.author.id', 2);
    $this->patchJson('/api/entries/articles/1?fields=author.*', ['author' => ['id' => $ana, 'name' => 'Ana B']])->assertOk()->assertJsonPath('data.author.id', $ana);
    expect(DB::table('_authors')->orderBy('id')->pluck('name')->all())->toBe(['Ana B', 'Bo']);
    // The new entry's own values are checked too.
    $this->patchJson('/api/entries/articles/1', ['author' => ['name' => null]])->assertUnprocessable()->assertJsonValidationErrors(['author.name']);
    $this->patchJson('/api/entries/articles/1', ['author' => ['nothing' => 1]])->assertUnprocessable()->assertJsonValidationErrors(['author.nothing']);
});

it('writes a linked list whole or by changes, emptying or deleting what it leaves out', function () {
    library();
    $article = createEntry('articles', ['title' => 'One', 'comments' => [['text' => 'a'], ['text' => 'b'], ['text' => 'c']]], ['fields' => 'comments']);
    expect($article['comments'])->toBe([1, 2, 3]);
    $comments = fn () => DB::table('_comments')->orderBy('id')->get(['id', 'article', 'text'])->map(fn ($row) => (array) $row)->all();

    // The whole list: kept by key, changed by object, created without a key; the one left out loses its link.
    $this->patchJson('/api/entries/articles/1?fields=comments.text', ['comments' => [1, ['id' => 2, 'text' => 'B'], ['text' => 'd']]])->assertOk()
        ->assertJsonPath('data.comments', [['text' => 'a'], ['text' => 'B'], ['text' => 'd']]);
    expect($comments())->toBe([['id' => 1, 'article' => 1, 'text' => 'a'], ['id' => 2, 'article' => 1, 'text' => 'B'], ['id' => 3, 'article' => null, 'text' => 'c'],
        ['id' => 4, 'article' => 1, 'text' => 'd']]);

    // By changes: a key that belongs to another entry moves here.
    $this->patchJson('/api/entries/articles/1?fields=comments', ['comments' => ['create' => [['text' => 'e']], 'update' => [['id' => 3, 'text' => 'C']], 'delete' => [1, 4]]])
        ->assertOk()->assertJsonPath('data.comments', [2, 3, 5]);
    expect(DB::table('_comments')->whereNull('article')->pluck('id')->all())->toBe([1, 4]);

    // A relation that deletes what it leaves out.
    $this->patchJson('/api/relations/comments/article', ['meta' => ['one_deselect_action' => 'delete']])->assertOk();
    $this->patchJson('/api/entries/articles/1', ['comments' => ['delete' => [2]]])->assertOk();
    $this->patchJson('/api/entries/articles/1', ['comments' => [3]])->assertOk();
    expect(DB::table('_comments')->orderBy('id')->pluck('id')->all())->toBe([1, 3, 4]);
    $this->patchJson('/api/entries/articles/1?fields=comments', ['comments' => null])->assertOk()->assertJsonPath('data.comments', []);
    expect(DB::table('_comments')->orderBy('id')->pluck('id')->all())->toBe([1, 4]);

    $this->patchJson('/api/entries/articles/1', ['comments' => [99]])->assertUnprocessable()->assertJsonValidationErrors(['comments.0']);
    $this->patchJson('/api/entries/articles/1', ['comments' => ['add' => []]])->assertUnprocessable()->assertJsonValidationErrors(['comments.add']);
    $this->patchJson('/api/entries/articles/1', ['comments' => ['update' => [['text' => 'no key']]]])->assertUnprocessable()->assertJsonValidationErrors(['comments.update.0.id']);
});

it('refuses to empty a required link when a list leaves an entry out', function () {
    library();
    createEntry('articles', ['title' => 'One', 'comments' => [['text' => 'a']]]);
    $this->patchJson('/api/fields/comments/article', ['schema' => ['is_nullable' => false]])->assertOk();

    $this->patchJson('/api/entries/articles/1', ['comments' => []])->assertUnprocessable()->assertJsonValidationErrors(['comments']);
    expect(DB::table('_comments')->value('article'))->toBe(1);
});

it('numbers new list entries after the last when the relation has a sort field', function () {
    library();
    addRelation(['kind' => 'm2m', 'table' => 'articles', 'field' => 'topics', 'related_table' => 'tags', 'sort_field' => 'position']);
    $this->postJson('/api/fields/comments', ['field' => 'position', 'type' => 'integer'])->assertCreated();
    $this->patchJson('/api/relations/comments/article', ['meta' => ['sort_field' => 'position']])->assertOk();

    createEntry('articles', ['title' => 'One', 'comments' => [['text' => 'a'], ['text' => 'b', 'position' => 7]], 'topics' => [['tags_id' => ['name' => 'x']]]]);
    $this->patchJson('/api/entries/articles/1', ['comments' => ['create' => [['text' => 'c']]], 'topics' => ['create' => [['tags_id' => ['name' => 'y']]]]])->assertOk();

    expect(DB::table('_comments')->orderBy('id')->pluck('position')->all())->toBe([1, 7, 8])
        ->and(DB::table('_articles_tags_1')->orderBy('id')->pluck('position')->all())->toBe([1, 2])
        ->and($this->getJson('/api/entries/articles/1?fields=comments.text')->json('data.comments'))->toBe([['text' => 'a'], ['text' => 'b'], ['text' => 'c']]);
});

it('writes a many to many through its junction entries, in both forms', function () {
    library();
    createEntry('tags', ['name' => 'red']);

    $article = createEntry('articles', ['title' => 'One', 'tags' => [['tags_id' => 1], ['tags_id' => ['name' => 'blue']]]], ['fields' => 'tags.id,tags.tags_id.name']);
    expect($article['tags'])->toBe([['id' => 1, 'tags_id' => ['name' => 'red']], ['id' => 2, 'tags_id' => ['name' => 'blue']]]);

    // Whole: the junction entry left out is deleted (a many to many deletes), the tag stays.
    $this->patchJson('/api/entries/articles/1?fields=tags.tags_id', ['tags' => [2, ['tags_id' => ['name' => 'green']]]])->assertOk()
        ->assertJsonPath('data.tags', [['tags_id' => 2], ['tags_id' => 3]]);
    expect(DB::table('_articles_tags')->orderBy('id')->pluck('id')->all())->toBe([2, 3])->and(DB::table('_tags')->count())->toBe(3);

    $this->patchJson('/api/entries/articles/1?fields=tags.tags_id', ['tags' => ['create' => [['tags_id' => 1]], 'update' => [['id' => 2, 'tags_id' => 3]], 'delete' => [3]]])->assertOk()
        ->assertJsonPath('data.tags', [['tags_id' => 3], ['tags_id' => 1]]);
    // From the other side.
    $this->getJson('/api/entries/tags/3?fields=articles.articles_id.title')->assertOk()->assertJsonPath('data.articles', [['articles_id' => ['title' => 'One']]]);
});

it('answers a unique value taken, on insert and on update', function () {
    addTable('things', [['field' => 'code', 'type' => 'string', 'schema' => ['is_unique' => true]]]);
    createEntry('things', ['code' => 'a']);
    createEntry('things', ['code' => 'b']);

    $this->postJson('/api/entries/things', ['code' => 'a'])->assertConflict()->assertJsonPath('errors', ['code' => ['This value is taken.']]);
    $this->postJson('/api/entries/things', [['code' => 'c'], ['code' => 'a']])->assertConflict()->assertJsonPath('errors', ['1.code' => ['This value is taken.']]);
    $this->patchJson('/api/entries/things/2', ['code' => 'a'])->assertConflict()->assertJsonPath('errors', ['code' => ['This value is taken.']]);
    expect(DB::table('_things')->orderBy('id')->pluck('code')->all())->toBe(['a', 'b']);
});

it('answers a link to no entry, on insert and update, and a delete a link blocks', function () {
    library();
    $this->patchJson('/api/relations/articles/author', ['schema' => ['on_delete' => 'RESTRICT']])->assertOk();
    createEntry('authors', ['name' => 'Ana']);
    createEntry('articles', ['title' => 'One', 'author' => 1]);

    $this->postJson('/api/entries/articles', ['title' => 'Two', 'author' => 9])->assertUnprocessable()->assertJsonValidationErrors(['author' => 'no such entry']);
    $this->patchJson('/api/entries/articles/1', ['author' => 9])->assertUnprocessable()->assertJsonValidationErrors(['author']);
    $this->patchJson('/api/entries/authors/1', ['articles' => [['title' => 'Three', 'tags' => [['tags_id' => 9]]]]])->assertUnprocessable()
        ->assertJsonValidationErrors(['articles.0.tags.0.tags_id']);
    $this->deleteJson('/api/entries/authors/1')->assertConflict()->assertJsonPath('fields', [['table' => 'articles', 'field' => 'author']]);
    expect(DB::table('_authors')->count())->toBe(1)->and(DB::table('_articles')->count())->toBe(1);
});

it('answers what only the database refuses: an empty required column, a value too long, a number out of range', function () {
    DB::statement('CREATE TABLE _things (id serial PRIMARY KEY, code varchar(3), amount numeric(3, 0), label text NOT NULL DEFAULT \'x\')');
    DB::statement('CREATE TABLE _parts (id serial PRIMARY KEY, thing integer NOT NULL REFERENCES _things (id) ON DELETE SET NULL)');
    // Triggers write what the values sent did not: what the API checks cannot see.
    DB::unprepared("CREATE FUNCTION spoil() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
        IF NEW.label = 'long' THEN NEW.code := 'abcd'; END IF;
        IF NEW.label = 'big' THEN NEW.amount := 5000; END IF;
        IF NEW.label = 'none' THEN NEW.label := NULL; END IF;
        RETURN NEW; END $$;
        CREATE TRIGGER spoil BEFORE INSERT OR UPDATE ON _things FOR EACH ROW EXECUTE FUNCTION spoil()");
    createEntry('things', ['label' => 'ok']);
    createEntry('parts', ['thing' => 1]);

    foreach (['long' => 'longer', 'big' => 'out of range', 'none' => 'required'] as $label => $message) {
        $this->postJson('/api/entries/things', ['label' => $label])->assertUnprocessable()->assertJsonValidationErrors([$label === 'none' ? 'label' : 'things' => $message]);
        $this->patchJson('/api/entries/things/1', ['label' => $label])->assertUnprocessable()->assertJsonValidationErrors([$label === 'none' ? 'label' : 'things' => $message]);
    }
    // Deleting the thing would empty the part's required link.
    $this->deleteJson('/api/entries/things/1')->assertUnprocessable()->assertJsonValidationErrors(['parts.thing' => 'required']);
    expect(DB::table('_things')->pluck('label')->all())->toBe(['ok']);
});

it('moves the sequence past a key written by hand', function () {
    addTable('notes', [['field' => 'text', 'type' => 'text']]);

    // A key below the sequence's start, then one ahead of it, then one behind it: the sequence only moves forward.
    createEntry('notes', ['id' => -5, 'text' => 'below']);
    createEntry('notes', ['id' => 10, 'text' => 'by hand']);
    createEntry('notes', ['id' => 3, 'text' => 'behind']);
    expect(createEntry('notes', ['text' => 'next'])['id'])->toBe(11);
    $this->postJson('/api/entries/notes', ['id' => 11])->assertConflict()->assertJsonPath('errors', ['id' => ['This value is taken.']]);
});

it('reads users with their id and name only, also through a link, and refuses every write to them', function () {
    addTable('notes', [['field' => 'text', 'type' => 'text']]);
    addRelation(['kind' => 'm2o', 'table' => 'notes', 'field' => 'owner', 'related_table' => 'users']);
    createEntry('notes', ['text' => 'Mine', 'owner' => $this->user->id]);

    expect(readEntries('users')['data'])->toBe([['id' => $this->user->id, 'name' => 'Ada']])
        ->and($this->getJson('/api/entries/notes/1?fields=owner.*')->json('data'))->toBe(['owner' => ['id' => $this->user->id, 'name' => 'Ada']]);
    $this->getJson('/api/entries/users?fields=email')->assertUnprocessable()->assertJsonValidationErrors(['fields']);
    $this->getJson('/api/entries/notes?fields=owner.email')->assertUnprocessable();
    $this->getJson('/api/entries/users?'.http_build_query(['filter' => json_encode(['email' => ['_eq' => 'x']])]))->assertUnprocessable();
    $this->getJson('/api/entries/users?search='.urlencode($this->user->email))->assertOk()->assertJsonPath('data', []);

    $this->postJson('/api/entries/users', ['name' => 'Eve'])->assertForbidden();
    $this->patchJson('/api/entries/users/'.$this->user->id, ['name' => 'Eve'])->assertForbidden();
    $this->patchJson('/api/entries/users', ['keys' => [$this->user->id], 'data' => ['name' => 'Eve']])->assertForbidden();
    $this->deleteJson('/api/entries/users/'.$this->user->id)->assertForbidden();
    $this->deleteJson('/api/entries/users', [$this->user->id])->assertForbidden();
    $this->patchJson('/api/entries/notes/1', ['owner' => ['name' => 'Eve']])->assertForbidden();
    $this->patchJson('/api/entries/notes/1', ['owner' => ['id' => $this->user->id, 'name' => 'Eve']])->assertForbidden();
    expect(DB::table('users')->where('name', 'Eve')->exists())->toBeFalse();
});

it('changes and deletes several entries at once, and a failure on the last leaves nothing behind', function () {
    library();
    createEntry('articles', [['title' => 'One'], ['title' => 'Two'], ['title' => 'Three']]);

    $this->patchJson('/api/entries/articles?fields=title,views', ['keys' => [1, 2], 'data' => ['views' => 5]])->assertOk()
        ->assertJsonPath('data', [['title' => 'One', 'views' => 5], ['title' => 'Two', 'views' => 5]]);
    $this->patchJson('/api/entries/articles?fields=views', [['id' => 3, 'views' => 7], ['id' => 1, 'views' => 8]])->assertOk()->assertJsonPath('data', [['views' => 7], ['views' => 8]]);
    $this->patchJson('/api/entries/articles', [['views' => 1]])->assertUnprocessable()->assertJsonValidationErrors(['0.id']);
    $this->patchJson('/api/entries/articles', ['keys' => [1, 99], 'data' => ['views' => 1]])->assertUnprocessable()->assertJsonValidationErrors(['keys.1']);

    // Each fails on its last entry, after the others were written.
    $this->postJson('/api/entries/articles', [['title' => 'Four', 'author' => ['name' => 'Ana']], ['title' => 'Five', 'comments' => [['text' => 'x']]], ['title' => str_repeat('x', 21)]])
        ->assertUnprocessable()->assertJsonValidationErrors(['2.title']);
    $this->patchJson('/api/entries/articles', [['id' => 1, 'title' => 'Changed', 'comments' => [['text' => 'y']]], ['id' => 2, 'author' => 99]])
        ->assertUnprocessable()->assertJsonValidationErrors(['1.author']);
    expect(DB::table('_articles')->orderBy('id')->pluck('title')->all())->toBe(['One', 'Two', 'Three'])
        ->and(DB::table('_authors')->count())->toBe(0)->and(DB::table('_comments')->count())->toBe(0);

    $this->deleteJson('/api/entries/articles', [1, 2])->assertNoContent();
    $this->deleteJson('/api/entries/articles', ['keys' => [3, 99]])->assertUnprocessable()->assertJsonValidationErrors(['keys.1']);
    $this->deleteJson('/api/entries/articles', ['keys' => [3]])->assertNoContent();
    expect(DB::table('_articles')->count())->toBe(0);
});

it('reads and writes a table made by hand, with a text key', function () {
    DB::statement('CREATE TABLE _codes (code varchar(10) PRIMARY KEY, label text, made timestamp with time zone DEFAULT now())');

    $made = createEntry('codes', ['code' => 'ab-1', 'label' => 'One']);
    expect($made)->toMatchArray(['code' => 'ab-1', 'label' => 'One'])->and($made['made'])->not->toBeNull();
    createEntry('codes', ['code' => '42', 'label' => 'Two']);
    $this->getJson('/api/entries/codes/42')->assertOk()->assertJsonPath('data.label', 'Two');
    $this->patchJson('/api/entries/codes/42', ['label' => 'Changed'])->assertOk()->assertJsonPath('data.label', 'Changed');
    $this->getJson('/api/entries/codes/'.str_repeat('x', 11))->assertNotFound();
    $this->postJson('/api/entries/codes', ['label' => 'no key'])->assertUnprocessable()->assertJsonValidationErrors(['code']);
    $this->deleteJson('/api/entries/codes/42')->assertNoContent();
    expect(DB::table('_codes')->pluck('code')->all())->toBe(['ab-1']);
});

it('refuses a text key that its URL could not address: one with a slash, or a dot or two', function (string $code) {
    DB::statement('CREATE TABLE _codes (code varchar(10) PRIMARY KEY)');
    addTable('things');
    addRelation(['kind' => 'o2m', 'table' => 'things', 'field' => 'codes', 'related_table' => 'codes', 'related_field' => 'thing']);

    $this->postJson('/api/entries/codes', ['code' => $code])->assertUnprocessable()->assertJsonValidationErrors(['code']);
    $this->postJson('/api/entries/codes', [['code' => 'fine'], ['code' => $code]])->assertUnprocessable()->assertJsonValidationErrors(['1.code']);
    $this->postJson('/api/entries/things', ['codes' => ['create' => [['code' => $code]]]])->assertUnprocessable()->assertJsonValidationErrors(['codes.create.0.code']);
    expect(DB::table('_codes')->count())->toBe(0)->and(DB::table('_things')->count())->toBe(0);
    createEntry('codes', ['code' => 'a.b']);
})->with(['a/b', '/', '.', '..']);

it('refuses entries to a guest and to an account without an active personal space', function () {
    addTable('notes');

    nextRequest()->actingAs(User::factory()->admin()->create())->getJson('/api/entries/notes')->assertForbidden();
    nextRequest()->actingAs(User::factory()->admin()->create())->postJson('/api/entries/notes', [])->assertForbidden();
    expect(DB::table('_notes')->count())->toBe(0);
});

it('answers hostile input with a 422 or a 404, never a 500', function (string $method, string $uri, mixed $body, int $status) {
    library();
    addTable('notes', [['field' => 'data', 'type' => 'json']]);
    createEntry('articles', ['title' => 'One']);

    $this->call($method, $uri, server: ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'], content: $body === null ? null : json_encode($body))
        ->assertStatus($status);
})->with([
    'a key that is not a number' => ['GET', '/api/entries/articles/1%20OR%201=1', null, 404],
    'a key out of range' => ['GET', '/api/entries/articles/99999999999999999999', null, 404],
    'a NUL in a contains' => ['GET', '/api/entries/articles?filter[title][_contains]=%00', null, 422],
    'bytes that are not UTF-8 in a filter' => ['GET', '/api/entries/articles?filter[title][_contains]=%FF', null, 422],
    'bytes that are not UTF-8 in a search' => ['GET', '/api/entries/articles?search=%FF', null, 422],
    'null for contains' => ['GET', '/api/entries/articles?filter='.urlencode('{"title":{"_contains":null}}'), null, 422],
    'a list of values too long' => ['GET', '/api/entries/articles?filter[id][_in]='.implode(',', range(1, 1001)), null, 422],
    'a nested array as fields' => ['GET', '/api/entries/articles?fields[a][b]=x', null, 422],
    'a NUL inside a JSON value' => ['POST', '/api/entries/notes', ['data' => ['a' => "x\0"]], 422],
    'a scalar body' => ['POST', '/api/entries/notes', 5, 422],
    'a list for a link to one' => ['POST', '/api/entries/articles', ['author' => [1, 2]], 422],
    'an object for a list entry key' => ['PATCH', '/api/entries/articles/1', ['comments' => ['delete' => [['id' => 1]]]], 422],
    'too many entries' => ['POST', '/api/entries/notes', array_fill(0, 1001, new stdClass), 422],
    'an empty list' => ['POST', '/api/entries/notes', [], 422],
    'an empty list of keys' => ['DELETE', '/api/entries/notes', [], 422],
]);
