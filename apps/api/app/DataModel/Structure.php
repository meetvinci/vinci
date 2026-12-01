<?php

namespace App\DataModel;

use Closure;
use Illuminate\Database\QueryException;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Support\Facades\DB;

// Every read and change of the data model's structure, under one PostgreSQL advisory lock: a change holds it alone and
// writes its DDL and metadata rows in one transaction, so a failure leaves neither a column without its row nor a row
// without its column; reads share it. A change the existing entries or other database objects refuse is a 409.
class Structure
{
    private const LOCK = 'vinci.data_model';

    // What PostgreSQL refused, for the SQLSTATE codes a structure change can meet when the request itself was valid.
    private const REFUSALS = [
        '23505' => 'Existing entries have duplicate values in this field.',
        '23502' => 'Existing entries have no value in this field.',
        '22001' => 'Existing entries have longer values than this field allows.',
        '2BP01' => 'Other database objects depend on this table or field.',
        '42P07' => 'The name is already in use in the database.',
        '42701' => 'The name is already in use in the database.',
    ];

    public function __construct(private readonly SchemaReader $reader) {}

    /**
     * @template T
     *
     * @param  Closure(Overview): T  $read
     * @return T
     */
    public function read(Closure $read): mixed
    {
        return DB::transaction(function () use ($read) {
            DB::select('SELECT pg_advisory_xact_lock_shared(hashtextextended(?, 0))', [self::LOCK]);

            return $read($this->reader->overview());
        });
    }

    // Runs the change on the overview as it stands under the lock, and returns the overview after it.
    public function change(Closure $change): Overview
    {
        try {
            return DB::transaction(function () use ($change) {
                DB::select('SELECT pg_advisory_xact_lock(hashtextextended(?, 0))', [self::LOCK]);
                $this->reader->forget();
                try {
                    $change($this->reader->overview());
                } finally {
                    $this->reader->forget();
                }

                return $this->reader->overview();
            });
        } catch (QueryException $error) {
            $message = self::REFUSALS[$error->getCode()] ?? throw $error;
            self::conflict($message);
        }
    }

    public static function conflict(string $message, array $details = []): never
    {
        throw new HttpResponseException(response()->json(['message' => $message, ...$details], 409));
    }
}
