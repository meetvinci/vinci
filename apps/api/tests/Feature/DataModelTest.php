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

function foreignKeyOn(string $table, string $column): ?array
{
    return collect(Schema::getForeignKeys($table))->first(fn (array $key) => $key['columns'] === [$column]);
}

function relationRow(string $table, string $field): ?object
{
    return DB::table('data_relations')->where('many_table', $table)->where('many_field', $field)->first();
}

// Metadata rows with nothing under them: a table row with no table, a field row with no column that no relation row
// names as its list, a relation row whose column or related table is gone.
function orphans(): array
{
    $physical = "CASE WHEN %s = 'users' THEN 'users' ELSE '_' || %s END";
    $hasTable = fn (string $key) => 'EXISTS (SELECT 1 FROM pg_tables t WHERE t.schemaname = \'public\' AND t.tablename = '.sprintf($physical, $key, $key).')';
    $hasColumn = fn (string $key, string $column) => 'EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema = \'public\' AND c.table_name = '
        .sprintf($physical, $key, $key)." AND c.column_name = $column)";

    return array_map(fn (object $row) => $row->orphan, DB::select('SELECT \'table \' || table_key AS orphan FROM data_tables WHERE NOT '.$hasTable('table_key')
        .' UNION ALL SELECT \'field \' || f.table_key || \'.\' || f.field_key FROM data_fields f WHERE NOT '.$hasColumn('f.table_key', 'f.field_key')
        .' AND NOT EXISTS (SELECT 1 FROM data_relations r WHERE r.one_table = f.table_key AND r.one_field = f.field_key)'
        .' UNION ALL SELECT \'relation \' || many_table || \'.\' || many_field FROM data_relations WHERE NOT '.$hasColumn('many_table', 'many_field')
        .' OR NOT '.$hasTable('one_table')));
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

it('creates the created-by and updated-by fields as links to users', function () {
    $table = makeTable('tasks', ['optional_fields' => ['user_created' => 'user_created', 'user_updated' => 'changed_by']]);

    expect(array_column($table['fields'], 'field'))->toBe(['id', 'user_created', 'changed_by']);
    foreach (['user_created' => 'user-created', 'changed_by' => 'user-updated'] as $field => $special) {
        $row = fieldRow('tasks', $field);
        expect(column('_tasks', $field))->toMatchArray(['type' => 'bigint', 'nullable' => true])
            ->and(foreignKeyOn('_tasks', $field))->toMatchArray(['foreign_table' => 'users', 'foreign_columns' => ['id'], 'on_delete' => 'set null'])
            ->and(json_decode($row->special))->toBe([$special])
            ->and($row)->toMatchObject(['interface' => 'select-dropdown-m2o', 'readonly' => true, 'hidden' => true])
            ->and(relationRow('tasks', $field))->toMatchObject(['one_table' => 'users', 'one_field' => null, 'junction_field' => null]);
    }
    expect(collect($table['fields'])->firstWhere('field', 'changed_by')['relation'])->toBe(['type' => 'm2o', 'table' => 'users']);

    // Their kind stays settable on a link to users, and only there.
    $this->patchJson('/api/fields/tasks/changed_by', ['meta' => ['special' => ['user-updated']]])->assertOk();
    $this->postJson('/api/fields/tasks', ['field' => 'owner', 'type' => 'integer', 'meta' => ['special' => ['user-created']]])
        ->assertUnprocessable()->assertJsonValidationErrors(['meta.special.0']);
    expect(orphans())->toBe([]);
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

    $this->patchJson('/api/fields/articles/title', ['schema' => ['is_unique' => 1, 'is_indexed' => '1']])->assertOk()
        ->assertJsonPath('data.schema.is_unique', true)->assertJsonPath('data.schema.is_indexed', true);
    expect(indexesOn('_articles', 'title'))->toBe(['index', 'unique']);

    $this->patchJson('/api/fields/articles/title', ['schema' => ['is_unique' => 0, 'is_indexed' => false]])->assertOk();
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

it('says the key rule when it refuses a table or field key for its format', function () {
    makeTable();

    $this->postJson('/api/tables', ['table' => 'Bad Name'])->assertUnprocessable()->assertJsonValidationErrors(['table' => [
        'A table key starts with a lowercase letter, then only lowercase letters, digits and underscores, 62 characters at most.',
    ]]);
    $this->postJson('/api/fields/articles', ['field' => 'first-name', 'type' => 'string'])->assertUnprocessable()->assertJsonValidationErrors(['field' => [
        'A field key starts with a lowercase letter, then only lowercase letters, digits and underscores, 63 characters at most.',
    ]]);
});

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

function relate(array $body): array
{
    return test()->postJson('/api/relations', $body)->assertCreated()->json('data');
}

function fieldOf(string $table, string $field): ?array
{
    return collect(test()->getJson("/api/tables/$table")->assertOk()->json('data.fields'))->firstWhere('field', $field);
}

// The articles, authors and tags of the Directus notes.
function blog(): void
{
    makeTable('authors', ['fields' => [['field' => 'name', 'type' => 'string']]]);
    makeTable('articles', ['fields' => [['field' => 'title', 'type' => 'string']]]);
    makeTable('tags', ['fields' => [['field' => 'name', 'type' => 'string']]]);
}

it('links to one entry, with its column, foreign key, field rows and relation row', function () {
    blog();

    $made = relate(['kind' => 'm2o', 'table' => 'articles', 'field' => 'author', 'related_table' => 'authors', 'reverse_field' => 'articles',
        'meta' => ['note' => 'Who wrote it']]);

    expect($made)->toBe([['table' => 'articles', 'field' => 'author', 'related_table' => 'authors',
        'schema' => ['table' => 'articles', 'column' => 'author', 'foreign_key_table' => 'authors', 'foreign_key_column' => 'id', 'on_update' => 'NO ACTION', 'on_delete' => 'SET NULL'],
        'meta' => ['id' => relationRow('articles', 'author')->id, 'many_table' => 'articles', 'many_field' => 'author', 'one_table' => 'authors', 'one_field' => 'articles',
            'junction_field' => null, 'sort_field' => null, 'one_deselect_action' => 'nullify']]])
        ->and(column('_articles', 'author'))->toMatchArray(['type' => 'integer', 'nullable' => true])
        ->and(foreignKeyOn('_articles', 'author'))->toMatchArray(['name' => '_articles_author_foreign', 'foreign_table' => '_authors', 'foreign_columns' => ['id'], 'on_delete' => 'set null'])
        ->and(fieldRow('articles', 'author'))->toMatchObject(['special' => '["m2o"]', 'interface' => 'select-dropdown-m2o', 'note' => 'Who wrote it', 'sort' => 3])
        ->and(fieldRow('authors', 'articles'))->toMatchObject(['special' => '["o2m"]', 'interface' => 'list-o2m', 'sort' => 3])
        ->and(column('_authors', 'articles'))->toBeNull()
        ->and(DB::table('data_relations')->count())->toBe(1);

    expect(fieldOf('articles', 'author'))->toMatchArray(['type' => 'integer', 'relation' => ['type' => 'm2o', 'table' => 'authors']])
        ->and(fieldOf('authors', 'articles'))->toMatchArray(['type' => 'alias',
            'relation' => ['type' => 'o2m', 'table' => 'articles', 'many_field' => 'author', 'sort_field' => null, 'one_deselect_action' => 'nullify']])
        ->and(fieldOf('articles', 'title')['relation'])->toBeNull()
        ->and(orphans())->toBe([]);
});

it('makes a linked list from the one side, with the same rows as a link to one', function () {
    blog();

    $made = relate(['kind' => 'o2m', 'table' => 'authors', 'field' => 'articles', 'related_table' => 'articles', 'related_field' => 'author',
        'sort_field' => 'position', 'one_deselect_action' => 'delete', 'meta' => ['note' => 'Their writing']]);

    expect($made[0])->toMatchArray(['table' => 'articles', 'field' => 'author', 'related_table' => 'authors'])
        ->and($made[0]['meta'])->toMatchArray(['one_table' => 'authors', 'one_field' => 'articles', 'sort_field' => 'position', 'one_deselect_action' => 'delete'])
        ->and(column('_articles', 'author'))->toMatchArray(['type' => 'integer', 'nullable' => true])
        ->and(column('_articles', 'position'))->toMatchArray(['type' => 'integer', 'nullable' => true])
        ->and(foreignKeyOn('_articles', 'author'))->toMatchArray(['name' => '_articles_author_foreign', 'foreign_table' => '_authors', 'on_delete' => 'set null'])
        ->and(fieldRow('articles', 'author'))->toMatchObject(['special' => '["m2o"]', 'interface' => 'select-dropdown-m2o', 'hidden' => true])
        ->and(fieldRow('articles', 'position'))->toMatchObject(['special' => null, 'hidden' => true])
        ->and(fieldRow('authors', 'articles'))->toMatchObject(['special' => '["o2m"]', 'interface' => 'list-o2m', 'note' => 'Their writing'])
        ->and(fieldOf('authors', 'articles')['relation'])->toBe(['type' => 'o2m', 'table' => 'articles', 'many_field' => 'author', 'sort_field' => 'position', 'one_deselect_action' => 'delete']);

    // An existing sort column is used as it is; one that is not a whole number is refused.
    relate(['kind' => 'o2m', 'table' => 'tags', 'field' => 'articles', 'related_table' => 'articles', 'related_field' => 'tag', 'sort_field' => 'position']);
    $this->postJson('/api/relations', ['kind' => 'o2m', 'table' => 'tags', 'field' => 'more', 'related_table' => 'articles', 'related_field' => 'tag2', 'sort_field' => 'title'])
        ->assertUnprocessable()->assertJsonValidationErrors(['sort_field']);
    expect(orphans())->toBe([]);
});

it('makes a many to many through a hidden junction table', function () {
    blog();

    $made = relate(['kind' => 'm2m', 'table' => 'articles', 'field' => 'tags', 'related_table' => 'tags', 'reverse_field' => 'articles']);

    expect(array_map(fn (array $relation) => [$relation['table'], $relation['field'], $relation['related_table'], $relation['schema']['on_delete']], $made))
        ->toBe([['articles_tags', 'articles_id', 'articles', 'CASCADE'], ['articles_tags', 'tags_id', 'tags', 'CASCADE']])
        ->and(collect(Schema::getColumns('_articles_tags'))->pluck('type', 'name')->all())->toBe(['id' => 'integer', 'articles_id' => 'integer', 'tags_id' => 'integer'])
        ->and(indexesOn('_articles_tags', 'id'))->toBe(['primary'])
        ->and(foreignKeyOn('_articles_tags', 'articles_id'))->toMatchArray(['name' => '_articles_tags_articles_id_foreign', 'foreign_table' => '_articles', 'on_delete' => 'cascade'])
        ->and(foreignKeyOn('_articles_tags', 'tags_id'))->toMatchArray(['name' => '_articles_tags_tags_id_foreign', 'foreign_table' => '_tags', 'on_delete' => 'cascade'])
        ->and(DB::table('data_tables')->where('table_key', 'articles_tags')->value('hidden'))->toBeTrue()
        ->and(DB::table('data_fields')->where('table_key', 'articles_tags')->orderBy('sort')->get(['field_key', 'hidden', 'special'])->map(fn ($row) => (array) $row)->all())
        ->toBe([['field_key' => 'id', 'hidden' => true, 'special' => null], ['field_key' => 'articles_id', 'hidden' => true, 'special' => null], ['field_key' => 'tags_id', 'hidden' => true, 'special' => null]])
        ->and(fieldRow('articles', 'tags'))->toMatchObject(['special' => '["m2m"]', 'interface' => 'list-m2m'])
        ->and(fieldRow('tags', 'articles'))->toMatchObject(['special' => '["m2m"]', 'interface' => 'list-m2m'])
        ->and(relationRow('articles_tags', 'articles_id'))->toMatchObject(['one_table' => 'articles', 'one_field' => 'tags', 'junction_field' => 'tags_id', 'sort_field' => null, 'one_deselect_action' => 'delete'])
        ->and(relationRow('articles_tags', 'tags_id'))->toMatchObject(['one_table' => 'tags', 'one_field' => 'articles', 'junction_field' => 'articles_id', 'sort_field' => null, 'one_deselect_action' => 'delete']);

    $schema = collect($this->getJson('/api/schema')->assertOk()->json('data.tables'))->keyBy('table');
    $fields = fn (string $table) => collect($schema[$table]['fields'])->keyBy('field');
    expect($fields('articles')['tags']['relation'])->toBe(['type' => 'm2m', 'table' => 'tags',
        'junction' => ['table' => 'articles_tags', 'many_field' => 'articles_id', 'junction_field' => 'tags_id'], 'sort_field' => null, 'one_deselect_action' => 'delete'])
        ->and($fields('tags')['articles']['relation'])->toBe(['type' => 'm2m', 'table' => 'articles',
            'junction' => ['table' => 'articles_tags', 'many_field' => 'tags_id', 'junction_field' => 'articles_id'], 'sort_field' => null, 'one_deselect_action' => 'delete'])
        ->and($fields('articles_tags')['tags_id']['relation'])->toBe(['type' => 'm2o', 'table' => 'tags']);

    // A second junction between the same tables takes the next name; a sort column is made in it; a junction may be named.
    relate(['kind' => 'm2m', 'table' => 'articles', 'field' => 'topics', 'related_table' => 'tags', 'sort_field' => 'position']);
    expect(column('_articles_tags_1', 'position')['type'])->toBe('integer')
        ->and(relationRow('articles_tags_1', 'articles_id')->sort_field)->toBe('position')
        ->and(fieldOf('articles', 'topics')['relation']['sort_field'])->toBe('position');
    relate(['kind' => 'm2m', 'table' => 'articles', 'field' => 'labels', 'related_table' => 'tags', 'junction_table' => 'labelling']);
    expect(Schema::hasTable('_labelling'))->toBeTrue()->and(orphans())->toBe([]);
    $this->postJson('/api/relations', ['kind' => 'm2m', 'table' => 'articles', 'field' => 'other', 'related_table' => 'tags', 'junction_table' => 'authors'])->assertConflict();
});

it('links a table to itself, by default with NO ACTION on delete', function () {
    makeTable('people');

    relate(['kind' => 'm2o', 'table' => 'people', 'field' => 'manager', 'related_table' => 'people', 'reverse_field' => 'reports']);
    relate(['kind' => 'm2m', 'table' => 'people', 'field' => 'friends', 'related_table' => 'people', 'reverse_field' => 'friend_of']);

    expect(foreignKeyOn('_people', 'manager'))->toMatchArray(['foreign_table' => '_people', 'on_delete' => 'no action'])
        ->and(fieldOf('people', 'reports')['relation'])->toMatchArray(['type' => 'o2m', 'table' => 'people', 'many_field' => 'manager'])
        ->and(collect(Schema::getColumns('_people_people'))->pluck('name')->all())->toBe(['id', 'people_id', 'related_people_id'])
        ->and(foreignKeyOn('_people_people', 'related_people_id'))->toMatchArray(['foreign_table' => '_people', 'on_delete' => 'cascade'])
        ->and(fieldOf('people', 'friends')['relation']['junction'])->toBe(['table' => 'people_people', 'many_field' => 'people_id', 'junction_field' => 'related_people_id'])
        ->and(fieldOf('people', 'friend_of')['relation']['junction'])->toBe(['table' => 'people_people', 'many_field' => 'related_people_id', 'junction_field' => 'people_id']);

    // Deleting the table takes its own junction with it.
    $this->deleteJson('/api/tables/people')->assertNoContent();
    expect(Schema::hasTable('_people_people'))->toBeFalse()->and(DB::table('data_relations')->count())->toBe(0)->and(orphans())->toBe([]);
});

it('types the foreign key column as the related primary key', function (array $primaryKey, string $columnType) {
    makeTable('things', ['primary_key' => $primaryKey]);
    makeTable('notes');

    relate(['kind' => 'm2o', 'table' => 'notes', 'field' => 'thing', 'related_table' => 'things']);
    relate(['kind' => 'm2m', 'table' => 'notes', 'field' => 'things', 'related_table' => 'things']);

    $key = $primaryKey['field'] ?? 'id';
    expect(column('_notes', 'thing')['type'])->toBe($columnType)
        ->and(column('_notes_things', "things_$key")['type'])->toBe($columnType)
        ->and(foreignKeyOn('_notes', 'thing'))->toMatchArray(['foreign_table' => '_things', 'foreign_columns' => [$key]]);
})->with([
    'integer' => [[], 'integer'],
    'big integer' => [['type' => 'bigInteger'], 'bigint'],
    'uuid' => [['field' => 'uid', 'type' => 'uuid'], 'uuid'],
    'text' => [['field' => 'code', 'type' => 'string'], 'character varying(255)'],
]);

it('chooses on delete by the column, and refuses to empty a required one', function () {
    blog();

    relate(['kind' => 'm2o', 'table' => 'articles', 'field' => 'editor', 'related_table' => 'authors', 'schema' => ['is_nullable' => false]]);
    relate(['kind' => 'm2o', 'table' => 'articles', 'field' => 'reviewer', 'related_table' => 'authors', 'on_delete' => 'CASCADE']);
    expect(column('_articles', 'editor')['nullable'])->toBeFalse()
        ->and(foreignKeyOn('_articles', 'editor')['on_delete'])->toBe('no action')
        ->and(foreignKeyOn('_articles', 'reviewer')['on_delete'])->toBe('cascade');

    $this->postJson('/api/relations', ['kind' => 'm2o', 'table' => 'articles', 'field' => 'owner', 'related_table' => 'authors', 'schema' => ['is_nullable' => false], 'on_delete' => 'SET NULL'])
        ->assertUnprocessable()->assertJsonValidationErrors(['on_delete']);
    $this->postJson('/api/relations', ['kind' => 'm2o', 'table' => 'articles', 'field' => 'owner', 'related_table' => 'authors', 'on_delete' => 'DROP TABLE'])
        ->assertUnprocessable()->assertJsonValidationErrors(['on_delete']);
    $this->patchJson('/api/relations/articles/editor', ['schema' => ['on_delete' => 'SET NULL']])->assertUnprocessable()->assertJsonValidationErrors(['on_delete']);
    expect(column('_articles', 'owner'))->toBeNull();
});

it('refuses relation requests that are wrong in shape, names or kind', function (array $body, int $status, ?string $error) {
    blog();
    relate(['kind' => 'm2o', 'table' => 'articles', 'field' => 'author', 'related_table' => 'authors']);

    $response = $this->postJson('/api/relations', $body)->assertStatus($status);
    if ($error !== null) {
        $response->assertJsonValidationErrors([$error]);
    }
    expect(DB::table('data_relations')->count())->toBe(1);
})->with([
    'no kind' => [['table' => 'articles', 'field' => 'x', 'related_table' => 'authors'], 422, 'kind'],
    'an unknown kind' => [['kind' => 'm2a', 'table' => 'articles', 'field' => 'x', 'related_table' => 'authors'], 422, 'kind'],
    'an unknown table' => [['kind' => 'm2o', 'table' => 'nothing', 'field' => 'x', 'related_table' => 'authors'], 422, 'table'],
    'a bad field key' => [['kind' => 'm2o', 'table' => 'articles', 'field' => 'Author2', 'related_table' => 'authors'], 422, 'field'],
    'a setting of another kind' => [['kind' => 'm2m', 'table' => 'articles', 'field' => 'x', 'related_table' => 'tags', 'on_delete' => 'SET NULL'], 422, 'on_delete'],
    'a special in meta' => [['kind' => 'm2o', 'table' => 'articles', 'field' => 'x', 'related_table' => 'authors', 'meta' => ['special' => ['m2o']]], 422, 'meta.special'],
    'a field that exists' => [['kind' => 'm2o', 'table' => 'articles', 'field' => 'author', 'related_table' => 'authors'], 409, null],
    'a reverse field that exists' => [['kind' => 'm2o', 'table' => 'articles', 'field' => 'x', 'related_table' => 'authors', 'reverse_field' => 'name'], 409, null],
    'a self link whose reverse is itself' => [['kind' => 'm2o', 'table' => 'articles', 'field' => 'x', 'related_table' => 'articles', 'reverse_field' => 'x'], 422, 'field'],
]);

it('links to users from the many side only', function () {
    blog();

    relate(['kind' => 'm2o', 'table' => 'articles', 'field' => 'owner', 'related_table' => 'users']);
    relate(['kind' => 'm2m', 'table' => 'articles', 'field' => 'readers', 'related_table' => 'users']);
    expect(column('_articles', 'owner')['type'])->toBe('bigint')
        ->and(foreignKeyOn('_articles', 'owner'))->toMatchArray(['foreign_table' => 'users', 'on_delete' => 'set null'])
        ->and(foreignKeyOn('_articles_users', 'users_id'))->toMatchArray(['foreign_table' => 'users', 'on_delete' => 'cascade'])
        ->and(fieldOf('articles', 'readers')['relation']['table'])->toBe('users');

    $this->postJson('/api/relations', ['kind' => 'm2o', 'table' => 'articles', 'field' => 'editor', 'related_table' => 'users', 'reverse_field' => 'edits'])->assertForbidden();
    $this->postJson('/api/relations', ['kind' => 'm2m', 'table' => 'articles', 'field' => 'fans', 'related_table' => 'users', 'reverse_field' => 'liked'])->assertForbidden();
    $this->postJson('/api/relations', ['kind' => 'o2m', 'table' => 'articles', 'field' => 'helpers', 'related_table' => 'users', 'related_field' => 'article'])->assertForbidden();
    $this->postJson('/api/relations', ['kind' => 'm2o', 'table' => 'users', 'field' => 'article', 'related_table' => 'articles'])->assertForbidden();
    $this->patchJson('/api/relations/articles/owner', ['meta' => ['one_field' => 'articles']])->assertForbidden();
    expect(column('users', 'article'))->toBeNull()->and(column('_articles', 'editor'))->toBeNull()
        ->and(DB::table('data_fields')->where('table_key', 'users')->exists())->toBeFalse()
        ->and(collect($this->getJson('/api/tables/users')->json('data.fields'))->pluck('field')->all())->toBe(['id', 'name']);

    $this->deleteJson('/api/fields/articles/readers')->assertNoContent();
    expect(Schema::hasTable('_articles_users'))->toBeFalse()->and(orphans())->toBe([]);
});

it('lists relations, a foreign key made by hand with no row among them, and reads one', function () {
    blog();
    relate(['kind' => 'm2o', 'table' => 'articles', 'field' => 'author', 'related_table' => 'authors']);
    DB::statement('ALTER TABLE _articles ADD COLUMN tag integer REFERENCES _tags (id)');
    // A request reads the schema afresh; within a test the reader of the request before is kept.
    app()->forgetScopedInstances();

    $all = $this->getJson('/api/relations')->assertOk()->json('data');
    expect(array_map(fn (array $relation) => [$relation['table'], $relation['field'], $relation['related_table'], $relation['meta'] === null], $all))
        ->toBe([['articles', 'author', 'authors', false], ['articles', 'tag', 'tags', true]])
        ->and($this->getJson('/api/relations/articles')->assertOk()->json('data'))->toBe($all)
        ->and($this->getJson('/api/relations/authors')->assertOk()->json('data'))->toBe([])
        ->and($this->getJson('/api/relations/articles/tag')->assertOk()->json('data'))->toBe($all[1])
        ->and(fieldOf('articles', 'tag')['relation'])->toBe(['type' => 'm2o', 'table' => 'tags']);
    $this->getJson('/api/relations/articles/title')->assertNotFound();
    $this->getJson('/api/relations/nothing')->assertNotFound();

    // It works as a link to one: its action changes, and a reverse field gives it a row.
    $this->patchJson('/api/relations/articles/tag', ['schema' => ['on_delete' => 'CASCADE'], 'meta' => ['one_field' => 'articles']])->assertOk()
        ->assertJsonPath('data.schema.on_delete', 'CASCADE')->assertJsonPath('data.meta.one_field', 'articles');
    expect(fieldOf('tags', 'articles')['relation'])->toMatchArray(['type' => 'o2m', 'table' => 'articles', 'many_field' => 'tag'])->and(orphans())->toBe([]);
});

it('changes a relation\'s action, order and reverse field', function () {
    blog();
    relate(['kind' => 'm2o', 'table' => 'articles', 'field' => 'author', 'related_table' => 'authors']);
    $this->postJson('/api/fields/articles', ['field' => 'position', 'type' => 'integer'])->assertCreated();

    $this->patchJson('/api/relations/articles/author', ['schema' => ['on_delete' => 'RESTRICT']])->assertOk()->assertJsonPath('data.schema.on_delete', 'RESTRICT');
    expect(foreignKeyOn('_articles', 'author'))->toMatchArray(['name' => '_articles_author_foreign', 'on_delete' => 'restrict'])
        ->and(collect(Schema::getForeignKeys('_articles'))->count())->toBe(1);

    $this->patchJson('/api/relations/articles/author', ['meta' => ['one_field' => 'articles', 'sort_field' => 'position', 'one_deselect_action' => 'delete']])->assertOk()
        ->assertJsonPath('data.meta.one_field', 'articles')->assertJsonPath('data.meta.sort_field', 'position');
    expect(fieldOf('authors', 'articles'))->toMatchArray(['type' => 'alias',
        'relation' => ['type' => 'o2m', 'table' => 'articles', 'many_field' => 'author', 'sort_field' => 'position', 'one_deselect_action' => 'delete']]);
    $this->patchJson('/api/relations/articles/author', ['meta' => ['sort_field' => 'title']])->assertUnprocessable()->assertJsonValidationErrors(['meta.sort_field']);
    $this->patchJson('/api/relations/articles/author', ['on_delete' => 'CASCADE'])->assertUnprocessable()->assertJsonValidationErrors(['on_delete']);

    $this->patchJson('/api/relations/articles/author', ['meta' => ['one_field' => null]])->assertOk()->assertJsonPath('data.meta.one_field', null);
    expect(fieldRow('authors', 'articles'))->toBeNull()->and(orphans())->toBe([]);

    // A many to many's far side gains and loses its alias; its last alias goes only with the field.
    relate(['kind' => 'm2m', 'table' => 'articles', 'field' => 'tags', 'related_table' => 'tags']);
    $this->patchJson('/api/relations/articles_tags/tags_id', ['meta' => ['one_field' => 'articles']])->assertOk();
    expect(fieldOf('tags', 'articles')['relation'])->toMatchArray(['type' => 'm2m', 'table' => 'articles'])
        ->and(fieldRow('tags', 'articles'))->toMatchObject(['special' => '["m2m"]', 'interface' => 'list-m2m']);
    $this->patchJson('/api/relations/articles_tags/articles_id', ['meta' => ['one_field' => null]])->assertOk();
    expect(fieldRow('articles', 'tags'))->toBeNull();
    $this->patchJson('/api/relations/articles_tags/tags_id', ['meta' => ['one_field' => null]])->assertConflict();
    expect(fieldRow('tags', 'articles'))->not->toBeNull()->and(orphans())->toBe([]);
});

it('deletes a link to one with its foreign key, relation row and reverse field', function () {
    blog();
    relate(['kind' => 'm2o', 'table' => 'articles', 'field' => 'author', 'related_table' => 'authors', 'reverse_field' => 'articles']);

    $this->deleteJson('/api/fields/articles/author')->assertNoContent();

    expect(column('_articles', 'author'))->toBeNull()->and(Schema::getForeignKeys('_articles'))->toBe([])
        ->and(fieldRow('articles', 'author'))->toBeNull()->and(fieldRow('authors', 'articles'))->toBeNull()
        ->and(DB::table('data_relations')->count())->toBe(0)->and(orphans())->toBe([]);
});

it('deletes a linked list\'s alias and keeps the column on the other table', function () {
    blog();
    relate(['kind' => 'o2m', 'table' => 'authors', 'field' => 'articles', 'related_table' => 'articles', 'related_field' => 'author']);

    $this->deleteJson('/api/fields/authors/articles')->assertNoContent();

    expect(fieldRow('authors', 'articles'))->toBeNull()
        ->and(column('_articles', 'author'))->not->toBeNull()->and(foreignKeyOn('_articles', 'author'))->not->toBeNull()
        ->and(relationRow('articles', 'author'))->toMatchObject(['one_table' => 'authors', 'one_field' => null])
        ->and(fieldOf('articles', 'author')['relation'])->toBe(['type' => 'm2o', 'table' => 'authors'])
        ->and(orphans())->toBe([]);
});

it('deletes a many to many field with its junction table and the alias on the other side', function () {
    blog();
    relate(['kind' => 'm2m', 'table' => 'articles', 'field' => 'tags', 'related_table' => 'tags', 'reverse_field' => 'articles', 'sort_field' => 'position']);

    $this->deleteJson('/api/fields/articles_tags/tags_id')->assertConflict();
    $this->deleteJson('/api/fields/tags/articles')->assertNoContent();

    expect(Schema::hasTable('_articles_tags'))->toBeFalse()
        ->and(fieldRow('articles', 'tags'))->toBeNull()->and(fieldRow('tags', 'articles'))->toBeNull()
        ->and(DB::table('data_tables')->where('table_key', 'articles_tags')->exists())->toBeFalse()
        ->and(DB::table('data_fields')->where('table_key', 'articles_tags')->exists())->toBeFalse()
        ->and(DB::table('data_relations')->count())->toBe(0)
        ->and(Schema::hasTable('_articles'))->toBeTrue()->and(Schema::hasTable('_tags'))->toBeTrue()
        ->and(orphans())->toBe([]);
});

it('deletes a table with its junctions and the aliases other tables hold for it', function () {
    blog();
    relate(['kind' => 'm2o', 'table' => 'articles', 'field' => 'author', 'related_table' => 'authors', 'reverse_field' => 'articles']);
    relate(['kind' => 'm2m', 'table' => 'articles', 'field' => 'tags', 'related_table' => 'tags', 'reverse_field' => 'articles']);
    relate(['kind' => 'm2m', 'table' => 'authors', 'field' => 'tags', 'related_table' => 'tags']);

    $this->deleteJson('/api/tables/articles')->assertNoContent();

    expect(Schema::hasTable('_articles'))->toBeFalse()->and(Schema::hasTable('_articles_tags'))->toBeFalse()
        ->and(fieldRow('authors', 'articles'))->toBeNull()->and(fieldRow('tags', 'articles'))->toBeNull()
        ->and(Schema::hasTable('_authors_tags'))->toBeTrue()->and(fieldOf('authors', 'tags')['relation']['type'])->toBe('m2m')
        ->and(DB::table('data_relations')->pluck('many_table')->unique()->values()->all())->toBe(['authors_tags'])
        ->and(orphans())->toBe([]);
});

it('deletes a junction table with the aliases that go through it', function () {
    blog();
    relate(['kind' => 'm2m', 'table' => 'articles', 'field' => 'tags', 'related_table' => 'tags', 'reverse_field' => 'articles']);

    $this->deleteJson('/api/tables/articles_tags')->assertNoContent();

    expect(Schema::hasTable('_articles_tags'))->toBeFalse()
        ->and(fieldRow('articles', 'tags'))->toBeNull()->and(fieldRow('tags', 'articles'))->toBeNull()
        ->and(DB::table('data_relations')->count())->toBe(0)->and(orphans())->toBe([]);
});

it('refuses to delete a table linked from another, naming the field to delete', function () {
    blog();
    relate(['kind' => 'm2o', 'table' => 'articles', 'field' => 'author', 'related_table' => 'authors', 'reverse_field' => 'articles']);

    $this->deleteJson('/api/tables/authors')->assertConflict()->assertJsonPath('fields', [['table' => 'articles', 'field' => 'author']]);
    expect(Schema::hasTable('_authors'))->toBeTrue()->and(fieldRow('authors', 'articles'))->not->toBeNull();
});

it('deletes a table a many to many links to, with the junction and the fields on both sides', function (?string $reverse) {
    blog();
    relate(['kind' => 'm2m', 'table' => 'articles', 'field' => 'tags', 'related_table' => 'tags', 'reverse_field' => $reverse]);

    $this->deleteJson('/api/tables/tags')->assertNoContent();

    expect(Schema::hasTable('_tags'))->toBeFalse()->and(Schema::hasTable('_articles_tags'))->toBeFalse()
        ->and(fieldRow('articles', 'tags'))->toBeNull()->and(fieldRow('tags', 'articles'))->toBeNull()
        ->and(DB::table('data_relations')->count())->toBe(0)->and(orphans())->toBe([]);
})->with(['without a reverse field' => [null], 'with a reverse field' => ['articles']]);

it('indexes every foreign key column it makes, and the index goes with the column', function () {
    blog();
    makeTable('tasks', ['optional_fields' => ['user_created' => 'user_created', 'user_updated' => 'user_updated']]);
    relate(['kind' => 'm2o', 'table' => 'articles', 'field' => 'author', 'related_table' => 'authors']);
    relate(['kind' => 'o2m', 'table' => 'authors', 'field' => 'notes', 'related_table' => 'tags', 'related_field' => 'author']);
    relate(['kind' => 'm2m', 'table' => 'articles', 'field' => 'tags', 'related_table' => 'tags']);

    foreach ([['_articles', 'author'], ['_tags', 'author'], ['_articles_tags', 'articles_id'], ['_articles_tags', 'tags_id'], ['_tasks', 'user_created'], ['_tasks', 'user_updated']] as [$table, $field]) {
        expect(indexesOn($table, $field))->toBe(['index'])
            ->and(collect(Schema::getIndexes($table))->pluck('name')->all())->toContain("{$table}_{$field}_index");
    }
    expect(fieldOf('articles', 'author')['schema']['is_indexed'])->toBeTrue();

    $this->deleteJson('/api/fields/articles/author')->assertNoContent();
    expect(collect(Schema::getIndexes('_articles'))->pluck('name')->all())->not->toContain('_articles_author_index');
});

it('makes a relation in one transaction: a failure leaves nothing behind', function () {
    blog();
    DB::table('_articles')->insert(['title' => 'One']);
    // The last write, the second relation row, fails after the junction table and the field rows are made.
    DB::unprepared("CREATE FUNCTION refuse_tags() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
        IF NEW.many_field = 'tags_id' THEN RAISE EXCEPTION 'refused'; END IF; RETURN NEW; END $$;
        CREATE TRIGGER refuse_tags BEFORE INSERT ON data_relations FOR EACH ROW EXECUTE FUNCTION refuse_tags()");

    $this->postJson('/api/relations', ['kind' => 'm2m', 'table' => 'articles', 'field' => 'tags', 'related_table' => 'tags', 'reverse_field' => 'articles'])->assertServerError();
    // A required link on a table with entries has no value for them.
    $this->postJson('/api/relations', ['kind' => 'm2o', 'table' => 'articles', 'field' => 'author', 'related_table' => 'authors', 'reverse_field' => 'articles',
        'schema' => ['is_nullable' => false]])->assertConflict();

    expect(Schema::hasTable('_articles_tags'))->toBeFalse()->and(column('_articles', 'author'))->toBeNull()
        ->and(fieldRow('articles', 'tags'))->toBeNull()->and(fieldRow('tags', 'articles'))->toBeNull()
        ->and(fieldRow('articles', 'author'))->toBeNull()->and(fieldRow('authors', 'articles'))->toBeNull()
        ->and(DB::table('data_tables')->where('table_key', 'articles_tags')->exists())->toBeFalse()
        ->and(DB::table('data_relations')->count())->toBe(0)->and(orphans())->toBe([]);
});
