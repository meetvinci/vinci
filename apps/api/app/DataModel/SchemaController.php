<?php

namespace App\DataModel;

use Illuminate\Routing\Controller;

class SchemaController extends Controller
{
    public function __construct(private readonly Structure $structure) {}

    // The whole data model in one answer: every table with its fields, and the relations.
    public function show(): array
    {
        return ['data' => $this->structure->read(fn (Overview $overview) => $overview->toArray())];
    }
}
