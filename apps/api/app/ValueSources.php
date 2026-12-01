<?php

namespace App;

use App\Models\LibraryFile;
use Closure;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class ValueSources
{
    private const QUOTE = 300;

    // The user's sources whose value is still the entry's, with their file out of the trash and their entry not archived.
    public static function current(Closure $scope): array
    {
        return DB::transaction(function () use ($scope) {
            DB::statement('SELECT pg_advisory_xact_lock_shared(hashtext(?))', [DataController::LOCK_NAME]);
            $query = DB::table('value_sources as s')->join('files as f', 'f.id', '=', 's.file_id')->join('entries as e', 'e.id', '=', 's.entry_id')
                ->where('f.owner', LibraryFile::owner())->whereNull('f.trashed_at')->whereNull('e.deleted_at')
                ->select('s.*', 'e.name as entry_name', 'e.table_key')->orderByDesc('s.id');
            $scope($query);
            $rows = $query->get();
            $presented = [];
            foreach ($rows->groupBy('table_key') as $tableKey => $sources) {
                $fields = Fields::definitions($tableKey);
                $same = self::compared($tableKey, $fields)->whereIn('s.id', $sources->pluck('id'))
                    ->whereRaw('(e.values -> s.field_key) = s.value')->pluck('s.id')->flip();
                foreach ($sources as $source) {
                    if (($field = $fields->get($source->field_key)) && $same->has($source->id)) {
                        $presented[$source->id] = self::present($source, $field);
                    }
                }
            }
            krsort($presented);

            return array_values($presented);
        });
    }

    // Runs after a write of these fields.
    public static function prune(string $tableKey, int $entry, array $keys): void
    {
        $stale = DB::table('value_sources')->where('entry_id', $entry)->whereIn('field_key', array_map(strval(...), $keys));
        if ($keys && (clone $stale)->exists()) {
            $stale->whereNotIn('id', self::compared($tableKey, Fields::definitions($tableKey))->where('s.entry_id', $entry)
                ->whereRaw('(e.values -> s.field_key) = s.value')->select('s.id'))->delete();
        }
    }

    public static function set(int $entry, string $key, LibraryFile $file, object $passage, ?string $bot): void
    {
        $tableKey = DB::table('entries')->where('id', $entry)->whereNull('deleted_at')->firstOrFail()->table_key;
        $fields = Fields::definitions($tableKey);
        $field = $fields->get($key);
        abort_unless($field, 404, "Unknown field $key.");
        abort_if($field->kind === 'relation', 422, 'A source belongs to a value, not to a relation.');
        $value = DB::query()->fromSub(EntryStorage::rows($tableKey, $fields)->where('e.id', $entry), 'e')->selectRaw('e.values -> ?::text AS value', [$key])->value('value');
        abort_if($value === null || $value === 'null', 422, "Set a value for $key first.");
        $location = json_decode($passage->location);
        $source = ['entry_id' => $entry, 'field_key' => $key, 'owner' => $file->owner, 'file_id' => $file->id, 'chunk_id' => $passage->id,
            'page' => $passage->page ?? $location->slide ?? null, 'value' => $value, 'bot_name' => $bot, 'created_at' => DB::raw('now()'),
            'quote' => self::quote($passage->text, self::label($field, json_decode($value)))];
        DB::table('value_sources')->upsert([$source], ['entry_id', 'field_key', 'owner']);
    }

    private static function compared(string $tableKey, Collection $fields)
    {
        return DB::table('value_sources as s')->joinSub(EntryStorage::rows($tableKey, $fields), 'e', 'e.id', '=', 's.entry_id');
    }

    private static function present(object $source, object $field): array
    {
        $value = json_decode($source->value);

        return ['id' => $source->id, 'entry_id' => $source->entry_id, 'entry_name' => $source->entry_name, 'table_key' => $source->table_key,
            'field_key' => $source->field_key, 'field_label' => $field->label, 'value' => $value, 'value_label' => self::label($field, $value),
            'file_id' => $source->file_id, 'passage_id' => $source->chunk_id === null ? null : (string) $source->chunk_id, 'page' => $source->page,
            'quote' => $source->quote, 'bot_name' => $source->bot_name, 'created_at' => Carbon::parse($source->created_at)->toJSON()];
    }

    private static function label(object $field, mixed $value): string
    {
        $options = array_column($field->settings->options ?? [], 'label', 'value');

        return implode(', ', array_map(fn ($item) => match (true) {
            is_string($item) => $options[$item] ?? $item, is_bool($item) => $item ? 'true' : 'false', default => (string) $item,
        }, is_array($value) ? $value : [$value]));
    }

    // The passage around the value when it stands there as written, else its beginning.
    private static function quote(string $text, string $value): string
    {
        $at = $value === '' ? false : mb_stripos($text, $value);
        $start = max(0, ($at === false ? 0 : $at) - intdiv(self::QUOTE, 3));
        $end = min(mb_strlen($text), max($start + self::QUOTE, $at === false ? 0 : $at + min(mb_strlen($value), self::QUOTE)));
        $quote = mb_substr($text, $start, $end - $start);
        // Cut at words.
        $quote = $start > 0 ? preg_replace('/^\S*\s+/u', '', $quote) : $quote;
        $quote = $end < mb_strlen($text) ? preg_replace('/\s+\S*$/u', '', $quote) : $quote;

        return trim($quote);
    }
}
