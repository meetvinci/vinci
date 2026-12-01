<?php

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// Tables and fields of the data model through /api, each change checked against PostgreSQL's catalog and the rows.
beforeEach(function () {
    $this->actingAs(User::factory()->withSpace()->create());
});

function column(string $table, string $column): ?array
{
    return collect(Schema::getColumns($table))->firstWhere('name', $column);
}

// The indexes on one column alone, by kind.
function indexesOn(string $table, string $column): array
{
    return collect(Schema::getIndexes($table))->filter(fn (array $index) => $index['columns'] === [$column])
        ->map(fn (array $index) => $index['primary'] ? 'primary' : ($index['unique'] ? 'unique' : 'index'))->sort()->values()->all();
}

function fieldRow(string $table, string $field): ?object
{
    return DB::table('data_fields')->where('table_key', $table)->where('field_key', $field)->first();
}

function makeTable(string $table = 'articles', array $body = []): array
{
    return test()->postJson('/api/tables', ['table' => $table, ...$body])->assertCreated()->json('data');
}

it('refuses the data model routes to a guest and to an account without an active personal space', function () {
    nextRequest()->getJson('/api/schema')->assertUnauthorized();
    nextRequest()->actingAs(User::factory()->admin()->create())->getJson('/api/schema')->assertForbidden();
    nextRequest()->actingAs(User::factory()->admin()->create())->postJson('/api/tables', ['table' => 'articles'])->assertForbidden();
    expect(Schema::hasTable('_articles'))->toBeFalse();
});

it('creates a table with each kind of primary key', function (array $primaryKey, string $type, string $columnType, bool $autoIncrement, ?array $special) {
    $table = makeTable('things', ['primary_key' => $primaryKey]);

    $field = $primaryKey['field'] ?? 'id';
    expect($table['table'])->toBe('things')
        ->and($table['schema'])->toBe(['name' => 'things'])
        ->and($table['fields'])->toHaveCount(1)
        ->and($table['fields'][0])->toMatchArray(['table' => 'things', 'field' => $field, 'type' => $type])
        ->and($table['fields'][0]['schema'])->toMatchArray(['is_primary_key' => true, 'has_auto_increment' => $autoIncrement, 'is_nullable' => false])
        ->and($table['fields'][0]['meta']['special'])->toBe($special)
        ->and(column('_things', $field)['type'])->toBe($columnType)
        ->and(indexesOn('_things', $field))->toBe(['primary'])
        ->and(DB::table('data_tables')->where('table_key', 'things')->exists())->toBeTrue()
        ->and(json_decode(fieldRow('things', $field)->special))->toBe($special);
})->with([
    'auto-increment integer, the default' => [[], 'integer', 'integer', true, null],
    'auto-increment big integer' => [['type' => 'bigInteger'], 'bigInteger', 'bigint', true, null],
    'uuid' => [['field' => 'uid', 'type' => 'uuid'], 'uuid', 'uuid', false, ['uuid']],
    'manual text' => [['field' => 'code', 'type' => 'string'], 'string', 'character varying(255)', false, null],
]);

it('creates the optional fields with their table settings', function () {
    $table = makeTable('tasks', ['optional_fields' => ['archive' => 'archived', 'sort' => 'sort', 'date_created' => 'date_created', 'date_updated' => 'changed_at']]);

    expect(array_column($table['fields'], 'field'))->toBe(['id', 'archived', 'sort', 'date_created', 'changed_at'])
        ->and($table['meta'])->toMatchArray(['archive_field' => 'archived', 'archive_value' => 'true', 'unarchive_value' => 'false', 'sort_field' => 'sort'])
        ->and(column('_tasks', 'archived'))->toMatchArray(['type' => 'boolean', 'nullable' => false, 'default' => 'false'])
        ->and(column('_tasks', 'sort')['type'])->toBe('integer')
        ->and(column('_tasks', 'date_created')['type'])->toBe('timestamp with time zone')
        ->and(column('_tasks', 'changed_at')['type'])->toBe('timestamp with time zone')
        ->and(json_decode(fieldRow('tasks', 'date_created')->special))->toBe(['date-created'])
        ->and(json_decode(fieldRow('tasks', 'changed_at')->special))->toBe(['date-updated'])
        ->and(json_decode(fieldRow('tasks', 'archived')->special))->toBe(['cast-boolean']);
});

