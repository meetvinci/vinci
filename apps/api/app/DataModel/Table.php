<?php

namespace App\DataModel;

// A table of the overview: a `_<key>` table with a single-column primary key, or a declared one.
final readonly class Table
{
    /**
     * @param  array<string, mixed>|null  $meta
     * @param  array<string, Field>  $fields  in display order
     */
    public function __construct(
        public string $table,
        public string $physical,
        public ?array $meta,
        public bool $declared,
        public bool $writable,
        public string $primaryKey,
        public array $fields,
    ) {}

    public function field(string $key): ?Field
    {
        return $this->fields[$key] ?? null;
    }

    public function toArray(bool $withFields = false): array
    {
        return ['table' => $this->table, 'meta' => $this->meta, 'schema' => ['name' => $this->table],
            ...($withFields ? ['fields' => array_values(array_map(fn (Field $field) => $field->toArray(), $this->fields))] : [])];
    }
}
