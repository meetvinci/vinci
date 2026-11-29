<?php

use Illuminate\Database\Migrations\Migration;
use Laravel\Passport\ClientRepository;

return new class extends Migration
{
    public function up(): void
    {
        app(ClientRepository::class)->createPersonalAccessGrantClient('Vinci CLI tokens', 'oauth');
    }
};