it('refuses the created and updated user fields until relations exist', function () {
    $this->postJson('/api/tables', ['table' => 'tasks', 'optional_fields' => ['user_created' => 'user_created']])
        ->assertUnprocessable()->assertJsonValidationErrors(['optional_fields.user_created' => 'arrive with relations']);
    expect(Schema::hasTable('_tasks'))->toBeFalse();
});

it('adds a field of every accepted type and reads its type back', function () {
    makeTable();
    $types = ['string' => 'character varying', 'text' => 'text', 'integer' => 'integer', 'bigInteger' => 'bigint', 'decimal' => 'numeric',
        'float' => 'double precision', 'boolean' => 'boolean', 'date' => 'date', 'dateTime' => 'timestamp without time zone',
        'timestamp' => 'timestamp with time zone', 'time' => 'time without time zone', 'json' => 'jsonb', 'uuid' => 'uuid'];

    $added = $this->postJson('/api/fields/articles', collect($types)->keys()->map(fn (string $type) => ['field' => strtolower("a_$type"), 'type' => $type])->all())
        ->assertCreated()->json('data');

    expect(array_column($added, 'type'))->toBe(array_keys($types));
    $read = collect($this->getJson('/api/tables/articles')->assertOk()->json('data.fields'))->keyBy('field');
    foreach ($types as $type => $dataType) {
        $field = strtolower("a_$type");
        expect($read[$field]['type'])->toBe($type)
            ->and($read[$field]['schema']['data_type'])->toBe($dataType)
            ->and(DB::selectOne('SELECT atttypid::regtype::text AS type FROM pg_attribute WHERE attrelid = ?::regclass AND attname = ?', ['_articles', $field])->type)->toBe($dataType);
    }
    expect(column('_articles', 'a_string')['type'])->toBe('character varying(255)')
        ->and(column('_articles', 'a_decimal')['type'])->toBe('numeric(10,5)')
        ->and(json_decode(fieldRow('articles', 'a_json')->special))->toBe(['cast-json'])
        ->and(json_decode(fieldRow('articles', 'a_boolean')->special))->toBe(['cast-boolean'])
        ->and(json_decode(fieldRow('articles', 'a_uuid')->special))->toBe(['uuid'])
        ->and(fieldRow('articles', 'a_text')->special)->toBeNull();
});

it('creates a field with its column settings and metadata', function () {
    makeTable();

    $field = $this->postJson('/api/fields/articles', ['field' => 'title', 'type' => 'string',
        'schema' => ['max_length' => 120, 'is_nullable' => false, 'default_value' => "it's new", 'is_unique' => true, 'is_indexed' => true],
        'meta' => ['interface' => 'input', 'note' => 'The headline', 'width' => 'half', 'options' => ['trim' => true]]])->assertCreated()->json('data');

    expect($field['schema'])->toMatchArray(['data_type' => 'character varying', 'max_length' => 120, 'is_nullable' => false,
        'default_value' => "it's new", 'is_unique' => true, 'is_indexed' => true, 'is_primary_key' => false])
        ->and($field['meta'])->toMatchArray(['interface' => 'input', 'note' => 'The headline', 'width' => 'half', 'options' => ['trim' => true], 'sort' => 2])
        ->and(column('_articles', 'title'))->toMatchArray(['type' => 'character varying(120)', 'nullable' => false])
        ->and(indexesOn('_articles', 'title'))->toBe(['index', 'unique'])
        ->and(collect(Schema::getIndexes('_articles'))->pluck('name')->all())->toContain('_articles_title_unique', '_articles_title_index');
});

