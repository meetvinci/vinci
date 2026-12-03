<?php

namespace App\Mcp;

use App\Files;
use App\FileSearch;
use Laravel\Mcp\Server;

class DataServer extends Server
{
    public int $defaultPaginationLength = 50;

    protected string $instructions = <<<'TEXT'
        The user's data model: tables of entries, with fields and relations between tables. And, when Files is set up, their private Files library.

        Data model
        - Call get_schema first, then get_schema with the tables you will read or write. Use only the table and field keys it returns; never guess one. A key is lowercase letters, digits and _.
        - Relations. A link to one (m2o) is a field that holds the key of one entry of another table: a contact's employer. A linked list (o2m) lists the entries of another table that link here: a company's employees. A many to many (m2m) lists entries through a hidden junction table that links to both sides: an article's tags.
        - Reading through relations: fields takes dot paths, such as employer.name. A many to many goes through its junction: tags.tags_id.name. Without sub-fields a relation reads as keys; for a many to many, the junction entries' keys.
        - Writing a link to one: a key, null, or an object, which creates that entry (or, with an existing key, changes it). Writing a list: its whole new content as keys and objects (entries left out are unlinked, or deleted when its relation says delete), or {"create": [...], "update": [...], "delete": [keys]}. A many to many is a list of junction entries, each with its link: {"tags": [{"tags_id": 4}, {"tags_id": {"name": "new"}}]}; the keys in its whole list and in delete are junction keys.
        - Values: date YYYY-MM-DD, time HH:mm:ss, dateTime YYYY-MM-DDTHH:mm:ss, timestamp ISO 8601 with a zone; a select takes one of its choices, a multi select a list of them.
        - A field the table does not have is refused. Leave out fields that get_schema marks filled_by_server: the server sets created and updated dates and users. Send every required field on create.
        - An error is JSON with the status, a message and, for a value, errors keyed by where it is in your call (name, 0.city, employer.name). Only the first problem is reported: fix it and call again.
        - Deleting a table, a field or an entry deletes its data for good. There is no archive unless the table has an archive_field: an ordinary field you set to archive_value, and filter on.
        - users is the app's table: read its id and name, and link to it. It cannot be changed.

        Files: saved originals with tags, indexing status and download links. Find what files say with search_files, browse them with list_files and read one with get_file. File IDs are UUIDs. Files in the trash are left out until restore_files takes them back.
        TEXT;

    protected function boot(): void
    {
        $this->name = config('app.name').' Data';
        foreach (array_keys(DataModelTool::TOOLS) as $name) {
            $this->tools[] = new DataModelTool($name);
        }
        if (! config('files.disk.secret')) {
            return;
        }
        foreach ([...Files::OPERATIONS, ...FileSearch::OPERATIONS] as $operation) {
            $this->tools[] = new DataTool($operation);
        }
    }
}
