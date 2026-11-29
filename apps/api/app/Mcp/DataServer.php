<?php

namespace App\Mcp;

use App\DataOperations;
use Laravel\Mcp\Server;

class DataServer extends Server
{
    public int $defaultPaginationLength = 50;
    protected string $name = 'Vinci Data';
    protected string $instructions = 'The data model contains tables, fields, entries and relations. Discover table keys with list_tables and field definitions with get_table. Entry and relation IDs are numeric. Use batch_read for independent reads and batch_write for linked mutations.';

    protected function boot(): void
    {
        foreach (DataOperations::CATALOG as $operation) {
            $this->tools[] = new DataTool($operation);
        }
    }
}
