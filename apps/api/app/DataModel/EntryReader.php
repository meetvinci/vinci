<?php

namespace App\DataModel;

use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

// Reads entries with the fields a tree from EntryQuery names, as Directus's run-ast does: one query per relation
// level, never a join; the children of a level are fetched with `IN (parent keys)` and placed in memory. The primary
// key is always fetched and returned only when asked for. A nested list holds at most 100 entries per parent.
final class EntryReader
{
    private const PER_PARENT = 100;

    // Keys per `IN` list, well within PostgreSQL's 65,535 bindings per statement.
    private const CHUNK = 5000;

    public function __construct(private readonly Overview $overview) {}

    // The entries of a query on `<table> as t0` that the caller has filtered, sorted and paged.
    public function read(array $tree, Builder $query): array
    {
        return $this->load($tree, $this->select($tree['table'], $this->columns($tree), $query)->get()->map(fn ($row) => (array) $row)->all());
    }

    // These entries in the order of their keys; a key with no entry is left out.
    public function byKeys(array $tree, array $keys): array
    {
        $found = $this->keyed($tree, $keys);

        return array_values(array_filter(array_map(fn ($key) => $found[(string) $key] ?? null, $keys), fn ($entry) => $entry !== null));
    }

    // The entries with these keys, by key.
    private function keyed(array $tree, array $keys): array
    {
        $table = $tree['table'];
        $found = [];
        foreach (array_chunk(array_values(array_unique(array_filter($keys, fn ($key) => $key !== null), SORT_REGULAR)), self::CHUNK) as $chunk) {
            $rows = $this->select($table, $this->columns($tree), DB::table("$table->physical as t0")->whereIn("t0.$table->primaryKey", $chunk))->get()
                ->map(fn ($row) => (array) $row)->all();
            foreach ($this->load($tree, $rows) as $index => $entry) {
                $found[(string) $rows[$index][$table->primaryKey]] = $entry;
            }
        }

        return $found;
    }

    // The columns a level needs: its key, the columns it returns, and what its relations are fetched by.
    private function columns(array $tree, array $more = []): array
    {
        $table = $tree['table'];
        $columns = [$table->primaryKey, ...$more];
        foreach (array_keys($tree['fields']) as $key) {
            if ($table->field($key)->schema !== null) {
                $columns[] = $key;
            }
        }

        return array_values(array_unique($columns));
    }

    // A column PostgreSQL has no type for here is read as its text form.
    private function select(Table $table, array $columns, Builder $query): Builder
    {
        $grammar = DB::getQueryGrammar();
        foreach ($columns as $column) {
            $table->field($column)->type === 'unknown'
                ? $query->selectRaw($grammar->wrap("t0.$column").'::text as '.$grammar->wrap($column))
                : $query->addSelect("t0.$column");
        }

        return $query;
    }

    // Each row as an answer carries it: the fields asked for, the relations filled in from their tables.
    private function load(array $tree, array $rows): array
    {
        $table = $tree['table'];
        $filled = [];
        foreach ($tree['fields'] as $key => $subtree) {
            $link = $table->field($key)->link;
            if ($link === null || ($link->kind === 'm2o' && $subtree === null)) {
                continue;
            }
            $filled[$key] = $link->kind === 'm2o'
                ? $this->keyed($subtree, array_column($rows, $key))
                : $this->lists($subtree, $link, array_column($rows, $table->primaryKey));
        }

        return array_map(function (array $row) use ($table, $tree, $filled) {
            $entry = [];
            foreach (array_keys($tree['fields']) as $key) {
                $entry[$key] = match (true) {
                    ! isset($filled[$key]) => Values::output($table->field($key), $row[$key]),
                    $table->field($key)->link->kind === 'm2o' => $row[$key] === null ? null : $filled[$key][(string) $row[$key]] ?? null,
                    default => $filled[$key][(string) $row[$table->primaryKey]] ?? [],
                };
            }

            return $entry;
        }, $rows);
    }

    // Each parent's list: the entries whose foreign key holds its key, in the list's order, at most 100 each; their
    // keys only when no fields are asked for.
    private function lists(?array $tree, Link $link, array $parents): array
    {
        $table = $this->overview->table($link->manyTable);
        $keyOnly = $tree === null;
        $tree ??= ['table' => $table, 'fields' => [$table->primaryKey => null]];
        $foreignKey = $link->manyField;
        $grammar = DB::getQueryGrammar();
        $order = array_map(fn (string $column) => $grammar->wrap("t0.$column"), array_unique(array_filter([$this->listOrder($table, $link), $table->primaryKey])));
        $lists = [];
        foreach (array_chunk(array_values(array_unique($parents, SORT_REGULAR)), self::CHUNK) as $chunk) {
            $ranked = $this->select($table, $this->columns($tree, [$foreignKey]), DB::table("$table->physical as t0"))
                ->selectRaw('row_number() over (partition by '.$grammar->wrap("t0.$foreignKey").' order by '.implode(', ', $order).') as _rank')
                ->whereIn("t0.$foreignKey", $chunk);
            $rows = DB::query()->fromSub($ranked, 'ranked')->where('_rank', '<=', self::PER_PARENT)->orderBy('_rank')->get()->map(fn ($row) => (array) $row)->all();
            $entries = $this->load($tree, $rows);
            foreach ($rows as $index => $row) {
                $lists[(string) $row[$foreignKey]][] = $keyOnly ? $entries[$index][$table->primaryKey] : $entries[$index];
            }
        }

        return $lists;
    }

    // The relation's sort field, else the table's, else none (the key).
    private function listOrder(Table $table, Link $link): ?string
    {
        foreach ([$link->sortField, $table->meta['sort_field'] ?? null] as $field) {
            if ($field !== null && $table->field($field)?->schema !== null) {
                return $field;
            }
        }

        return null;
    }
}
