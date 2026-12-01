<?php

namespace App;

use App\Models\LibraryFile;
use Illuminate\Http\Client\HttpClientException;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class FileSearch extends Controller
{
    public const OPERATIONS = [
        ['search_files', self::class, 'find', '', 'query! tag kind added_after added_before limit', 'Search what your saved files say, by word and by meaning at once. Put words in double quotes to find only passages with exactly those words. Passages with the words come first (closeness words), then by meaning. Each result has the passage_id for set_value_source, its text and where it stands (page, slide, sheet or time_start_ms). A file found by its name or a tag alone has no passage.'],
    ];

    // Where Granite's cosine scores sit: unrelated text still reaches 0.78.
    public const CLOSENESS = ['very_close' => 0.86, 'close' => 0.835, 'less_close' => 0.795];

    private const LESS_CLOSE_SPAN = 0.11;

    private const NEAREST = 3;

    private const WORD_SHARE = 0.05;

    private const LIMIT = 40;

    private const WORD_CANDIDATES = 500;

    private const CONTEXT = ['sheet' => 3, 'text' => 1, 'data' => 1, 'email' => 0];

    // Their first passage names the columns or the sender.
    private const HEADED = ['sheet', 'email'];

    public function search(Request $request): array
    {
        $owner = LibraryFile::owner();
        $input = $request->validate(['query' => ['required', 'string', 'max:1000', 'not_regex:~\x00~'], 'tag' => Files::TAG, 'kind' => [Rule::in(LibraryFile::KINDS)],
            'added_after' => 'date|after:1900-01-01|before:2200-01-01', 'added_before' => 'date|after:1900-01-01|before:2200-01-01', 'limit' => 'integer|min:1|max:'.self::LIMIT]);
        $scope = fn () => LibraryFile::where('files.owner', $owner)->whereNull('files.trashed_at')
            ->when(isset($input['tag']), fn ($q) => $q->whereJsonContains('files.tags', mb_strtolower(trim($input['tag']))))
            ->when(isset($input['kind']), fn ($q) => $q->where('files.kind', $input['kind']))
            ->when(isset($input['added_after']), fn ($q) => $q->where('files.created_at', '>=', Carbon::parse($input['added_after'])->toJSON()))
            ->when(isset($input['added_before']), fn ($q) => $q->where('files.created_at', '<', Carbon::parse($input['added_before'])->toJSON()));
        $states = $scope()->selectRaw('status, count(*) AS count')->groupBy('status')->toBase()->pluck('count', 'status');
        $searched = $states->only(LibraryFile::READABLE)->sum();
        $reading = $states->get('pending', 0);

        $query = \Normalizer::normalize($input['query']) ?: $input['query'];
        [$terms, $exact] = self::terms($query);
        $limit = (int) ($input['limit'] ?? self::LIMIT);
        $hits = $this->hits($owner, $scope, $query, $terms, $exact)->take($limit)->groupBy('file_id');
        $named = $terms ? self::matching($scope(), "files.name || ' ' || files.tags::text", $terms)->orderByDesc('files.created_at')->limit($limit)->pluck('id') : collect();
        // Files with the words, then files with the name, then by meaning.
        $byWords = $hits->filter(fn ($rows) => $rows[0]->closeness === 'words')->keys();
        $order = $byWords->concat($named)->concat($hits->keys())->unique()->values();
        $files = collect(LibraryFile::present($scope()->whereIn('files.id', $order)->get()))->keyBy('id');
        $passages = $this->present($hits->flatten(1), $files);

        return ['files' => $order->filter(fn ($id) => $files->has($id))->map(fn ($id) => ['file' => $files[$id], 'name_match' => $named->contains($id),
            'hits' => $hits->get($id, collect())->map(fn ($hit) => $passages[$hit->id])->values()->all()])->values()->all(),
            'searched' => $searched, 'reading' => $reading, 'unreadable' => $states->sum() - $searched - $reading, 'total' => $states->sum()];
    }

    // The same search without what only a page draws.
    public function find(Request $request): array
    {
        $result = $this->search($request);
        $results = [];
        foreach ($result['files'] as ['file' => $file, 'name_match' => $named, 'hits' => $hits]) {
            $shared = ['file_id' => $file['id'], 'name' => $file['name'], 'kind' => $file['kind'], 'name_match' => $named, 'download_url' => $file['download_url']];
            foreach ($hits ?: [null] as $hit) {
                $location = (array) ($hit['location'] ?? []);
                $results[] = $shared + ['passage_id' => $hit['id'] ?? null, 'closeness' => $hit['closeness'] ?? null, 'text' => $hit['text'] ?? null,
                    'heading' => $hit['heading'] ?? null, 'page' => $hit['page'] ?? null] + array_intersect_key($location, array_flip(['slide', 'sheet', 'row', 'time_start_ms']));
            }
        }

        return ['results' => $results] + array_diff_key($result, ['files' => true]);
    }

    // Quoted phrases, or every word when nothing is quoted.
    private static function terms(string $query): array
    {
        preg_match_all('~"([^"]+)"|[“„]([^“”„]+)[“”]|«([^«»]+)»~u', $query, $quoted, PREG_SET_ORDER);
        $phrases = array_map(fn ($match) => trim(end($match)), $quoted);
        $words = $phrases ?: array_map(fn ($word) => preg_replace('~^[.,;:!?…()\[\]{}"\'“”„«»]+|[.,;:!?…()\[\]{}"\'“”„«»]+$~u', '', $word), preg_split('~\s+~u', $query));
        // A dash or asterisk alone is no word. A sign such as € is.
        $terms = array_values(array_unique(array_filter(array_map(mb_strtolower(...), $words), fn ($word) => preg_match('~[\p{L}\p{N}\p{S}]~u', $word))));

        return [$terms, $phrases !== []];
    }

    // One regular expression for PostgreSQL and PHP: the term where a word starts. Scripts without spaces have no such place.
    private static function pattern(string $term, string $letter): string
    {
        $start = preg_match('~^[\p{L}\p{N}]~u', $term) && ! preg_match('~^[\p{Han}\p{Hiragana}\p{Katakana}\p{Thai}\p{Lao}\p{Khmer}\p{Myanmar}]~u', $term) ? "(?<!$letter)" : '';

        return $start.implode('\s+', array_map(fn ($part) => preg_replace('~[!-/:-@[-`{-\~]~', '\\\\$0', $part), preg_split('~\s+~u', $term, -1, PREG_SPLIT_NO_EMPTY)));
    }

    private static function matching($query, string $column, array $terms)
    {
        foreach ($terms as $term) {
            $query->whereRaw("($column) COLLATE pg_c_utf8 ~* ?", [self::pattern($term, '[[:alnum:]]')]);
        }

        return $query;
    }

    private static function found(string $term, string $text): array
    {
        preg_match_all('~'.self::pattern($term, '[\p{L}\p{N}]').'~iu', $text, $matches, PREG_OFFSET_CAPTURE);

        return array_map(fn ($match) => [$start = mb_strlen(substr($text, 0, $match[1])), $start + mb_strlen($match[0])], $matches[0]);
    }

    private function hits(string $owner, \Closure $scope, string $query, array $terms, bool $exact): Collection
    {
        $chunks = fn () => $scope()->join('file_chunks as c', 'c.file_id', '=', 'files.id')->whereIn('files.status', LibraryFile::READABLE)
            ->select('c.*', 'files.kind as file_kind', 'files.created_at as added')->toBase();
        $words = ! $terms ? collect() : self::matching($chunks(), "concat_ws(E'\\n', c.heading, c.text)", $terms)
            ->orderByDesc('files.created_at')->orderBy('c.file_id')->orderBy('c.ordinal')->limit(self::WORD_CANDIDATES)->get()->keyBy('id');
        $eligible = $scope()->whereIn('status', LibraryFile::READABLE)->pluck('id')->all();
        if (! $eligible || ($exact && $words->isEmpty())) {
            return collect();
        }
        $index = app(FileIndex::class);
        try {
            $vector = $index->queryVector($query);
            $near = $vector && ! $exact ? $index->nearest($owner, $vector, $eligible, self::LIMIT * 2) : [];
            $scores = ($vector && $words->isNotEmpty() ? $index->passageScores($vector, $words->keys()->all()) : []) + $near;
            $least = max(self::CLOSENESS['less_close'], ($near ? max($near) : 0) - self::LESS_CLOSE_SPAN);
            $close = array_filter($near, fn ($score, $id) => $score >= $least && ! $words->has($id), ARRAY_FILTER_USE_BOTH);
            $close = $close || $words->isNotEmpty() ? $close : array_slice($near, 0, self::NEAREST, true);
            $hits = $words->union($chunks()->whereIn('c.id', array_keys($close))->get()->keyBy('id'));
            foreach ($hits as $hit) {
                $hit->words = $words->has($hit->id);
                $hit->score = $scores[$hit->id] ?? 0;
                $hit->closeness = $hit->words ? 'words' : (array_key_first(array_filter(self::CLOSENESS, fn ($least) => $hit->score >= $least)) ?? 'less_close');
                $share = count(array_filter($terms, fn ($term) => self::found($term, $hit->heading."\n".$hit->text))) / max(1, count($terms));
                $hit->rank = [$hit->words && $hit->score >= self::CLOSENESS['close'] ? 0 : ($hit->words ? 1 : 2), -($hit->score + self::WORD_SHARE * $share), $hit->id];
            }
            $hits = $hits->sortBy('rank')->values()->take(self::LIMIT);
            $sentences = $vector && $hits->isNotEmpty() ? $index->sentences($vector, $hits->pluck('id')->all()) : [];
        } catch (HttpClientException $error) {
            report($error);
            abort(503, 'Search is not available right now. Try again in a moment.');
        }
        foreach ($hits as $hit) {
            $ranges = $hit->words ? array_filter(array_map(fn ($term) => self::found($term, $hit->text), array_combine($terms, $terms))) : [];
            // Beside a longer word, "in" or "the" is not worth marking.
            $telling = array_filter($ranges, fn ($term) => ! preg_match('~^\p{Ll}{1,3}$~u', $term), ARRAY_FILTER_USE_KEY);
            $hit->ranges = self::merged(array_merge([], ...array_values($telling ?: $ranges)) ?: [$sentences[$hit->id] ?? [0, mb_strlen($hit->text)]]);
        }

        return $hits;
    }

    private static function merged(array $ranges): array
    {
        sort($ranges);
        $merged = [];
        foreach ($ranges as [$start, $end]) {
            $last = count($merged) - 1;
            if ($last >= 0 && $start <= $merged[$last][1]) {
                $merged[$last][1] = max($merged[$last][1], $end);
            } else {
                $merged[] = [$start, $end];
            }
        }

        return $merged;
    }

    private function present(Collection $hits, Collection $files): array
    {
        $sources = collect($hits->isEmpty() ? [] : ValueSources::current(fn ($q) => $q->whereIn('s.chunk_id', $hits->pluck('id'))))->groupBy('passage_id');
        $around = $this->around($hits);

        return $hits->keyBy('id')->map(fn ($hit) => Files::passage($hit) + ['closeness' => $hit->closeness, 'score' => round($hit->score, 4), 'ranges' => $hit->ranges,
            'marks' => self::marks(json_decode($hit->boxes), $hit->ranges), 'context' => self::context($hit, $around),
            'value_source' => $sources->get($hit->id)[0] ?? null])->all();
    }

    // One box per line of each range.
    public static function marks(array $boxes, array $ranges): array
    {
        $marks = [];
        foreach ($ranges as [$start, $end]) {
            $line = null;
            foreach ($boxes as [$from, $to, $page, $x, $y, $w, $h]) {
                if ($from >= $end || $to <= $start) {
                    continue;
                }
                if ($line && $line['page'] === $page && abs($y + $h / 2 - $line['y'] - $line['h'] / 2) < max($h, $line['h']) / 2 && $x >= $line['x']) {
                    $right = max($line['x'] + $line['w'], $x + $w);
                    $bottom = max($line['y'] + $line['h'], $y + $h);
                    $line['y'] = min($line['y'], $y);
                    $line['w'] = $right - $line['x'];
                    $line['h'] = $bottom - $line['y'];
                } else {
                    $marks[] = ['page' => $page, 'x' => $x, 'y' => $y, 'w' => $w, 'h' => $h];
                    unset($line);
                    $line = &$marks[count($marks) - 1];
                }
            }
            unset($line);
        }

        return array_map(fn ($mark) => array_map(fn ($value) => is_float($value) ? round($value, 5) : $value, $mark), $marks);
    }

    // The passages next to each hit, and the first of its sheet or email, by file and ordinal.
    private function around(Collection $hits): Collection
    {
        $hits = $hits->filter(fn ($hit) => isset(self::CONTEXT[$hit->file_kind]));
        if ($hits->isEmpty()) {
            return collect();
        }
        $columns = ['id', 'file_id', 'ordinal', 'text', 'heading', 'page', 'location'];
        $near = DB::table('file_chunks')->select($columns)->where(function ($query) use ($hits) {
            foreach ($hits as $hit) {
                $span = self::CONTEXT[$hit->file_kind];
                $query->orWhere(fn ($q) => $q->where('file_id', $hit->file_id)->whereBetween('ordinal', [$hit->ordinal - $span, $hit->ordinal + $span]));
            }
        });
        $heads = DB::table('file_chunks')->select($columns)->distinct('file_id', DB::raw("location->>'sheet'"))
            ->whereIn('file_id', $hits->whereIn('file_kind', self::HEADED)->pluck('file_id')->unique())->orderBy('file_id')->orderByRaw("location->>'sheet'")->orderBy('ordinal');

        return $near->get()->concat($heads->get())->unique('id')->sortBy('ordinal')->groupBy('file_id');
    }

    private static function context(object $hit, Collection $around): array
    {
        $span = self::CONTEXT[$hit->file_kind] ?? null;
        $sheet = fn ($row) => json_decode($row->location)->sheet ?? null;
        $rows = $span === null ? collect() : $around->get($hit->file_id, collect())->filter(fn ($row) => $sheet($row) === $sheet($hit));
        $head = in_array($hit->file_kind, self::HEADED, true) ? $rows->first()?->id : null;

        return $rows->filter(fn ($row) => $row->id !== $hit->id && ($row->id === $head || abs($row->ordinal - $hit->ordinal) <= $span))
            ->map(Files::passage(...))->values()->all();
    }
}
