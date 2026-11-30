<?php

namespace App\DaemonStore;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

// A bot's telemetry: the daemon sends settled spans and metric intervals in batches and reads traces back as its
// recorder would answer them (chord's SQLite store: a trace starts at its earliest span, newest first, with an
// opaque cursor). JSON columns go out as text, so the daemon gets attribute names exactly as they were recorded.
class Telemetry extends DaemonStore
{
    private const SPANS = 'daemon_telemetry_spans';

    private const METRICS = 'daemon_telemetry_metrics';

    private const SPAN_COLUMNS = 'span_id AS id, trace_id, parent_id, name, started_ms, ended_ms, attributes::text AS attributes, events::text AS events, links::text AS links, status::text AS status';

    private const JSON = ['required', 'string', 'json', 'max:1048576'];

    // 404 when the bot is gone: its spans are no longer wanted.
    public function store(Request $request, string $bot)
    {
        $input = $request->validate([
            'spans' => ['present', 'array', 'max:2000'],
            'spans.*.id' => ['required', 'string', 'max:200'],
            'spans.*.trace_id' => ['required', 'string', 'max:200'],
            'spans.*.parent_id' => ['present', 'nullable', 'string', 'max:200'],
            'spans.*.name' => ['present', 'nullable', 'string', 'max:1000'],
            'spans.*.started_ms' => ['required', 'numeric'],
            'spans.*.ended_ms' => ['required', 'numeric'],
            'spans.*.attributes' => self::JSON,
            'spans.*.events' => self::JSON,
            'spans.*.links' => self::JSON,
            'spans.*.status' => self::JSON,
            // The recorder that aggregated these intervals: it sends each interval once, so a resend is a duplicate.
            'scope' => ['required', 'uuid'],
            'metrics' => ['present', 'array', 'max:2000'],
            'metrics.*.interval_ms' => ['required', 'integer'],
            'metrics.*.series_key' => ['required', 'string', 'max:4096'],
            'metrics.*.name' => ['required', 'string', 'max:1000'],
            'metrics.*.kind' => ['required', 'in:counter,upDownCounter,histogram'],
            'metrics.*.unit' => ['present', 'nullable', 'string', 'max:100'],
            'metrics.*.attributes' => self::JSON,
            'metrics.*.count' => ['required', 'integer', 'min:0'],
            'metrics.*.sum' => ['required', 'numeric'],
            'metrics.*.min' => ['required', 'numeric'],
            'metrics.*.max' => ['required', 'numeric'],
        ]);
        abort_unless($this->rows(Bots::TABLE)->where('id', $bot)->exists(), 404);

        DB::table(self::SPANS)->insertOrIgnore(array_map(fn (array $span) => $this->owned([
            'id' => (string) Str::uuid7(),
            'bot_id' => $bot,
            'span_id' => $span['id'],
            ...array_map(self::exact(...), collect($span)->except('id')->all()),
        ]), $input['spans']));

        DB::table(self::METRICS)->insertOrIgnore(array_map(fn (array $metric) => $this->owned([
            'id' => (string) Str::uuid7(),
            'bot_id' => $bot,
            'scope' => $input['scope'],
            ...array_map(self::exact(...), $metric),
        ]), $input['metrics']));

        return response()->noContent();
    }

    public function trace(Request $request, string $bot)
    {
        $traceId = $request->validate(['trace_id' => ['required', 'string', 'max:200']])['trace_id'];

        return ['spans' => $this->spans($bot, [$traceId])];
    }

