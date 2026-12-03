<?php

namespace App\DataModel;

use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\ValidationException;

// The parts every relation is made of, as Directus stores them: a foreign key column of the related primary key's
// type, alias fields for the lists, `data_relations` rows, and junction tables that go away whole.
final class Relations
{
    public const ACTIONS = ['NO ACTION', 'RESTRICT', 'CASCADE', 'SET NULL', 'SET DEFAULT'];

    public const DESELECT = ['nullify', 'delete'];

    // The column type a foreign key to each primary key column type gets.
    private const KEY_TYPES = ['smallint' => 'integer', 'integer' => 'integer', 'bigint' => 'bigInteger', 'uuid' => 'uuid', 'text' => 'text', 'character varying' => 'string'];

    // A column that links to an entry of `$related`, typed as its primary key, with its foreign key and an index, which
    // nested reads and filters through the relation use. Both go with the column.
    public static function addColumn(Blueprint $blueprint, string $physical, string $field, Table $related, bool $nullable, string $onDelete): void
    {
        $key = $related->field($related->primaryKey);
        $type = self::KEY_TYPES[$key->schema['data_type']] ?? throw ValidationException::withMessages(['related_table' => 'The related table\'s primary key is of a type a link cannot have.']);
        $maxLength = $key->schema['max_length'];
        Columns::define($blueprint, $field, $type === 'string' && $maxLength === null ? 'text' : $type, ['is_nullable' => $nullable, 'max_length' => $maxLength]);
        $blueprint->index([$field], Names::constraint($physical, [$field], 'index'));
        self::foreign($blueprint, Names::constraint($physical, [$field], 'foreign'), $field, $related, $onDelete, 'NO ACTION');
    }

    public static function foreign(Blueprint $blueprint, string $name, string $field, Table $related, string $onDelete, string $onUpdate): void
    {
        $blueprint->foreign($field, $name)->references($related->primaryKey)->on($related->physical)->onDelete($onDelete)->onUpdate($onUpdate);
    }

    // `SET NULL` unless the link points at its own table or must have a value, as Directus's app chooses; a required
    // column with no default cannot be emptied by the delete of the entry it links to.
    public static function onDelete(?string $requested, bool $self, bool $nullable, bool $hasDefault = false): string
    {
        if (! $nullable && in_array($requested, ['SET NULL', 'SET DEFAULT'], true) && ($requested === 'SET NULL' || ! $hasDefault)) {
            throw ValidationException::withMessages(['on_delete' => 'A required field cannot be emptied when the entry it links to is deleted.']);
        }

        return $requested ?? ($self || ! $nullable ? 'NO ACTION' : 'SET NULL');
    }

    // A new field's row, at the end of its table.
    public static function saveField(string $table, string $field, array $meta): void
    {
        Metadata::saveField($table, $field, ['sort' => Metadata::nextSort($table), ...$meta]);
    }

    // The alias field that lists the entries a relation links from `$table`.
    public static function saveAlias(string $table, string $field, string $kind, array $meta = []): void
    {
        self::saveField($table, $field, ['special' => [$kind], 'interface' => $kind === 'm2m' ? 'list-m2m' : 'list-o2m', ...$meta]);
    }

    // A relation row, keyed by its foreign key column, with Directus's defaults for what `$row` leaves out; a row a
    // dropped column left behind is replaced.
    public static function save(array $row): void
    {
        $row = ['one_field' => null, 'junction_field' => null, 'sort_field' => null, 'one_deselect_action' => 'nullify', ...$row];
        DB::table('data_relations')->upsert([$row], ['many_table', 'many_field'], array_keys($row));
    }

    // A junction table with the aliases that list entries through it, on both sides.
    public static function dropJunction(Overview $overview, Table $junction): void
    {
        self::dropAliases($overview, $junction->table);
        self::dropTable($junction);
    }

    // The alias fields the relation rows of `$table` name on the tables they point at.
    public static function dropAliases(Overview $overview, string $table): void
    {
        foreach ($overview->relations as $relation) {
            $alias = $relation['meta']['one_field'] ?? null;
            if ($relation['table'] === $table && $alias !== null) {
                DB::table('data_fields')->where('table_key', $relation['related_table'])->where('field_key', $alias)->delete();
            }
        }
    }

    public static function dropTable(Table $table): void
    {
        Schema::drop($table->physical);
        Metadata::forgetTable($table->table);
        DB::table('data_relations')->where('one_table', $table->table)->delete();
    }
}
