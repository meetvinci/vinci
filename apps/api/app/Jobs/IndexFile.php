<?php

namespace App\Jobs;

use App\FileIndex;
use App\Models\LibraryFile;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Throwable;

class IndexFile implements ShouldQueue
{
    use Queueable;

    public $tries = 4;

    public $backoff = [10, 60, 300];

    // Transcribing takes up to 45 minutes. The worker's --timeout and DB_QUEUE_RETRY_AFTER in compose.yaml are longer.
    public $timeout = 7200;

    public $failOnTimeout = true;

    public function __construct(public string $fileId)
    {
        $this->onConnection('database')->onQueue('files');
    }

    public function handle(FileIndex $index): void
    {
        // Restoring a file from the trash queues it again.
        $file = LibraryFile::where('status', 'pending')->whereNull('trashed_at')->find($this->fileId);
        if ($file) {
            $index->prepare($file);
        }
    }

    public function failed(?Throwable $error): void
    {
        LibraryFile::whereKey($this->fileId)->where('status', 'pending')->update(['status' => 'failed']);
    }
}
