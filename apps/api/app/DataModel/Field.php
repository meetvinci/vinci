<?php

namespace App\DataModel;

// A field as the schema reader found it: a column (`schema`), its metadata row (`meta`), or both. A column with no
// row is a working field; a row with no column is an alias field (type `alias`). The constraint names, the time
// precision and the default as PostgreSQL prints it are read from PostgreSQL for later changes and never sent.
// `link` says what relation the field is, if any.
final readonly class Field
{
    /**
     * @param  array<string, mixed>|null  $schema
     * @param  array<string, mixed>|null  $meta
     * @param  list<array{name: string, constraint: bool}>  $uniques  unique constraints and indexes on this column alone
     * @param  list<string>  $indexes  other indexes on this column alone
     */
    public function __construct(
        public string $table,
        public string $field,
        public string $type,
        public ?array $schema,
        public ?array $meta,
        public array $uniques = [],
        public array $indexes = [],
        public ?string $foreignKey = null,
        public ?int $timePrecision = null,
        public ?string $defaultExpression = null,
        public ?Link $link = null,
    ) {}

    public function isPrimaryKey(): bool
    {
        return (bool) ($this->schema['is_primary_key'] ?? false);
    }

    /** @return array{table: string, field: string, type: string, schema: array<string, mixed>|null, meta: array<string, mixed>|null, relation: array<string, mixed>|null} */
    public function toArray(): array
    {
        return ['table' => $this->table, 'field' => $this->field, 'type' => $this->type, 'schema' => $this->schema, 'meta' => $this->meta,
            'relation' => $this->link?->toArray()];
    }
}
