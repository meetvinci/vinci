<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class ResumeIndexing extends Command
{
    protected $signature = 'vinci:resume-indexing';

    protected $description = 'Hand back the files a stopped indexing worker was reading';

    public function handle(): int
    {
        DB::table('jobs')->where('queue', 'files')->update(['reserved_at' => null]);

        return self::SUCCESS;
    }
}