it('changes a column\'s default, nullability, length, unique constraint and index', function () {
    makeTable();
    $this->postJson('/api/fields/articles', ['field' => 'title', 'type' => 'string'])->assertCreated();
    $this->postJson('/api/fields/articles', ['field' => 'views', 'type' => 'integer', 'schema' => ['default_value' => 0]])->assertCreated();
    DB::table('_articles')->insert(['title' => 'One']);

    $this->patchJson('/api/fields/articles/title', ['schema' => ['max_length' => 300, 'default_value' => 'Untitled', 'is_nullable' => false]])->assertOk()
        ->assertJsonPath('data.schema.max_length', 300)->assertJsonPath('data.schema.default_value', 'Untitled')->assertJsonPath('data.schema.is_nullable', false);
    expect(column('_articles', 'title'))->toMatchArray(['type' => 'character varying(300)', 'nullable' => false, 'default' => "'Untitled'::character varying"]);

    $this->patchJson('/api/fields/articles/title', ['schema' => ['is_unique' => true, 'is_indexed' => true]])->assertOk()
        ->assertJsonPath('data.schema.is_unique', true)->assertJsonPath('data.schema.is_indexed', true);
    expect(indexesOn('_articles', 'title'))->toBe(['index', 'unique']);

    $this->patchJson('/api/fields/articles/title', ['schema' => ['is_unique' => false, 'is_indexed' => false]])->assertOk();
    expect(indexesOn('_articles', 'title'))->toBe([]);

    // A change that leaves the default out keeps it; a null one drops it.
    $this->patchJson('/api/fields/articles/views', ['schema' => ['is_nullable' => false]])->assertOk()->assertJsonPath('data.schema.default_value', 0);
    expect(column('_articles', 'views'))->toMatchArray(['nullable' => false, 'default' => '0']);
    $this->patchJson('/api/fields/articles/views', ['schema' => ['default_value' => null, 'is_nullable' => true]])->assertOk()->assertJsonPath('data.schema.default_value', null);
    expect(column('_articles', 'views'))->toMatchArray(['nullable' => true, 'default' => null]);

    $this->patchJson('/api/fields/articles/title', ['meta' => ['note' => 'Shown in lists', 'hidden' => true]])->assertOk()
        ->assertJsonPath('data.meta.note', 'Shown in lists')->assertJsonPath('data.meta.hidden', true)->assertJsonPath('data.meta.sort', 2);
});

it('refuses to make a field required while entries have no value in it', function () {
    makeTable();
    $this->postJson('/api/fields/articles', ['field' => 'title', 'type' => 'string'])->assertCreated();
    DB::table('_articles')->insert(['title' => null]);

    $this->patchJson('/api/fields/articles/title', ['schema' => ['is_nullable' => false]])->assertConflict();

    expect(column('_articles', 'title')['nullable'])->toBeTrue();
});

it('refuses a unique constraint over duplicate values, and a length the values do not fit', function () {
    makeTable();
    $this->postJson('/api/fields/articles', ['field' => 'title', 'type' => 'string'])->assertCreated();
    DB::table('_articles')->insert([['title' => 'Same title'], ['title' => 'Same title']]);

    $this->patchJson('/api/fields/articles/title', ['schema' => ['is_unique' => true]])->assertConflict();
    $this->patchJson('/api/fields/articles/title', ['schema' => ['max_length' => 4]])->assertConflict();

    expect(indexesOn('_articles', 'title'))->toBe([])->and(column('_articles', 'title')['type'])->toBe('character varying(255)');
});

it('refuses invalid or reserved names', function (string $method, string $uri, array $body, string $error) {
    makeTable();

    $this->json($method, $uri, $body)->assertUnprocessable()->assertJsonValidationErrors([$error]);
})->with([
    'a table key with a capital' => ['POST', '/api/tables', ['table' => 'Articles2'], 'table'],
    'a table key that starts with a digit' => ['POST', '/api/tables', ['table' => '1articles'], 'table'],
    'a table key with SQL in it' => ['POST', '/api/tables', ['table' => 'x"; drop table users; --'], 'table'],
    'a table key longer than 62' => ['POST', '/api/tables', ['table' => str_repeat('a', 63)], 'table'],
    'the reserved key users' => ['POST', '/api/tables', ['table' => 'users'], 'table'],
    'a field key with a dash' => ['POST', '/api/fields/articles', ['field' => 'first-name', 'type' => 'string'], 'field'],
    'a field key longer than 63' => ['POST', '/api/fields/articles', ['field' => str_repeat('a', 64), 'type' => 'string'], 'field'],
    'a system column name' => ['POST', '/api/fields/articles', ['field' => 'ctid', 'type' => 'string'], 'field'],
    'an unknown type' => ['POST', '/api/fields/articles', ['field' => 'title', 'type' => 'varchar'], 'type'],
    'a primary key field with a bad name' => ['POST', '/api/tables', ['table' => 'notes', 'primary_key' => ['field' => 'Id']], 'primary_key.field'],
    'a default of the wrong type' => ['POST', '/api/fields/articles', ['field' => 'count', 'type' => 'integer', 'schema' => ['default_value' => 'many']], 'schema.default_value'],
    'a default longer than the field' => ['POST', '/api/fields/articles', ['field' => 'code', 'type' => 'string', 'schema' => ['max_length' => 4, 'default_value' => 'abcde']], 'schema.default_value'],
    'a length on a number' => ['POST', '/api/fields/articles', ['field' => 'count', 'type' => 'integer', 'schema' => ['max_length' => 3]], 'schema.max_length'],
    'an unknown schema setting' => ['POST', '/api/fields/articles', ['field' => 'title', 'type' => 'string', 'schema' => ['is_primary_key' => true]], 'schema'],
    'a special the type cannot have' => ['POST', '/api/fields/articles', ['field' => 'title', 'type' => 'string', 'meta' => ['special' => ['m2o']]], 'meta.special.0'],
    'a sort field the table does not have' => ['POST', '/api/tables', ['table' => 'notes', 'meta' => ['sort_field' => 'position']], 'meta.sort_field'],
    'two fields with one name' => ['POST', '/api/tables', ['table' => 'notes', 'fields' => [['field' => 'id', 'type' => 'string']]], 'fields'],
]);

