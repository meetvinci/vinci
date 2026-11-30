<?php

namespace App\DaemonStore;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

// The owner's chat preferences per bot: pin, hidden, rank, section, mute, read position, busy mode.
class BotPreferences extends DaemonStore
{
    private const TABLE = 'daemon_bot_preferences';

    private const COLUMNS = ['bot_id', 'is_pinned', 'is_hidden', 'rank', 'section_id', 'is_muted', 'is_fully_muted', 'muted_until', 'read_through_entry_id', 'when_busy', 'updated_at'];

    private const FIELDS = [
        'is_pinned' => ['sometimes', 'boolean'],
        'is_hidden' => ['sometimes', 'boolean'],
        'rank' => ['sometimes', 'nullable', 'integer'],
        'section_id' => ['sometimes', 'nullable', 'uuid'],
        'is_muted' => ['sometimes', 'boolean'],
        'is_fully_muted' => ['sometimes', 'boolean'],
        'muted_until' => ['sometimes', 'nullable', 'integer', 'min:0'],
        'read_through_entry_id' => ['sometimes', 'integer', 'min:0'],
        'when_busy' => ['sometimes', 'nullable', 'string', 'max:64'],
        'updated_at' => DaemonStore::MS,
    ];

    public function index()
    {
        return $this->rows(self::TABLE)->get(self::COLUMNS);
    }

    // Saves the fields sent and keeps the others (a new row starts from the defaults).
    public function update(Request $request, string $bot)
    {
        $values = $request->validate(self::FIELDS);
        $this->found([$bot], $values['section_id'] ?? null);
        $this->save($bot, $values);

        return $this->rows(self::TABLE)->where('bot_id', $bot)->first(self::COLUMNS);
    }

    // Puts these bots in this order, pinned or not, in a section or none (omitted keeps each bot's section), in one
    // transaction: 404 when a bot or the section is not this daemon's.
    public function arrange(Request $request)
    {
        $input = $request->validate([
            'bot_ids' => ['present', 'array', 'max:1000'],
            'bot_ids.*' => ['required', 'uuid', 'distinct'],
            'is_pinned' => ['required', 'boolean'],
            'section_id' => ['sometimes', 'nullable', 'uuid'],
            'updated_at' => DaemonStore::MS,
        ]);
        $this->found($input['bot_ids'], $input['section_id'] ?? null);

        foreach ($input['bot_ids'] as $rank => $bot) {
            $this->save($bot, collect($input)->only(['is_pinned', 'section_id', 'updated_at'])->put('rank', $rank)->all());
        }

        return $this->rows(self::TABLE)->whereIn('bot_id', $input['bot_ids'])->get(self::COLUMNS);
    }

    private function found(array $bots, ?string $section): void
    {
        abort_unless($this->rows(Bots::TABLE)->whereIn('id', $bots)->count() === count($bots), 404);
        abort_unless($section === null || $this->rows(SidebarSections::TABLE)->where('id', $section)->exists(), 404);
    }

    private function save(string $bot, array $values): void
    {
        $updated = $this->rows(self::TABLE)->where('bot_id', $bot)->update($values);

        if ($updated === 0) {
            DB::table(self::TABLE)->insert($this->owned(['bot_id' => $bot, ...$values]));
        }
    }
}
