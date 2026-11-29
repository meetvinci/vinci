<?php

namespace App\Mcp;

use App\DataOperations;
use Laravel\Mcp\Server;

class DataServer extends Server
{
    public int $defaultPaginationLength = 50;
    protected string $name = 'Vinci Data';
    protected string $instructions = 'Discover model keys with list_models and attribute definitions with get_model. Entity and relation IDs are numeric. Use batch_read for independent reads and batch_write for linked mutations.';

    protected function boot(): void
    {
        foreach (DataOperations::CATALOG as $operation) {
            $this->tools[] = new DataTool($operation);
        }
    }
}
