<?php

namespace App;

use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

class RelationValues
{
    public static function ends(object $field): array
    {
        return $field->settings->direction === 'outgoing'
            ? ['from_entry_id', 'to_entry_id'] : ['to_entry_id', 'from_entry_id'];
    }

    public static function links(int $id, object $field): Builder
    {
        [$own, $other] = self::ends($field);

        return DB::table('relations as r')->join('entries as target', 'target.id', '=', "r.$other")
            ->where("r.$own", $id)->where('r.label', $field->settings->label);
    }

    public static function check(int $id, object $field): void
    {
        $links = self::links($id, $field);
        abort_if((clone $links)->where('target.table_key', '!=', $field->settings->target_table_key)->exists(),
            422, "Incorrect target table for {$field->field_key}.");
        $count = $links->count();
        abort_if((! $field->settings->many && $count > 1) || ($field->required && $count === 0),
            422, "Incorrect number of links for {$field->field_key}.");
    }

    public static function checkEntries(array $ids): void
    {
        $deferred = request()->attributes->get('batch_relation_checks');
        if ($deferred !== null) {
            foreach ($ids as $id) {
                $deferred[$id] = request()->attributes->get('batch_operation');
            }

            return;
        }
        foreach (DB::table('entries')->whereIntegerInRaw('id', array_unique($ids))->get() as $entry) {
            foreach (Fields::definitions($entry->table_key)->where('kind', 'relation') as $field) {
                self::check($entry->id, $field);
            }
        }
    }

    public static function replace(int $id, object $field, mixed $value): array
    {
        $ids = $field->settings->many ? ($value ?? []) : ($value === null ? [] : [$value]);
        abort_unless(is_array($ids) && array_is_list($ids) && collect($ids)->every(fn ($v) => is_int($v) && $v > 0)
            && count(array_unique($ids)) === count($ids), 422, "Invalid entry IDs for {$field->field_key}.");
        abort_unless(DB::table('entries')->whereNull('deleted_at')->where('table_key', $field->settings->target_table_key)
            ->whereIntegerInRaw('id', $ids)->count() === count($ids), 422, "Unknown target for {$field->field_key}.");
        [$own, $other] = self::ends($field);
        $links = DB::table('relations')->where($own, $id)->where('label', $field->settings->label);
        $removed = (clone $links)->whereIntegerNotInRaw($other, $ids);
        $previous = $removed->pluck($other)->all();
        $removed->delete();
        foreach ($ids as $target) {
            DB::table('relations')->insertOrIgnore([$own => $id, $other => $target, 'label' => $field->settings->label]);
        }

        return array_merge($previous, $ids);
    }

    public static function visible(): Builder
    {
        return DB::table('relations as r')->join('entries as f', 'f.id', '=', 'r.from_entry_id')
            ->join('entries as t', 't.id', '=', 'r.to_entry_id')->whereNull('f.deleted_at')->whereNull('t.deleted_at')->select('r.*');
    }

    public static function touching(Builder $query, int $id, ?string $direction): void
    {
        $query->where(function ($ends) use ($direction, $id) {
            if ($direction !== 'incoming') {
                $ends->where('r.from_entry_id', $id);
            }
            if ($direction !== 'outgoing') {
                $ends->orWhere('r.to_entry_id', $id);
            }
        });
    }
}
