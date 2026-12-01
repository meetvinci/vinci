<?php

namespace App\DataModel;

use Illuminate\Database\QueryException;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Validation\ValidationException;

// What PostgreSQL refused in an entry write, as an answer that names the field and says what to do, as Directus's
// database/errors/dialects/postgres.ts translates them, and on delete too. Values are checked before SQL, so these
// are mostly what only the database knows: another entry's value, a missing linked entry, a link still held.
final class EntryErrors
{
    /** @param string $path where the entry being written is in the request, `''` for the top */
    public static function translate(QueryException $error, Overview $overview, Table $table, string $path): \Throwable
    {
        $message = $error->errorInfo[2] ?? $error->getMessage();
        $at = fn (?string $column) => ltrim($path.'.'.($column ?? ''), '.') ?: $table->table;
        $column = preg_match('/Key \(([^)]+)\)=/', $message, $match) ? $match[1] : null;

        return match ($error->errorInfo[0] ?? (string) $error->getCode()) {
            '23505' => self::conflict("Another entry of {$table->table} already has this value in $column. Send a value of its own.", ['errors' => [$at($column) => ['This value is taken.']]]),
            // A foreign key's NO ACTION refuses with 23503, its RESTRICT with 23001.
            '23001' => self::stillLinked($overview, $message, $table),
            '23503' => str_contains($message, 'is still referenced from table') ? self::stillLinked($overview, $message, $table)
                : ValidationException::withMessages([$at($column) => 'There is no such entry to link to.']),
            '23502' => preg_match('/null value in column "([^"]+)" of relation "([^"]+)"/', $message, $match)
                ? ValidationException::withMessages([self::named($overview, $match[2], $table, $path, $match[1]) => 'This field is required: it cannot be empty.'])
                : ValidationException::withMessages([$at(null) => 'A required field would be empty.']),
            '22001' => ValidationException::withMessages([$at(null) => 'A value is longer than its field allows.']),
            '22003' => ValidationException::withMessages([$at(null) => 'A number is out of range for its field.']),
            '22007', '22008', '22P02', '22P05' => ValidationException::withMessages([$at(null) => 'A value is not one its field\'s type takes.']),
            '23514' => ValidationException::withMessages([$at(null) => 'A value breaks a rule of the table.']),
            '428C9' => ValidationException::withMessages([$at(null) => 'A generated field cannot be written.']),
            default => $error,
        };
    }

    // A delete that a link to the entry blocks: the field that holds the link, and what to do.
    private static function stillLinked(Overview $overview, string $message, Table $table): HttpResponseException
    {
        $field = null;
        if (preg_match('/foreign key constraint "([^"]+)" on table "([^"]+)"/', $message, $match)) {
            foreach ($overview->tables as $linking) {
                foreach ($linking->fields as $candidate) {
                    if ($candidate->foreignKey === $match[1] && $linking->physical === $match[2]) {
                        $field = ['table' => $linking->table, 'field' => $candidate->field];
                    }
                }
            }
        }
        $from = $field === null ? 'another table' : "{$field['table']}.{$field['field']}";

        return self::conflict("An entry of {$table->table} is still linked from $from. Remove those links, or delete the entries that hold them, first.",
            ['fields' => $field === null ? [] : [$field]]);
    }

    // The path of a column of the table being written, or `table.field` for one of another table.
    private static function named(Overview $overview, string $physical, Table $table, string $path, string $column): string
    {
        if ($physical === $table->physical) {
            return ltrim("$path.$column", '.');
        }
        foreach ($overview->tables as $other) {
            if ($other->physical === $physical) {
                return "$other->table.$column";
            }
        }

        return $column;
    }

    private static function conflict(string $message, array $details): HttpResponseException
    {
        return new HttpResponseException(response()->json(['message' => $message, ...$details], 409));
    }
}
