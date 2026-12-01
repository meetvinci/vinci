<?php

namespace App\Mcp;

use App\Files;
use App\FileSearch;
use Laravel\Mcp\Server;

class DataServer extends Server
{
    public int $defaultPaginationLength = 50;

    protected string $name = 'Vinci Data';

    protected string $instructions = 'Your private Files library: saved originals with tags, indexing status and download links. Find what files say with search_files, browse them with list_files and read one with get_file. File IDs are UUIDs. Files in the trash are left out until restore_files takes them back.';

    protected function boot(): void
    {
        if (! config('files.disk.secret')) {
            return;
        }
        foreach ([...Files::OPERATIONS, ...FileSearch::OPERATIONS] as $operation) {
            $this->tools[] = new DataTool($operation);
        }
    }
}
