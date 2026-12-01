<?php

namespace App;

use ArrayObject;
use Illuminate\Database\RecordNotFoundException;
use Illuminate\Database\RecordsNotFoundException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

class Batches extends DataController
{
    private const BYTES = 1048576;

    public function read(Request $request): array
    {
        $results = [];
        $size = 0;
        foreach ($this->operations($request, true) as [$definition, $op]) {
            try {
                $item = ['ref' => $op->ref, 'data' => DataOperations::run($definition, $op->args)];
            } catch (ValidationException|HttpExceptionInterface|RecordNotFoundException $error) {
                $item = ['ref' => $op->ref, 'error' => self::message($error)];
            }
            $size += strlen(json_encode($item, JSON_THROW_ON_ERROR)) + 1;
            abort_if($size + 16 > self::BYTES, 413, 'Batch result exceeds 1 MiB. Request fewer reads.');
            $results[] = $item;
        }

        return ['results' => $results];
    }

    public function write(Request $request): array
    {
        $ops = $this->operations($request, false);
        $key = $request->validate(['idempotency_key' => 'required|string|max:128'])['idempotency_key'];
        $digest = hash('sha256', json_encode(array_column($ops, 1), JSON_THROW_ON_ERROR | JSON_PRESERVE_ZERO_FRACTION));
        $owner = $request->user()->getAuthIdentifier();
        DB::table('batch_receipts')->where('expires_at', '<=', now())->delete();
        $receipt = DB::table('batch_receipts')->where(['user_id' => $owner, 'key' => $key])->first();
        if ($receipt) {
            abort_unless(hash_equals($receipt->digest, $digest), 409, 'This idempotency key belongs to another payload.');

            return ['results' => json_decode($receipt->result, flags: JSON_THROW_ON_ERROR)];
        }

        $results = [];
        $ids = [];
        $affected = new ArrayObject;
        request()->attributes->set('batch_relation_checks', $affected);
        try {
            // Allocate all entry IDs before applying links, including links between new required peers.
            foreach (['schema', 'entry', 'links'] as $phase) {
                foreach ($ops as $index => [$definition, $op]) {
                    $where = "operations.$index ($op->ref)";
                    $args = clone $op->args;
                    $producer = in_array($op->op, ['create_entry', 'upsert_entry'], true);
                    $schema = in_array($definition[1], [Tables::class, Fields::class], true);
                    if ($phase === 'schema' && ! $schema || $phase === 'entry' && ! $producer || $phase === 'links' && $schema) {
                        continue;
                    }
                    request()->attributes->set('batch_operation', $where);
                    if ($phase === 'entry') {
                        unset($args->related);
                    } elseif ($phase === 'links') {
                        if ($producer) {
                            if (! isset($op->args->related)) {
                                continue;
                            }
                            $definition = $this->catalog()['update_entry'];
                            $args = (object) ['entry_id' => $ids[$op->ref], 'related' => $args->related];
                        }
                        foreach (['entry_id', 'from_entry_id', 'to_entry_id'] as $keyName) {
                            if (isset($args->$keyName)) {
                                $args->$keyName = $this->resolve($args->$keyName, $ids, "args.$keyName");
                            }
                        }
                        if (isset($args->related) && is_object($args->related)) {
                            $args->related = clone $args->related;
                            foreach ($args->related as $field => $value) {
                                $path = "args.related.$field";
                                $args->related->$field = is_array($value)
                                    ? array_map(fn ($id) => $this->resolve($id, $ids, $path), $value)
                                    : $this->resolve($value, $ids, $path);
                            }
                        }
                    }
                    $result = DataOperations::run($definition, $args);
                    if ($producer && $phase === 'links') {
                        continue;
                    }
                    $row = $op->op === 'upsert_entry' ? $result['entry'] : $result;
                    $item = ['ref' => $op->ref, 'op' => $op->op];
                    if (is_object($row) && isset($row->id)) {
                        $item['id'] = $row->id;
                    }
                    if ($producer) {
                        $ids[$op->ref] = $item['id'];
                    }
                    if ($op->op === 'upsert_entry') {
                        $item['outcome'] = $result['outcome'];
                    }
                    $results[$index] = $item;
                }
            }
            request()->attributes->remove('batch_relation_checks');
            foreach ($affected as $id => $context) {
                $where = $context;
                RelationValues::checkEntries([$id]);
            }
        } catch (ValidationException|HttpExceptionInterface|RecordNotFoundException $error) {
            abort($error instanceof HttpExceptionInterface ? $error->getStatusCode() : 422, "$where: ".self::message($error));
        } finally {
            request()->attributes->remove('batch_relation_checks');
            request()->attributes->remove('batch_operation');
        }
        ksort($results);
        $results = array_values($results);
        DB::table('batch_receipts')->insert(['user_id' => $owner, 'key' => $key, 'digest' => $digest,
            'result' => json_encode($results, JSON_THROW_ON_ERROR), 'expires_at' => now()->addDay()]);

        return ['results' => $results];
    }

    private function catalog(): array
    {
        return array_column(DataOperations::CATALOG, null, 0);
    }

    private function operations(Request $request, bool $read): array
    {
        abort_if(strlen($request->getContent()) > self::BYTES, 413, 'Batch exceeds 1 MiB.');
        $ops = json_decode($request->getContent())->operations ?? null;
        abort_unless(is_array($ops) && count($ops) >= 1 && count($ops) <= 100, 422, 'Supply 1 to 100 operations.');
        $catalog = $this->catalog();
        $items = [];
        $refs = [];
        foreach ($ops as $i => $op) {
            abort_unless(is_object($op) && ! array_diff(array_keys((array) $op), ['op', 'ref', 'args']), 422, "Invalid operations.$i. Supply op, ref and args.");
            $name = $op->op ?? null;
            abort_unless(is_string($name) && isset($catalog[$name]) && $catalog[$name][1] !== self::class
                && DataOperations::readOnly($name) === $read, 422, "Invalid operations.$i.op for this batch.");
            abort_unless(is_string($op->ref ?? null) && preg_match('/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/D', $op->ref)
                && ! isset($refs[$op->ref]), 422, "Supply a unique operations.$i.ref.");
            $refs[$op->ref] = true;
            abort_unless(is_object($op->args ?? null), 422, "Supply an object for operations.$i.args.");
            $items[] = [$catalog[$name], $op];
        }

        return $items;
    }

    private function resolve(mixed $value, array $ids, string $path): mixed
    {
        if (! is_object($value)) {
            return $value;
        }
        abort_unless(count((array) $value) === 1 && is_string($value->ref ?? null) && isset($ids[$value->ref]),
            422, "Unknown entry reference at $path.");

        return $ids[$value->ref];
    }

    public static function message(\Throwable $error): string
    {
        return match (true) {
            $error instanceof ValidationException => json_encode($error->errors(), JSON_THROW_ON_ERROR),
            $error instanceof RecordsNotFoundException => 'Requested item not found.',
            default => $error->getMessage() ?: 'Request failed.',
        };
    }
}