it('refuses a table or field that already exists', function () {
    makeTable();
    $this->postJson('/api/fields/articles', ['field' => 'title', 'type' => 'string'])->assertCreated();

    $this->postJson('/api/tables', ['table' => 'articles'])->assertConflict();
    $this->postJson('/api/fields/articles', ['field' => 'title', 'type' => 'text'])->assertConflict();
    $this->postJson('/api/fields/articles', ['field' => 'id', 'type' => 'text'])->assertConflict();
});

it('never changes a field\'s key or type, nor deletes the primary key', function () {
    makeTable();
    $this->postJson('/api/fields/articles', ['field' => 'title', 'type' => 'string'])->assertCreated();

    $this->patchJson('/api/fields/articles/title', ['type' => 'text'])->assertUnprocessable()->assertJsonValidationErrors(['type' => 'cannot change']);
    $this->patchJson('/api/fields/articles/title', ['field' => 'headline'])->assertUnprocessable()->assertJsonValidationErrors(['field' => 'cannot change']);
    $this->patchJson('/api/fields/articles/id', ['schema' => ['is_nullable' => true]])->assertUnprocessable()->assertJsonValidationErrors(['schema']);
    $this->deleteJson('/api/fields/articles/id')->assertConflict();
    $this->patchJson('/api/tables/articles', ['table' => 'posts'])->assertUnprocessable()->assertJsonValidationErrors(['table' => 'cannot change']);

    expect(column('_articles', 'title')['type'])->toBe('character varying(255)')->and(column('_articles', 'id'))->not->toBeNull();
});

it('answers 404 for an unknown table or field', function () {
    makeTable();

    $this->getJson('/api/tables/nothing')->assertNotFound();
    $this->getJson('/api/tables/Bad-Name')->assertNotFound();
    $this->postJson('/api/fields/nothing', ['field' => 'title', 'type' => 'string'])->assertNotFound();
    $this->patchJson('/api/fields/articles/nothing', ['meta' => ['note' => 'x']])->assertNotFound();
    $this->deleteJson('/api/fields/articles/nothing')->assertNotFound();
    $this->deleteJson('/api/tables/nothing')->assertNotFound();
});

it('adds several fields in one transaction: a failure leaves none of them', function () {
    makeTable();
    DB::table('_articles')->insert(['id' => 1]);

    // The second column is required with no default, which the existing entry refuses.
    $this->postJson('/api/fields/articles', [['field' => 'title', 'type' => 'string'], ['field' => 'views', 'type' => 'integer', 'schema' => ['is_nullable' => false]]])
        ->assertConflict();
    $this->postJson('/api/fields/articles', [['field' => 'title', 'type' => 'string'], ['field' => 'Views', 'type' => 'integer']])
        ->assertUnprocessable()->assertJsonValidationErrors(['1.field']);

    expect(column('_articles', 'title'))->toBeNull()->and(fieldRow('articles', 'title'))->toBeNull()
        ->and(DB::table('data_fields')->where('table_key', 'articles')->pluck('field_key')->all())->toBe(['id']);
});

