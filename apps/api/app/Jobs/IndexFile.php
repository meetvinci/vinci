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

    public function __construct(public string $fileId) {}

    public function handle(FileIndex $index): void
    {
        $file = LibraryFile::find($this->fileId);
        if ($file && $file->status === 'pending') {
            $index->prepare($file);
        }
    }

    public function failed(?Throwable $error): void
    {
        LibraryFile::whereKey($this->fileId)->where('status', 'pending')->update(['status' => 'failed']);
    }
}
