<?php

namespace App\DataModel;

use Illuminate\Database\Query\Builder;
use Illuminate\Database\Query\Expression;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

// What a request asks to read, as Directus's query: `fields` as a tree of the fields to return at each relation
// level, `filter` and `search` as conditions, `sort`. Every name is looked up in the overview, never interpolated:
// identifiers reach SQL from the overview through Laravel's grammar, and values as bindings. The table being read is
// `t0`; a filter through a relation opens an `EXISTS` on `t1`, and so on down.
final class EntryQuery
{
    private const MAX_DEPTH = 10;

    private const MAX_VALUES = 1000;

    // The operators each field type allows, as Directus's get-filter-operators-for-type.ts, within the ones built.
    private const TEXT = ['_eq', '_neq', '_in', '_nin', '_null', '_nnull', '_contains', '_icontains', '_starts_with', '_empty'];

    private const ORDERED = ['_eq', '_neq', '_in', '_nin', '_null', '_nnull', '_lt', '_lte', '_gt', '_gte', '_between'];

    private const OPERATORS = [
        'string' => self::TEXT, 'text' => self::TEXT,
        'integer' => self::ORDERED, 'bigInteger' => self::ORDERED, 'decimal' => self::ORDERED, 'float' => self::ORDERED,
        'date' => self::ORDERED, 'dateTime' => self::ORDERED, 'timestamp' => self::ORDERED, 'time' => self::ORDERED,
        'boolean' => ['_eq', '_neq', '_null', '_nnull'],
        'uuid' => ['_eq', '_neq', '_in', '_nin', '_null', '_nnull'],
        'json' => ['_null', '_nnull'],
        'unknown' => ['_eq', '_neq', '_in', '_nin', '_null', '_nnull', '_lt', '_lte', '_gt', '_gte', '_between', '_contains', '_empty'],
    ];

    private const ALL = ['_eq', '_neq', '_in', '_nin', '_null', '_nnull', '_lt', '_lte', '_gt', '_gte', '_between', '_contains', '_icontains', '_starts_with', '_empty'];

    private const COMPARISONS = ['_eq' => '=', '_neq' => '<>', '_lt' => '<', '_lte' => '<=', '_gt' => '>', '_gte' => '>='];

    public function __construct(private readonly Overview $overview) {}

    /**
     * The fields to return, from a comma list or a list of dot paths: per field, null for its value (a relation's
     * key or keys) or the tree of its related table.
     *
     * @return array{table: Table, fields: array<string, array|null>}
     */
    public function fields(Table $table, mixed $fields): array
    {
        $paths = match (true) {
            $fields === null || $fields === '' || $fields === [] => ['*'],
            is_string($fields) => explode(',', $fields),
            is_array($fields) && array_is_list($fields) && array_filter($fields, 'is_string') === $fields => array_merge(...array_map(fn (string $path) => explode(',', $path), $fields)),
            default => Values::refuse('fields', 'Send a comma-separated list of fields.'),
        };

        return $this->tree($table, array_map('trim', $paths), '', 0);
    }

    // Where the entries match the filter, a JSON object or the same as bracket parameters.
    public function filter(Builder $query, Table $table, mixed $filter): void
    {
        if (is_string($filter)) {
            $filter = json_validate($filter) ? json_decode($filter, true) : Values::refuse('filter', 'Send the filter as a JSON object.');
        }
        if ($filter !== null && $filter !== []) {
            $query->where(fn (Builder $where) => $this->conditions($where, $table, $filter, 'filter', 0));
        }
    }

    // Any text field containing the term, any case; a number field equal to it when it is a number of that field's type.
    public function search(Builder $query, Table $table, mixed $term): void
    {
        if ($term === null || $term === '') {
            return;
        }
        if (! is_string($term) || ! mb_check_encoding($term, 'UTF-8') || str_contains($term, "\0") || mb_strlen($term) > 1000) {
            Values::refuse('search', 'Send the search as text of at most 1,000 characters.');
        }
        $query->where(function (Builder $where) use ($table, $term) {
            $where->whereRaw('false');
            foreach ($table->fields as $field) {
                $column = "t0.$field->field";
                if (in_array($field->type, ['string', 'text'], true)) {
                    $where->orWhere($column, 'ilike', '%'.self::escapeLike($term).'%');
                } elseif (in_array($field->type, ['integer', 'bigInteger', 'decimal', 'float'], true)) {
                    try {
                        $where->orWhere($column, Values::check($field, $term, 'search', true));
                    } catch (ValidationException) {
                        // Not a number this field holds.
                    }
                }
            }
        });
    }

