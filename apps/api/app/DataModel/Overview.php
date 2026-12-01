<?php

namespace App\DataModel;

// The whole data model as one request sees it: every table with its fields, and the relations between them.
final readonly class Overview
{
    /**
     * @param  array<string, Table>  $tables  in sidebar order
     * @param  list<array{table: string, field: string, related_table: string|null, schema: array<string, mixed>|null, meta: array<string, mixed>|null}>  $relations
     */
    public function __construct(public array $tables, public array $relations) {}

    public function table(string $key): ?Table
    {
        return $this->tables[$key] ?? null;
    }

    // The relation whose foreign key column (or row) is this field.
    public function relation(string $table, string $field): ?array
    {
        foreach ($this->relations as $relation) {
            if ($relation['table'] === $table && $relation['field'] === $field) {
                return $relation;
            }
        }

        return null;
    }

    public function toArray(): array
    {
        return ['tables' => array_values(array_map(fn (Table $table) => $table->toArray(true), $this->tables)), 'relations' => $this->relations];
    }
}
