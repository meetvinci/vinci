<?php

namespace App\DataModel;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

// The metadata rows of tables and fields (`data_tables`, `data_fields`): what a request may set in a `meta`, and the
// rows written from it. JSON columns are stored encoded and read back decoded by the schema reader.
final class Metadata
{
    private const TABLE_JSON = ['translations'];

    private const FIELD_JSON = ['special', 'options', 'display_options', 'translations'];

    // The `special` values a field of each type may carry; a relation field also carries its kind's (see fieldRules).
    private const SPECIALS = [
        'uuid' => ['uuid'], 'json' => ['cast-json'], 'boolean' => ['cast-boolean'],
        'date' => ['date-created', 'date-updated'], 'dateTime' => ['date-created', 'date-updated'], 'timestamp' => ['date-created', 'date-updated'],
    ];

    // The `special` a field of this type gets when the request sends none, as Directus's app sets it.
    public static function special(string $type): ?array
    {
        return ['json' => ['cast-json'], 'boolean' => ['cast-boolean'], 'uuid' => ['uuid']][$type] ?? null;
    }

    /** @param list<string> $fields the table's fields, which `sort_field` and `archive_field` may name */
    public static function tableRules(string $prefix, array $fields): array
    {
        return [
            rtrim($prefix, '.') => ['sometimes', 'array:icon,color,note,translations,display_template,hidden,sort,sort_field,archive_field,archive_value,unarchive_value'],
            $prefix.'icon' => ['nullable', 'string', 'max:64'],
            $prefix.'color' => ['nullable', 'string', 'max:32'],
            $prefix.'note' => ['nullable', 'string', 'max:10000'],
            $prefix.'translations' => ['nullable', 'array', 'list', 'max:100'],
            $prefix.'translations.*' => ['array:language,singular,plural'],
            $prefix.'translations.*.language' => ['required', 'string', 'max:16'],
            $prefix.'translations.*.singular' => ['nullable', 'string', 'max:255'],
            $prefix.'translations.*.plural' => ['nullable', 'string', 'max:255'],
            $prefix.'display_template' => ['nullable', 'string', 'max:255'],
            $prefix.'hidden' => ['boolean'],
            $prefix.'sort' => ['nullable', 'integer', 'between:-2147483648,2147483647'],
            $prefix.'sort_field' => ['nullable', 'string', Rule::in($fields)],
            $prefix.'archive_field' => ['nullable', 'string', Rule::in($fields)],
            $prefix.'archive_value' => ['nullable', 'string', 'max:255'],
            $prefix.'unarchive_value' => ['nullable', 'string', 'max:255'],
        ];
    }

    // A relation field may also carry its kind as Directus marks it, and a link to `users` the user it records.
    public static function fieldRules(string $prefix, mixed $type, ?Link $link = null): array
    {
        $specials = [...self::SPECIALS[$type] ?? [], ...match (true) {
            $link === null => [],
            $link->kind !== 'm2o' => [$link->kind],
            $link->table === 'users' => ['m2o', 'user-created', 'user-updated'],
            default => ['m2o'],
        }];

        return [
            rtrim($prefix, '.') => ['sometimes', 'array:special,interface,options,display,display_options,readonly,hidden,sort,width,note,translations'],
            $prefix.'special' => ['nullable', 'array', 'list'],
            $prefix.'special.*' => ['string', Rule::in($specials)],
            $prefix.'interface' => ['nullable', 'string', 'max:64'],
            $prefix.'options' => ['nullable', 'array'],
            $prefix.'display' => ['nullable', 'string', 'max:64'],
            $prefix.'display_options' => ['nullable', 'array'],
            $prefix.'readonly' => ['boolean'],
            $prefix.'hidden' => ['boolean'],
            $prefix.'sort' => ['nullable', 'integer', 'between:-2147483648,2147483647'],
            $prefix.'width' => [Rule::in(['half', 'full', 'fill'])],
            $prefix.'note' => ['nullable', 'string', 'max:10000'],
            $prefix.'translations' => ['nullable', 'array', 'list', 'max:100'],
            $prefix.'translations.*' => ['array:language,translation'],
            $prefix.'translations.*.language' => ['required', 'string', 'max:16'],
            $prefix.'translations.*.translation' => ['nullable', 'string', 'max:255'],
        ];
    }

    // Creates or changes a table's row with the values given; the others keep theirs.
    public static function saveTable(string $table, array $meta): void
    {
        self::save('data_tables', ['table_key' => $table], self::encode($meta, self::TABLE_JSON));
    }

    public static function saveField(string $table, string $field, array $meta): void
    {
        self::save('data_fields', ['table_key' => $table, 'field_key' => $field], self::encode($meta, self::FIELD_JSON));
    }

    // The rows of a table that is gone, or that was dropped outside the API and left them behind.
    public static function forgetTable(string $table): void
    {
        DB::table('data_fields')->where('table_key', $table)->delete();
        DB::table('data_relations')->where('many_table', $table)->delete();
        DB::table('data_tables')->where('table_key', $table)->delete();
    }

    // A reorder's body: a list, validated item by item (`0.table`); an object or more than 1,000 items is refused.
    public static function validateList(Request $request, array $rules): array
    {
        $body = $request->json()->all();
        if (! array_is_list($body) || $body === [] || count($body) > 1000) {
            throw ValidationException::withMessages(['body' => 'Send a list of 1 to 1,000 items.']);
        }

        return $request->validate($rules);
    }

    // The next free place at the end of a table's fields.
    public static function nextSort(string $table): int
    {
        return (int) DB::table('data_fields')->where('table_key', $table)->max('sort') + 1;
    }

    private static function save(string $rows, array $key, array $meta): void
    {
        $meta === [] ? DB::table($rows)->insertOrIgnore($key) : DB::table($rows)->upsert([...$key, ...$meta], array_keys($key), array_keys($meta));
    }

    private static function encode(array $meta, array $json): array
    {
        foreach ($json as $column) {
            if (isset($meta[$column])) {
                $meta[$column] = json_encode($meta[$column], JSON_THROW_ON_ERROR);
            }
        }

        return $meta;
    }
}
