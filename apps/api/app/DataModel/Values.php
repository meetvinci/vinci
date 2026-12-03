<?php

namespace App\DataModel;

use DateTimeImmutable;
use DateTimeZone;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

// An entry's values: each checked against its field's type before it reaches SQL, and each read back in one format
// per type. A value from a query string (a filter, a key in a path) may also be a number or yes/no written as text.
final class Values
{
    private const INTEGER_RANGES = ['smallint' => [-32768, 32767], 'integer' => [-2147483648, 2147483647], 'bigint' => [PHP_INT_MIN, PHP_INT_MAX]];

    private const DATE = '/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,6}))?)?(Z|[+-]\d{2}(?::?\d{2})?)?)?$/D';

    private const TIME = '/^(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,6}))?)?$/D';

    // A decimal's widest precision that a JSON number (a double) holds exactly.
    private const EXACT_DIGITS = 15;

    // The value to bind for a field, or a 422 on `$path` that says what the field takes.
    public static function check(Field $field, mixed $value, string $path, bool $fromQuery = false): mixed
    {
        if ($value === null) {
            return ($field->schema['is_nullable'] ?? true) ? null : self::refuse($path, 'This field is required: it cannot be empty.');
        }
        $checked = match ($field->type) {
            'string', 'text' => self::text($field, $fromQuery && (is_int($value) || is_float($value)) ? (string) $value : $value),
            'integer', 'bigInteger' => self::integer($field, $value),
            'decimal', 'float' => self::number($field, $value),
            // As text: Laravel binds a PHP boolean as 1 or 0.
            'boolean' => match (self::boolean($value, $fromQuery)) {
                true => 'true',
                false => 'false',
                null => null,
            },
            'date' => self::date($value, 'date'),
            'dateTime' => self::date($value, 'dateTime'),
            'timestamp' => self::date($value, 'timestamp'),
            'time' => self::time($value),
            'json' => json_encode($value, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            'uuid' => is_string($value) && Str::isUuid($value) ? strtolower($value) : null,
            default => self::refuse($path, 'The API cannot write a field of this type.'),
        };

        return $checked ?? self::refuse($path, self::expected($field));
    }

    // A key from a path or a list of keys, as the primary key's type takes it; null when it cannot be one.
    public static function key(Table $table, mixed $key): mixed
    {
        if (! is_int($key) && ! is_string($key)) {
            return null;
        }
        try {
            return self::check($table->field($table->primaryKey), $key, 'key', true);
        } catch (ValidationException) {
            return null;
        }
    }

    // A value as an answer carries it.
    public static function output(Field $field, mixed $value): mixed
    {
        if ($value === null) {
            return null;
        }

        return match ($field->type) {
            'integer', 'bigInteger' => (int) $value,
            'decimal' => ($field->schema['numeric_precision'] ?? PHP_INT_MAX) <= self::EXACT_DIGITS ? (float) $value : (string) $value,
            'float' => (float) $value,
            'boolean' => is_bool($value) ? $value : in_array($value, ['t', 'true', '1', 1], true),
            'json' => is_string($value) && json_validate($value) ? json_decode($value) : $value,
            'date' => substr((string) $value, 0, 10),
            'dateTime' => preg_match('/^\d{4}-/', (string) $value) ? str_replace(' ', 'T', substr((string) $value, 0, 19)) : $value,
            'timestamp' => preg_match('/^\d{4}-/', (string) $value)
                ? (new DateTimeImmutable((string) $value))->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d\TH:i:s.v\Z') : $value,
            'time' => substr((string) $value, 0, 8),
            default => is_string($value) ? $value : (string) $value,
        };
    }

    public static function refuse(string $path, string $message): never
    {
        throw ValidationException::withMessages([$path => $message]);
    }

    private static function expected(Field $field): string
    {
        return match ($field->type) {
            'string' => 'Send text'.(isset($field->schema['max_length']) ? " of at most {$field->schema['max_length']} characters." : '.'),
            'text' => 'Send text.',
            'integer', 'bigInteger' => 'Send a whole number between '.implode(' and ', self::INTEGER_RANGES[$field->schema['data_type']] ?? self::INTEGER_RANGES['bigint']).'.',
            'decimal' => 'Send a number'.(isset($field->schema['numeric_precision'])
                ? ' with at most '.($field->schema['numeric_precision'] - $field->schema['numeric_scale']).' digits before the decimal point.' : '.'),
            'float' => 'Send a number.',
            'boolean' => 'Send true or false.',
            'date' => 'Send a date as YYYY-MM-DD.',
            'dateTime' => 'Send a date and time as YYYY-MM-DDTHH:mm:ss, without a time zone.',
            'timestamp' => 'Send a date and time as ISO 8601, such as 2026-12-01T09:30:00Z; without a zone it is read as UTC.',
            'time' => 'Send a time as HH:mm:ss.',
            'uuid' => 'Send a UUID.',
        };
    }

    private static function text(Field $field, mixed $value): ?string
    {
        $max = $field->schema['max_length'] ?? null;

        return is_string($value) && mb_check_encoding($value, 'UTF-8') && ($max === null || mb_strlen($value) <= $max) && ! str_contains($value, "\0") ? $value : null;
    }

    private static function integer(Field $field, mixed $value): ?int
    {
        if (is_string($value) && preg_match('/^-?\d{1,19}$/D', $value)) {
            $number = filter_var($value, FILTER_VALIDATE_INT);
            $value = $number === false ? null : $number;
        } elseif (is_float($value) && floor($value) === $value && abs($value) < 2 ** 53) {
            $value = (int) $value;
        }
        [$min, $max] = self::INTEGER_RANGES[$field->schema['data_type']] ?? self::INTEGER_RANGES['bigint'];

        return is_int($value) && $value >= $min && $value <= $max ? $value : null;
    }

    // A number, or a number written as text; a decimal must fit its column's digits before the point.
    private static function number(Field $field, mixed $value): ?string
    {
        if (is_int($value)) {
            $value = (string) $value;
        } elseif (is_float($value) && is_finite($value)) {
            $value = rtrim(rtrim(sprintf('%.15F', $value), '0'), '.');
        }
        if (! is_string($value) || ! preg_match('/^-?(\d+)(\.\d+)?$/D', $value, $match)) {
            return null;
        }
        $precision = $field->type === 'decimal' ? $field->schema['numeric_precision'] ?? null : null;
        if ($precision !== null && strlen(ltrim($match[1], '0')) > $precision - $field->schema['numeric_scale']) {
            return null;
        }

        return $value;
    }

    private static function boolean(mixed $value, bool $fromQuery): ?bool
    {
        return match (true) {
            is_bool($value) => $value,
            $fromQuery && in_array($value, ['true', '1', 1], true) => true,
            $fromQuery && in_array($value, ['false', '0', 0], true) => false,
            default => null,
        };
    }

    // ISO 8601: a date, a date and time without a zone, or a moment in time (a zone, or UTC without one).
    private static function date(mixed $value, string $type): ?string
    {
        if (! is_string($value) || ! preg_match(self::DATE, $value, $match) || ! checkdate((int) $match[2], (int) $match[3], (int) $match[1])) {
            return null;
        }
        [$hour, $minute, $second, $fraction, $zone] = [$match[4] ?? '00', $match[5] ?? '00', ($match[6] ?? '') ?: '00', $match[7] ?? '', $match[8] ?? ''];
        if ($hour > 23 || $minute > 59 || $second > 59 || ($type === 'date' && isset($match[4])) || ($type === 'dateTime' && $zone !== '')) {
            return null;
        }
        $local = "$match[1]-$match[2]-$match[3] $hour:$minute:$second.".str_pad($fraction, 6, '0');

        return match ($type) {
            'date' => "$match[1]-$match[2]-$match[3]",
            'dateTime' => $local,
            'timestamp' => (new DateTimeImmutable($local.($zone === '' ? 'Z' : $zone)))->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d H:i:s.uP'),
        };
    }

    private static function time(mixed $value): ?string
    {
        if (! is_string($value) || ! preg_match(self::TIME, $value, $match) || $match[1] > 23 || $match[2] > 59 || ($match[3] ?? 0) > 59) {
            return null;
        }

        return "$match[1]:$match[2]:".(($match[3] ?? '') ?: '00').(isset($match[4]) ? ".$match[4]" : '');
    }
}
