<?php

namespace App\DataModel;

// What a relation field is, read from the foreign keys and `data_relations` rows: a column that links to one entry
// (`m2o`), or an alias that lists the entries of another table whose column points back (`o2m`), or that lists them
// through a junction table (`m2m`). Entries code reads and writes relations from this alone.
final readonly class Link
{
    /**
     * @param  'm2o'|'o2m'|'m2m'  $kind
     * @param  string  $table  the table the field points at: for `m2m`, the table on the junction's far side
     * @param  string  $manyTable  the table that holds the foreign key: this field's for `m2o`, the related one for `o2m`, the junction for `m2m`
     * @param  string  $manyField  the foreign key column there: this field for `m2o`; for `m2m`, the junction column that points at this table
     * @param  string|null  $junctionField  for `m2m`, the junction column that points at `$table`
     * @param  string|null  $sortField  for a list, the column of `$manyTable` that orders it
     * @param  'nullify'|'delete'|null  $deselect  for a list, what removing an entry from it does to the row that held the link
     */
    public function __construct(
        public string $kind,
        public string $table,
        public string $manyTable,
        public string $manyField,
        public ?string $junctionField = null,
        public ?string $sortField = null,
        public ?string $deselect = null,
    ) {}

    // As Directus's MCP schema tool shapes it: `{type: m2o, table}`, `{type: o2m, table, many_field}` or
    // `{type: m2m, table, junction: {table, many_field, junction_field}}`, a list with its order and removal.
    public function toArray(): array
    {
        $list = ['sort_field' => $this->sortField, 'one_deselect_action' => $this->deselect];

        return match ($this->kind) {
            'm2o' => ['type' => 'm2o', 'table' => $this->table],
            'o2m' => ['type' => 'o2m', 'table' => $this->table, 'many_field' => $this->manyField, ...$list],
            'm2m' => ['type' => 'm2m', 'table' => $this->table,
                'junction' => ['table' => $this->manyTable, 'many_field' => $this->manyField, 'junction_field' => $this->junctionField], ...$list],
        };
    }
}