    // `title,-date`: this table's column fields, `-` for descending; by default the table's sort field, else the key.
    // The primary key comes last, so pages do not overlap.
    public function sort(Builder $query, Table $table, mixed $sort): void
    {
        $sortField = $table->meta['sort_field'] ?? null;
        $fields = match (true) {
            $sort === null || $sort === '' => $sortField !== null && $table->field($sortField)?->schema !== null ? [$sortField] : [],
            is_string($sort) => explode(',', $sort),
            is_array($sort) && array_is_list($sort) && array_filter($sort, 'is_string') === $sort => $sort,
            default => Values::refuse('sort', 'Send a comma-separated list of fields.'),
        };
        $sorted = [];
        foreach (array_map('trim', $fields) as $name) {
            $descending = str_starts_with($name, '-');
            $key = $descending ? substr($name, 1) : $name;
            if ($table->field($key)?->schema === null) {
                Values::refuse('sort', "There is no field $key to sort by in {$table->table}: sort takes this table's fields that have a column.");
            }
            $query->orderBy("t0.$key", $descending ? 'desc' : 'asc');
            $sorted[] = $key;
        }
        if (! in_array($table->primaryKey, $sorted, true)) {
            $query->orderBy("t0.$table->primaryKey");
        }
    }

    private function tree(Table $table, array $paths, string $prefix, int $depth): array
    {
        $fields = $nested = [];
        foreach ($paths as $path) {
            [$head, $rest] = array_pad(explode('.', $path, 2), 2, null);
            if ($head === '*' && $rest === null) {
                foreach ($table->fields as $key => $field) {
                    if ($field->schema !== null || $field->link !== null) {
                        $fields[$key] ??= null;
                    }
                }

                continue;
            }
            $field = $table->field($head) ?? Values::refuse('fields', "There is no field $prefix$head.");
            if ($rest === null) {
                $fields[$head] ??= null;
            } elseif ($field->link === null) {
                Values::refuse('fields', "$prefix$head is not a relation: it has no fields of its own.");
            } else {
                $fields[$head] ??= null;
                $nested[$head][] = $rest;
            }
        }
        foreach ($nested as $key => $subpaths) {
            if ($depth + 1 > self::MAX_DEPTH) {
                Values::refuse('fields', 'Fields go at most '.self::MAX_DEPTH.' relations deep.');
            }
            $fields[$key] = $this->tree($this->target($table->field($key)->link), $subpaths, "$prefix$key.", $depth + 1);
        }

        return ['table' => $table, 'fields' => $fields];
    }

    // The table a relation field's values are entries of: the linked table, or for a list the table that holds its
    // links (a many to many is a list of junction entries, each with a link to one).
    private function target(Link $link): Table
    {
        return $this->overview->table($link->kind === 'm2o' ? $link->table : $link->manyTable);
    }

    private function conditions(Builder $query, Table $table, mixed $filter, string $path, int $depth): void
    {
        if (! is_array($filter) || array_is_list($filter)) {
            Values::refuse($path, 'Send an object of fields and operators.');
        }
        $alias = "t$depth";
        foreach ($filter as $key => $value) {
            $key = (string) $key;
            if ($key === '_and' || $key === '_or') {
                if (! is_array($value) || ! array_is_list($value) || $value === []) {
                    Values::refuse("$path.$key", 'Send a list of filters.');
                }
                $query->where(function (Builder $group) use ($table, $value, $key, $path, $depth) {
                    foreach ($value as $index => $condition) {
                        $group->where(fn (Builder $one) => $this->conditions($one, $table, $condition, "$path.$key.$index", $depth), boolean: $key === '_and' ? 'and' : 'or');
                    }
                });

                continue;
            }
            $field = $table->field($key) ?? Values::refuse("$path.$key", "There is no field $key in {$table->table}.");
            $conditions = is_array($value) && ! array_is_list($value) ? $value : ['_eq' => $value];
            foreach (array_keys($conditions) as $name) {
                if (str_starts_with((string) $name, '_') && ! in_array($name, [...self::ALL, '_and', '_or'], true)) {
                    Values::refuse("$path.$key.$name", "$name is not an operator. The operators are ".implode(' ', self::ALL).'.');
                }
            }
            $operators = array_intersect_key($conditions, array_flip(self::ALL));
            foreach ($operators as $operator => $operand) {
                $this->operator($query, $field, "$alias.$key", $operator, $operand, "$path.$key.$operator");
            }
            $related = array_diff_key($conditions, $operators);
            if ($related !== []) {
                $this->through($query, $field, $related, "$path.$key", $depth);
            }
        }
    }