it('creates a table with its fields in one transaction: a failure leaves no table and no rows', function () {
    // The unique constraint's name is taken by that table, which PostgreSQL finds only once the table exists.
    makeTable('notes_title_unique');

    $this->postJson('/api/tables', ['table' => 'notes', 'fields' => [['field' => 'title', 'type' => 'string', 'schema' => ['is_unique' => true]]]])
        ->assertConflict();

    expect(Schema::hasTable('_notes'))->toBeFalse()
        ->and(DB::table('data_tables')->where('table_key', 'notes')->exists())->toBeFalse()
        ->and(DB::table('data_fields')->where('table_key', 'notes')->exists())->toBeFalse();
});

it('deletes a field with its column, its row and the table settings that name it', function () {
    makeTable('tasks', ['optional_fields' => ['sort' => 'position', 'archive' => 'archived']]);

    $this->deleteJson('/api/fields/tasks/position')->assertNoContent();
    $this->deleteJson('/api/fields/tasks/archived')->assertNoContent();

    expect(column('_tasks', 'position'))->toBeNull()->and(column('_tasks', 'archived'))->toBeNull()
        ->and(fieldRow('tasks', 'position'))->toBeNull()
        ->and(DB::table('data_tables')->where('table_key', 'tasks')->first())->toMatchObject(['sort_field' => null, 'archive_field' => null]);
});

it('deletes a table with its rows', function () {
    makeTable('notes', ['fields' => [['field' => 'title', 'type' => 'string']], 'meta' => ['icon' => 'note']]);

    $this->deleteJson('/api/tables/notes')->assertNoContent();

    expect(Schema::hasTable('_notes'))->toBeFalse()
        ->and(DB::table('data_tables')->where('table_key', 'notes')->exists())->toBeFalse()
        ->and(DB::table('data_fields')->where('table_key', 'notes')->exists())->toBeFalse();
    $this->getJson('/api/tables/notes')->assertNotFound();
});

it('refuses to delete a table other tables link to, naming the linking fields', function () {
    makeTable('authors');
    makeTable('articles');
    DB::statement('ALTER TABLE _articles ADD COLUMN author integer REFERENCES _authors (id)');

    $this->deleteJson('/api/tables/authors')->assertConflict()->assertJsonPath('fields', [['table' => 'articles', 'field' => 'author']]);
    expect(Schema::hasTable('_authors'))->toBeTrue();

    $this->deleteJson('/api/fields/articles/author')->assertNoContent();
    $this->deleteJson('/api/tables/authors')->assertNoContent();
});

it('reads tables, columns and foreign keys made by hand, with no metadata', function () {
    DB::statement('CREATE TABLE _places (id serial PRIMARY KEY, name text NOT NULL, spot point, span int4range, code varchar(8) UNIQUE)');
    DB::statement('CREATE TABLE _visits (id uuid PRIMARY KEY, place integer REFERENCES _places (id) ON DELETE CASCADE)');
    // Not in the overview: no single-column primary key, or not a data model name.
    DB::statement('CREATE TABLE _pairs (a integer, b integer, PRIMARY KEY (a, b))');
    DB::statement('CREATE TABLE _nokey (a integer)');

    $schema = $this->getJson('/api/schema')->assertOk()->json('data');

    $tables = collect($schema['tables'])->keyBy('table');
    expect($tables->keys()->sort()->values()->all())->toBe(['places', 'users', 'visits'])
        ->and($tables['places']['meta'])->toBeNull();
    $fields = collect($tables['places']['fields'])->keyBy('field');
    expect($fields['name'])->toMatchArray(['type' => 'text', 'meta' => null])
        ->and($fields['name']['schema']['is_nullable'])->toBeFalse()
        ->and($fields['spot']['type'])->toBe('unknown')
        ->and($fields['span']['type'])->toBe('unknown')
        ->and($fields['code']['schema'])->toMatchArray(['max_length' => 8, 'is_unique' => true])
        ->and($fields['id']['schema'])->toMatchArray(['is_primary_key' => true, 'has_auto_increment' => true, 'default_value' => null]);
    $place = collect($tables['visits']['fields'])->firstWhere('field', 'place');
    expect($place['schema'])->toMatchArray(['foreign_key_table' => 'places', 'foreign_key_column' => 'id'])
        ->and($schema['relations'])->toBe([['table' => 'visits', 'field' => 'place', 'related_table' => 'places',
            'schema' => ['table' => 'visits', 'column' => 'place', 'foreign_key_table' => 'places', 'foreign_key_column' => 'id', 'on_update' => 'NO ACTION', 'on_delete' => 'CASCADE'],
            'meta' => null]]);

    // A column of a type the API does not make is read, and its metadata may be set, but its column is not restated.
    $this->patchJson('/api/fields/places/spot', ['meta' => ['note' => 'Where it is']])->assertOk()->assertJsonPath('data.type', 'unknown');
    $this->patchJson('/api/fields/places/spot', ['schema' => ['is_nullable' => false]])->assertUnprocessable()->assertJsonValidationErrors(['schema']);
});

