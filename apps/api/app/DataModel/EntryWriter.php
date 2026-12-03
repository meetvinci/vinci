<?php

namespace App\DataModel;

use Closure;
use Illuminate\Database\Query\Expression;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use stdClass;

// Creates, changes and deletes entries, with the entries they link to, as Directus's items and payload services do:
// a link to one is written first (a key, or an object created or changed), then the row, then the lists. A list takes
// its whole content (keys and objects; the entries left out are emptied or deleted, by `one_deselect_action`) or
// `{create, update, delete}`; a many to many is a list of junction entries, each with its link to one. Every value is
// checked before SQL, and what PostgreSQL still refuses becomes an answer that names the field. `$path` is where the
// entry is in the request, for those answers. The caller holds the transaction.
final class EntryWriter
{
    private const FILLED = ['date-created', 'date-updated', 'user-created', 'user-updated'];

    public function __construct(private readonly Overview $overview, private readonly int|string|null $user) {}

    // The new entry's key.
    public function create(Table $table, mixed $data, string $path): mixed
    {
        $this->writable($table);
        [$row, $lists] = $this->values($table, $this->object($data, $path), $path);
        foreach ($table->fields as $key => $field) {
            if ($field->schema === null || array_key_exists($key, $row)) {
                continue;
            }
            $special = $field->meta['special'] ?? [];
            match (true) {
                in_array('uuid', $special, true) => $row[$key] = (string) Str::uuid(),
                in_array('date-created', $special, true) => $row[$key] = new Expression('CURRENT_TIMESTAMP'),
                in_array('user-created', $special, true) => $row[$key] = $this->user,
                ! $field->schema['is_nullable'] && $field->defaultExpression === null && ! $field->schema['has_auto_increment'] => Values::refuse(self::at($path, $key), 'This field is required: send a value.'),
                default => null,
            };
        }

        $primaryKey = $table->primaryKey;
        // A text key is a segment of the entry's URL: one with `/`, or `.` or `..`, could never be addressed.
        if (is_string($row[$primaryKey] ?? null) && (str_contains($row[$primaryKey], '/') || in_array($row[$primaryKey], ['.', '..'], true))) {
            Values::refuse(self::at($path, $primaryKey), 'A key cannot contain / or be . or ..: the entry could not be addressed.');
        }
        $key = $this->guard($table, $path, function () use ($table, $row, $primaryKey) {
            $query = DB::table($table->physical);

            return $query->getConnection()->selectFromWriteConnection($query->getGrammar()->compileInsertGetId($query, $row, $primaryKey),
                $query->cleanBindings(array_values($row)))[0]->{$primaryKey};
        });
        // A key written by hand to an auto-increment column moves its sequence past it, so the next entry's is free;
        // the sequence never moves back.
        if (isset($row[$primaryKey]) && $table->field($primaryKey)->schema['has_auto_increment']) {
            DB::select('SELECT setval(s.sequence, GREATEST(?, COALESCE(pg_sequence_last_value(s.sequence), 1))) FROM (SELECT pg_get_serial_sequence(?, ?)::regclass AS sequence) s WHERE s.sequence IS NOT NULL',
                [$key, $table->physical, $primaryKey]);
        }
        foreach ($lists as $field => $value) {
            $this->list($table->field($field)->link, $key, $value, self::at($path, $field));
        }

        return $key;
    }

    public function update(Table $table, mixed $key, mixed $data, string $path): void
    {
        $this->writable($table);
        $data = $this->object($data, $path);
        $primaryKey = $table->primaryKey;
        if (array_key_exists($primaryKey, $data)) {
            if ((string) Values::key($table, $data[$primaryKey]) !== (string) $key) {
                Values::refuse(self::at($path, $primaryKey), 'The primary key of an entry cannot change.');
            }
            unset($data[$primaryKey]);
        }
        [$row, $lists] = $this->values($table, $data, $path);
        foreach ($table->fields as $field => $definition) {
            $special = $definition->meta['special'] ?? [];
            match (true) {
                in_array('date-updated', $special, true) => $row[$field] = new Expression('CURRENT_TIMESTAMP'),
                in_array('user-updated', $special, true) => $row[$field] = $this->user,
                default => null,
            };
        }

        if ($row !== []) {
            $this->guard($table, $path, fn () => DB::table($table->physical)->where($primaryKey, $key)->update($row));
        }
        foreach ($lists as $field => $value) {
            $this->list($table->field($field)->link, $key, $value, self::at($path, $field));
        }
    }

    // A real delete: the foreign keys' actions decide what happens to the entries that link to these.
    public function delete(Table $table, array $keys, string $path): void
    {
        $this->writable($table);
        $this->guard($table, $path, fn () => DB::table($table->physical)->whereIn($table->primaryKey, $keys)->delete());
    }

    public function exists(Table $table, mixed $key): bool
    {
        return DB::table($table->physical)->where($table->primaryKey, $key)->exists();
    }

    public function writable(Table $table): void
    {
        abort_unless($table->writable, 403, "The entries of {$table->table} belong to the app and cannot be changed here.");
    }

    // The row's values, each checked and a link to one written first; the lists, written after the row.
    private function values(Table $table, array $data, string $path): array
    {
        $row = $lists = [];
        foreach ($data as $key => $value) {
            $key = (string) $key;
            $at = self::at($path, $key);
            $field = $table->field($key) ?? Values::refuse($at, "There is no field $key in {$table->table}.");
            if ($field->schema === null) {
                $field->link === null ? Values::refuse($at, 'This field holds no value.') : $lists[$key] = $value;

                continue;
            }
            if (array_intersect($field->meta['special'] ?? [], self::FILLED) !== []) {
                Values::refuse($at, 'The API fills this field in: leave it out.');
            }
            $row[$key] = $field->link !== null && $value instanceof stdClass ? $this->linkToOne($field->link, $value, $at) : Values::check($field, $value, $at);
        }

        return [$row, $lists];
    }

