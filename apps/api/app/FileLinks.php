<?php

namespace App;

use App\Models\LibraryFile;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class FileLinks extends DataController
{
    public const OPERATIONS = [
        ['link_file', self::class, 'link', 'file_id entry_id', '', 'Record that one of your saved files belongs to a data model entry, such as a signed contract on its client. The file then shows the entry and the entry shows the file.'],
        ['unlink_file', self::class, 'unlink', 'file_id entry_id', '', 'Remove the link between a saved file and an entry. Both stay.'],
        ['set_value_source', self::class, 'setSource', 'entry_id field_key', 'file_id! passage_id! source', 'Record which passage of a saved file an entry value came from. Write the value with update_entry first, then call this with the passage_id from search_files. Replaces the value’s earlier source. A source ends when its value changes. Relation fields have none.'],
    ];

    public function link(string $file, string $entry)
    {
        [$file, $entry] = [$this->file($file), $this->entry($entry)];
        DB::table('file_entries')->insertOrIgnore(['file_id' => $file->id, 'entry_id' => $entry->id]);

        return response()->noContent();
    }

    public function unlink(string $file, string $entry)
    {
        DB::table('file_entries')->where(['file_id' => $this->file($file)->id, 'entry_id' => $this->entry($entry)->id])->delete();

        return response()->noContent();
    }

    public function index(string $entry): array
    {
        $entry = $this->entry($entry);
        $files = LibraryFile::active()->join('file_entries as l', 'l.file_id', '=', 'files.id')->where('l.entry_id', $entry->id)
            ->orderByDesc('l.created_at')->orderBy('files.id')->get('files.*');

        return ['files' => LibraryFile::present($files), 'value_sources' => ValueSources::current(fn ($q) => $q->where('s.entry_id', $entry->id))];
    }

    public function setSource(Request $request, string $entry, string $field): array
    {
        $input = $request->validate(['file_id' => ['required', 'uuid'], 'passage_id' => ['required', 'regex:/^[0-9]{1,18}$/D'], ...Files::sourceRules()]);
        $file = $this->file($input['file_id']);
        $passage = DB::table('file_chunks')->where(['id' => $input['passage_id'], 'file_id' => $file->id])->firstOrFail();
        ValueSources::set($this->entry($entry)->id, $field, $file, $passage, Files::source($input)['bot_name'] ?? null);

        return ValueSources::current(fn ($q) => $q->where(['s.entry_id' => $entry, 's.field_key' => $field]))[0];
    }

    public function unsetSource(string $entry, string $field)
    {
        $entry = $this->entry($entry);
        DB::table('value_sources')->where(['entry_id' => $entry->id, 'field_key' => $field, 'owner' => LibraryFile::owner()])->delete();

        return response()->noContent();
    }

    private function file(string $id): LibraryFile
    {
        return LibraryFile::active()->lock('for key share')->findOrFail($id);
    }

    private function entry(string $id): object
    {
        return DB::table('entries')->where('id', $id)->whereNull('deleted_at')->firstOrFail();
    }
}