it('lists users with only their id and name, and refuses every change to its structure', function () {
    $users = collect($this->getJson('/api/schema')->assertOk()->json('data.tables'))->firstWhere('table', 'users');

    expect(array_column($users['fields'], 'field'))->toBe(['id', 'name'])
        ->and($users['fields'][0]['schema']['is_primary_key'])->toBeTrue();
    $this->postJson('/api/fields/users', ['field' => 'nickname', 'type' => 'string'])->assertForbidden();
    $this->patchJson('/api/fields/users/name', ['schema' => ['is_nullable' => true]])->assertForbidden();
    $this->deleteJson('/api/fields/users/name')->assertForbidden();
    $this->deleteJson('/api/tables/users')->assertForbidden();
    $this->getJson('/api/tables/users')->assertOk()->assertJsonCount(2, 'data.fields');
    expect(column('users', 'nickname'))->toBeNull()->and(column('users', 'name'))->not->toBeNull()->and(Schema::hasTable('users'))->toBeTrue();

    // Its metadata is presentation, not structure.
    $this->patchJson('/api/tables/users', ['meta' => ['icon' => 'person']])->assertOk()->assertJsonPath('data.meta.icon', 'person');
});

it('changes a table\'s metadata and orders tables and fields', function () {
    makeTable('articles', ['fields' => [['field' => 'title', 'type' => 'string'], ['field' => 'body', 'type' => 'text']]]);
    makeTable('authors');

    $this->patchJson('/api/tables/articles', ['meta' => ['icon' => 'article', 'translations' => [['language' => 'en', 'singular' => 'Article', 'plural' => 'Articles']],
        'display_template' => '{{title}}', 'sort_field' => 'title']])->assertOk()
        ->assertJsonPath('data.meta.icon', 'article')->assertJsonPath('data.meta.translations.0.plural', 'Articles')->assertJsonPath('data.meta.sort_field', 'title');

    $order = $this->patchJson('/api/tables', [['table' => 'authors', 'meta' => ['sort' => 1]], ['table' => 'articles', 'meta' => ['sort' => 2]]])->assertOk()->json('data');
    expect(array_column($order, 'table'))->toBe(['authors', 'articles', 'users']);
    $this->patchJson('/api/tables', [['table' => 'nothing', 'meta' => ['sort' => 1]]])->assertUnprocessable()->assertJsonValidationErrors(['0.table']);

    $fields = $this->patchJson('/api/fields/articles', [['field' => 'body', 'meta' => ['sort' => 1]], ['field' => 'title', 'meta' => ['sort' => 2]], ['field' => 'id', 'meta' => ['sort' => 3]]])
        ->assertOk()->json('data');
    expect(array_column($fields, 'field'))->toBe(['body', 'title', 'id'])
        ->and(fieldRow('articles', 'body')->sort)->toBe(1);
});

it('keeps constraint names within PostgreSQL\'s 63 bytes for the longest keys', function () {
    $table = str_repeat('t', 62);
    $field = str_repeat('f', 63);
    makeTable($table, ['fields' => [['field' => $field, 'type' => 'string', 'schema' => ['is_unique' => true, 'is_indexed' => true]]]]);

    $names = collect(Schema::getIndexes('_'.$table))->pluck('name');
    expect($names)->toHaveCount(3)->and($names->every(fn (string $name) => strlen($name) <= 63))->toBeTrue()
        ->and(indexesOn('_'.$table, $field))->toBe(['index', 'unique']);
    $this->patchJson("/api/fields/$table/$field", ['schema' => ['is_unique' => false, 'is_indexed' => false]])->assertOk();
    expect(indexesOn('_'.$table, $field))->toBe([]);
});