    // An object for a link to one: changed when it carries the key of an existing entry, else created.
    private function linkToOne(Link $link, stdClass $value, string $path): mixed
    {
        $table = $this->overview->table($link->table);
        $this->writable($table);
        $value = $this->object($value, $path);
        $key = $this->existing($table, $value, $path);
        if ($key === null) {
            return $this->create($table, $value, $path);
        }
        $this->update($table, $key, $value, $path);

        return $key;
    }

    // A list's new content: the whole list, or `{create, update, delete}`.
    private function list(Link $link, mixed $parent, mixed $value, string $path): void
    {
        $table = $this->overview->table($link->manyTable);
        $this->writable($table);
        $sort = $link->sortField !== null && $table->field($link->sortField)?->schema !== null ? $link->sortField : null;
        $next = null;
        $create = function (array $item, string $at) use ($table, $link, $parent, $sort, &$next) {
            if ($sort !== null && ! array_key_exists($sort, $item)) {
                $next ??= (int) DB::table($table->physical)->where($link->manyField, $parent)->max($sort);
                $item[$sort] = ++$next;
            }

            return $this->create($table, [...$item, $link->manyField => $parent], $at);
        };

        if ($value === null || is_array($value)) {
            $kept = [];
            foreach ($value ?? [] as $index => $item) {
                $at = "$path.$index";
                if ($item instanceof stdClass) {
                    $item = $this->object($item, $at);
                    $key = $this->existing($table, $item, $at);
                    $key === null ? $kept[] = $create($item, $at) : $this->update($table, $kept[] = $key, [...$item, $link->manyField => $parent], $at);

                    continue;
                }
                $key = Values::check($table->field($table->primaryKey), $item, $at);
                $current = DB::table($table->physical)->where($table->primaryKey, $key)->first([$link->manyField]) ?? Values::refuse($at, "There is no entry $key in {$table->table}.");
                if ((string) $current->{$link->manyField} !== (string) $parent) {
                    $this->update($table, $key, [$link->manyField => $parent], $at);
                }
                $kept[] = $key;
            }
            $this->deselect($table, $link, DB::table($table->physical)->where($link->manyField, $parent)->whereNotIn($table->primaryKey, $kept)->pluck($table->primaryKey)->all(), $path);

            return;
        }

        $value = $this->object($value, $path);
        foreach (array_keys($value) as $key) {
            in_array($key, ['create', 'update', 'delete'], true) || Values::refuse("$path.$key", 'A list takes its whole content, or an object of create, update and delete.');
        }
        foreach ($this->items($value, 'create', $path) as $index => $item) {
            $create($this->object($item, "$path.create.$index"), "$path.create.$index");
        }
        foreach ($this->items($value, 'update', $path) as $index => $item) {
            $at = "$path.update.$index";
            $item = $this->object($item, $at);
            $key = $this->existing($table, $item, $at) ?? Values::refuse(self::at($at, $table->primaryKey), "Send the key of an existing entry of {$table->table}.");
            $this->update($table, $key, [...$item, $link->manyField => $parent], $at);
        }
        $deleted = array_map(fn ($item) => Values::check($table->field($table->primaryKey), $item, "$path.delete"), $this->items($value, 'delete', $path));
        if ($deleted !== []) {
            $this->deselect($table, $link, DB::table($table->physical)->where($link->manyField, $parent)->whereIn($table->primaryKey, $deleted)->pluck($table->primaryKey)->all(), $path);
        }
    }

    // Entries taken out of a list: deleted, or their link emptied, as the relation says.
    private function deselect(Table $table, Link $link, array $keys, string $path): void
    {
        if ($keys === []) {
            return;
        }
        if ($link->deselect === 'delete') {
            $this->delete($table, $keys, $path);

            return;
        }
        if (! $table->field($link->manyField)->schema['is_nullable']) {
            Values::refuse($path, "Entries taken out of this list would lose their required {$table->table}.{$link->manyField}. Keep them in the list, or delete them.");
        }
        foreach ($keys as $key) {
            $this->update($table, $key, [$link->manyField => null], $path);
        }
    }

    // The key an object carries, when an entry has it; null for a new entry.
    private function existing(Table $table, array $item, string $path): mixed
    {
        if (($item[$table->primaryKey] ?? null) === null) {
            return null;
        }
        $key = Values::check($table->field($table->primaryKey), $item[$table->primaryKey], self::at($path, $table->primaryKey));

        return $this->exists($table, $key) ? $key : null;
    }

    private function items(array $value, string $kind, string $path): array
    {
        $items = $value[$kind] ?? [];

        return is_array($items) && array_is_list($items) ? $items : Values::refuse("$path.$kind", 'Send a list.');
    }

    // A JSON object of the request, or the values this writer builds for a list's entry.
    private function object(mixed $value, string $path): array
    {
        return match (true) {
            $value instanceof stdClass => (array) $value,
            is_array($value) && $value !== [] && ! array_is_list($value) => $value,
            default => Values::refuse($path === '' ? 'body' : $path, 'Send an object of fields and values.'),
        };
    }

    private function guard(Table $table, string $path, Closure $statement): mixed
    {
        try {
            return $statement();
        } catch (QueryException $error) {
            throw EntryErrors::translate($error, $this->overview, $table, $path);
        }
    }

    private static function at(string $path, string $key): string
    {
        return $path === '' ? $key : "$path.$key";
    }
}