    public function traces(Request $request, string $bot)
    {
        $query = $request->validate([
            'name' => ['sometimes', 'string', 'max:1000'],
            'attributes' => ['sometimes', 'string', 'json', 'max:65536'],
            'errors' => ['sometimes', 'boolean'],
            'start_min' => ['sometimes', 'numeric'],
            'start_max' => ['sometimes', 'numeric'],
            'limit' => ['sometimes', 'integer', 'min:1', 'max:1000'],
            'cursor' => ['sometimes', 'string', 'json', 'max:1000'],
        ]);
        $limit = $query['limit'] ?? 20;
        [$scope, $params] = $this->scope($bot);
        $conditions = [];

        if (isset($query['name'])) {
            $conditions[] = '(SELECT name FROM spans earliest WHERE earliest.trace_id = heads.trace_id ORDER BY started_ms, span_id COLLATE "C" LIMIT 1) = ?';
            $params[] = $query['name'];
        }
        if (isset($query['start_min'])) {
            $conditions[] = 'started_ms >= ?';
            $params[] = self::exact($query['start_min']);
        }
        if (isset($query['start_max'])) {
            $conditions[] = 'started_ms <= ?';
            $params[] = self::exact($query['start_max']);
        }
        if ($query['errors'] ?? false) {
            $conditions[] = "EXISTS (SELECT 1 FROM spans failed WHERE failed.trace_id = heads.trace_id AND failed.status->>'status' = 'error')";
        }
        if (isset($query['attributes'])) {
            // Containment compares JSON values, so true never matches 1, as in the recorder's own store.
            $conditions[] = 'EXISTS (SELECT 1 FROM spans candidate WHERE candidate.trace_id = heads.trace_id AND candidate.attributes @> ?::jsonb)';
            $params[] = $query['attributes'];
        }
        if (isset($query['cursor'])) {
            [$startedMs, $traceId] = array_pad((array) json_decode($query['cursor'], true), 2, null);
            abort_unless(is_numeric($startedMs) && is_string($traceId), 422);
            $conditions[] = '(started_ms < ? OR (started_ms = ? AND trace_id COLLATE "C" > ?))';
            array_push($params, self::exact($startedMs), self::exact($startedMs), $traceId);
        }

        $where = $conditions === [] ? 'TRUE' : implode(' AND ', $conditions);
        $heads = DB::select("WITH spans AS ({$scope}), heads AS (SELECT trace_id, min(started_ms) AS started_ms FROM spans GROUP BY trace_id)
            SELECT trace_id, started_ms FROM heads WHERE {$where} ORDER BY started_ms DESC, trace_id COLLATE \"C\" LIMIT ?", [...$params, $limit + 1]);
        $more = count($heads) > $limit;
        $heads = array_slice($heads, 0, $limit);
        $spans = collect($this->spans($bot, array_column($heads, 'trace_id')))->groupBy('trace_id');
        $last = end($heads);

        return [
            'traces' => array_map(fn ($head) => ['trace_id' => $head->trace_id, 'spans' => $spans->get($head->trace_id, collect())->values()], $heads),
            'cursor' => $more ? json_encode([$last->started_ms, $last->trace_id]) : null,
        ];
    }

    public function metrics(Request $request, string $bot)
    {
        $query = $request->validate([
            'name' => ['required', 'string', 'max:1000'],
            'attributes' => ['sometimes', 'string', 'json', 'max:65536'],
            'start_min' => ['sometimes', 'numeric'],
            'start_max' => ['sometimes', 'numeric'],
        ]);

        // Each recorder's intervals added up, as one recorder's store would hold them.
        return $this->rows(self::METRICS)->where('bot_id', $bot)->where('name', $query['name'])
            ->when(isset($query['start_min']), fn ($rows) => $rows->where('interval_ms', '>=', $query['start_min']))
            ->when(isset($query['start_max']), fn ($rows) => $rows->where('interval_ms', '<=', $query['start_max']))
            ->when(isset($query['attributes']), fn ($rows) => $rows->whereRaw('attributes @> ?::jsonb', [$query['attributes']]))
            ->groupBy('interval_ms', 'series_key', 'name', 'kind', 'unit', DB::raw('attributes::text'))
            ->orderBy('interval_ms')->orderByRaw('series_key COLLATE "C"')
            ->get(['interval_ms', 'name', 'kind', 'unit', DB::raw('attributes::text AS attributes'), DB::raw('sum(count)::bigint AS count'),
                DB::raw('sum(sum) AS sum'), DB::raw('min(min) AS min'), DB::raw('max(max) AS max')]);
    }

    // What clearing a bot's history removes.
    public function destroy(string $bot)
    {
        $this->rows(self::SPANS)->where('bot_id', $bot)->delete();
        $this->rows(self::METRICS)->where('bot_id', $bot)->delete();

        return response()->noContent();
    }

    private function spans(string $bot, array $traceIds): array
    {
        if ($traceIds === []) {
            return [];
        }

        [$scope, $params] = $this->scope($bot);

        $placeholders = implode(', ', array_fill(0, count($traceIds), '?'));

        return DB::select('SELECT '.self::SPAN_COLUMNS." FROM ({$scope}) spans WHERE trace_id IN ({$placeholders}) ORDER BY started_ms, span_id COLLATE \"C\"",
            [...$params, ...$traceIds]);
    }

    // A float bound as is goes through PHP's 14-digit string cast; json_encode keeps every digit.
    private static function exact(mixed $value): mixed
    {
        return is_float($value) ? json_encode($value) : $value;
    }

    /** @return array{string, array<int, string>} */
    private function scope(string $bot): array
    {
        return ['SELECT * FROM daemon_telemetry_spans WHERE daemon_id = ? AND bot_id = ?', [$this->daemon()->id, $bot]];
    }
}
