<?php

namespace App\Console\Commands;

use App\FileIndex;
use App\Models\Daemon;
use App\Models\LibraryFile;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class PurgeFiles extends Command
{
    protected $signature = 'vinci:purge-files {workspace}';

    protected $description = 'Purge the private library of a removed workspace';

    public function handle(FileIndex $index): int
    {
        $owner = $this->argument('workspace');
        if (! preg_match('/^[a-z0-9][a-z0-9-]{0,62}$/D', $owner) || $owner === 'template') {
            $this->error('Supply a removed workspace ID.');

            return self::FAILURE;
        }
        DB::transaction(function () use ($owner, $index) {
            DB::statement('SELECT pg_advisory_xact_lock(hashtextextended(?, 1))', [$owner]);
            abort_if(Daemon::query()->where('slug', $owner)->whereNull('removed_at')->exists(), 409, 'Remove the workspace before purging it.');
            // An index job's next write waits for this, then finds the file gone.
            LibraryFile::where('owner', $owner)->orderBy('id')->lockForUpdate()->pluck('id');
            $index->purge($owner);
            LibraryFile::disk()->deleteDirectory($owner);
            LibraryFile::where('owner', $owner)->delete();
        });

        return self::SUCCESS;
    }
}