    // Entries with at least one linked entry that matches: `EXISTS` on the next alias, so no entry comes twice.
    private function through(Builder $query, Field $field, array $filter, string $path, int $depth): void
    {
        if ($field->link === null) {
            Values::refuse($path, "{$field->field} is not a relation: filter it with an operator such as _eq.");
        }
        if ($depth + 1 > self::MAX_DEPTH) {
            Values::refuse($path, 'A filter goes at most '.self::MAX_DEPTH.' relations deep.');
        }
        $target = $this->target($field->link);
        [$outer, $inner] = ['t'.$depth, 't'.($depth + 1)];
        $query->whereExists(function (Builder $exists) use ($field, $target, $filter, $path, $depth, $outer, $inner) {
            $exists->selectRaw('1')->from("$target->physical as $inner");
            $field->link->kind === 'm2o'
                ? $exists->whereColumn("$inner.$target->primaryKey", "$outer.$field->field")
                : $exists->whereColumn("$inner.{$field->link->manyField}", "$outer.".$this->overview->table($field->table)->primaryKey);
            $exists->where(fn (Builder $where) => $this->conditions($where, $target, $filter, $path, $depth + 1));
        });
    }

    private function operator(Builder $query, Field $field, string $column, string $operator, mixed $operand, string $path): void
    {
        if ($field->schema === null) {
            Values::refuse($path, "{$field->field} is a list: filter on the fields of its entries.");
        }
        if (! in_array($operator, self::OPERATORS[$field->type] ?? [], true)) {
            Values::refuse($path, "A field of type {$field->type} does not take $operator. It takes ".implode(' ', self::OPERATORS[$field->type] ?? []).'.');
        }
        $target = $field->type === 'unknown' ? new Expression(DB::getQueryGrammar()->wrap($column).'::text') : $column;
        $value = fn (mixed $operand) => Values::check($field->type === 'unknown' ? self::asText($field) : $field, $operand, $path, true);
        $list = fn () => array_map($value, match (true) {
            is_array($operand) && array_is_list($operand) && count($operand) <= self::MAX_VALUES => $operand,
            is_string($operand) && substr_count($operand, ',') < self::MAX_VALUES => explode(',', $operand),
            default => Values::refuse($path, 'Send a list of at most '.self::MAX_VALUES.' values.'),
        });
        $text = fn () => self::escapeLike($operand === null ? Values::refuse($path, 'Send text.') : Values::check(self::asText($field), $operand, $path, true));

        match ($operator) {
            '_eq', '_neq', '_lt', '_lte', '_gt', '_gte' => $operand === null ? Values::refuse($path, 'Send a value; for no value use _null.')
                : $query->where($target, self::COMPARISONS[$operator], $value($operand)),
            '_in' => $query->whereIn($target, $list()),
            '_nin' => $query->whereNotIn($target, $list()),
            '_between' => count($bounds = $list()) === 2 ? $query->whereBetween($target, $bounds) : Values::refuse($path, 'Send two values: the lowest and the highest.'),
            '_null', '_nnull', '_empty' => $this->emptiness($query, $field, $target, $operator, self::flag($operand, $path)),
            '_contains', '_icontains', '_starts_with' => $query->where($target, $operator === '_icontains' ? 'ilike' : 'like', ($operator === '_starts_with' ? '' : '%').$text().'%'),
        };
    }

    // `_null: true` is no value; `_empty: true` is also empty text. `false` asks for the opposite.
    private function emptiness(Builder $query, Field $field, mixed $column, string $operator, bool $flag): void
    {
        $empty = $operator === '_nnull' ? ! $flag : $flag;
        $text = $operator === '_empty' && in_array($field->type, ['string', 'text', 'unknown'], true);
        $empty
            ? $query->where(fn (Builder $where) => $text ? $where->whereNull($column)->orWhere($column, '') : $where->whereNull($column))
            : $query->whereNotNull($column)->when($text, fn (Builder $where) => $where->where($column, '<>', ''));
    }

    private static function flag(mixed $operand, string $path): bool
    {
        return match ($operand) {
            true, 'true', '1', 1 => true,
            false, 'false', '0', 0 => false,
            default => Values::refuse($path, 'Send true or false.'),
        };
    }

    // A column the API has no type for is compared as PostgreSQL's text form of it.
    private static function asText(Field $field): Field
    {
        return new Field($field->table, $field->field, 'text', ['is_nullable' => true], null);
    }

    private static function escapeLike(string $value): string
    {
        return str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $value);
    }
}
