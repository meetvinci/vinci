# Vinci API

The Laravel API starts with the main Vinci Docker stack as the `api` service.
Laravel connects to the `vinci` PostgreSQL database over the internal `api` network. The stack
keeps its data in the `postgres-data` volume.
`GET /` returns HTTP 200 with the body `ok`. The image uses this route for its health check.
The image runs the migrations at every start, before Apache.

This app is the install's login and the store of everything Vinci keeps: the
`/auth/*` pages, Laravel's session login (the `sessions` table, the encrypted `vinci_session` cookie), the hub's `/internal/session`
(check a login, its admin flag and its daemon; change one's own password), and the rows Vinci keeps.
Laravel stores and guards ownership, uniqueness and integrity; the daemon decides product policy.

- `daemons`: one row per daemon, a person's or the `template` (no user). `slug` names its containers, volumes and
  owner socket. Admins hold the `admin` role (Ladder, `user_role`), defined in `LadderServiceProvider`; only the
  `admin` Gate (`$user->can('admin')`) answers who may administer. An admin may have no daemon.
- The hub's routes behind `API_INTERNAL_TOKEN` (`InternalToken`): `/internal/daemons` (the people),
  `/internal/admins`, `/internal/users/{email}/password`, `/internal/pins`, `/internal/sections`, `/internal/adopted`,
  `/internal/start-sync` and `/internal/audit`.
- Each daemon's own rows (`daemon_*` tables: settings, credentials, devices, pairing grants, bots, bot starts and
  preferences, sidebar sections, telemetry) under `/internal/daemon/*`, reached only with that daemon's token
  (`DaemonToken`, `Daemon::daemonToken()`). In an install the daemon calls them through the hub's port 47191.
  Credentials are encrypted with the app key, and only `POST /internal/daemon/credentials/read` returns a value.
- The data MCP server at `/internal/mcp` takes only the daemon's `daemon-mcp` token (`Daemon::mcpToken()`), which
  `GET /internal/daemon` hands the daemon; the daemon store refuses it.
- Commands: `vinci:user <email>` (an account, its password printed once), `vinci:daemon <slug> <email> [--admin]
  [--advanced] [--name=…]` (give an account a daemon), `vinci:admin <email> [--remove]`, `vinci:daemons` (every daemon
  with its token, as JSON, for `bun deploy.ts apply`), `vinci:daemons-new`, `vinci:daemon-export <slug>` and
  `vinci:daemon-import <slug>` (one daemon's rows as JSON lines on stdout and from stdin, for `bun deploy.ts backup`
  and `restore`, with that daemon stopped), `vinci:purge-daemon <slug>` and `vinci:purge-files <slug>`.

See "Login with Vinci accounts" in `docs/install/install.md` and `.agents/references/team-workspace.md`.

Build the image from the repository root with `bun run build:images api`.
On an installed stack, check the route with:

```sh
docker compose exec -T api php -r 'echo file_get_contents("http://127.0.0.1:8080/");'
```

## Checks

- `bun run lint:api` checks the code with Laravel Pint's default preset, `bun run lint:api:fix` formats it.
- `bun run test:api` runs the Pest suite (`tests/Feature`) in the API image against this checkout's PostgreSQL
  (`scripts/api.ts`), on its own `vinci_test` database; it starts the stack for the run when it is not running and stops
  it again. Pest's options follow, for example `bun run test:api --filter=Files`. The suite wipes `vinci_test` and
  refuses to start on any other database. CI runs both in the `API` job, against a PostgreSQL service.

The suite tests behaviour through HTTP: each test proves something a person or an operator would notice (who gets in,
who is refused, what is revoked), never the code's internals, so it holds while the code changes and the behaviour does not.

## HTTP API

Send JSON requests to `http://api:8080/api` on the internal network with the signed-in user’s `vinci_session` cookie; a write also needs Laravel's CSRF proof (`Sec-Fetch-Site: same-origin`, or the `XSRF-TOKEN` cookie's value as `X-XSRF-TOKEN`). Caddy routes only the file download and the upload ticket here from outside. The web app reaches the Files and data model routes through the hub at `/hub/data/*`, which passes on the browser's CSRF proof.

### Data model: tables, fields, relations and entries

Every table is a real PostgreSQL table in `public` named `_<key>`, read from the catalog; `data_tables`,
`data_fields` and `data_relations` add only presentation and behaviour (`app/DataModel/`). A table made by hand as
`_<key>` with a single-column primary key appears too. `users` is declared in code with `id` and `name`, read-only, and
refuses structure changes. Every route needs a signed-in user with an active personal space (the `user` Gate) and
answers `{"data": …}`. Names: table key `^[a-z][a-z0-9_]{0,61}$`, field key `^[a-z][a-z0-9_]{0,62}$`, not a
PostgreSQL system column; a key refused for its form gets a 422 that states the rule (`Names`). A change of structure is all or nothing; existing entries that refuse it are a 409.
A relation is a real foreign key (link to one, `m2o`), with an alias field for the list on the other side (`o2m`), or
a hidden junction table with two foreign keys (`m2m`); each field says which in `relation`.

| Method and path (under `/api`) | Input or result |
|---|---|
| GET /schema | Every table with its fields, and the relations. |
| GET /tables, GET /tables/{table} | The tables; one table with its fields. |
| POST /tables | `table`, `meta`, `primary_key` (`{field, type}`: `integer` (default), `bigInteger`, `uuid`, `string`), `fields`, `optional_fields` (`archive`, `sort`, `date_created`, `date_updated`, `user_created`, `user_updated`, each the field's key; the last two link to `users`). 201. |
| PATCH /tables/{table} | `meta`. The key never changes. |
| PATCH /tables | `[{table, meta: {sort}}]`: the sidebar order. |
| DELETE /tables/{table} | 204, with every junction that touches it (and the many to many fields on both sides) and the aliases other tables hold for it. 409 with `fields` while another table's link to one points at it. |
| POST /fields/{table} | One field or a list: `{field, type, schema?, meta?}`. 201. |
| PATCH /fields/{table}/{field} | `meta`, and `schema`: `is_nullable`, `default_value`, `max_length`, `is_unique`, `is_indexed`. Key and type never change. |
| PATCH /fields/{table} | `[{field, meta: {sort}}]`. |
| DELETE /fields/{table}/{field} | 204, with its foreign key, relation row and reverse field; a many to many's junction table. Not the primary key or a junction column. |
| GET /relations, GET /relations/{table}, GET /relations/{table}/{field} | Every relation; those whose foreign key column is on the table; one, by that column. |
| POST /relations | `kind` `m2o` (`table, field, related_table, reverse_field?, on_delete?, schema?: {is_nullable}, meta?`), `o2m` (`table, field, related_table, related_field, on_delete?, sort_field?, one_deselect_action?, meta?`) or `m2m` (`table, field, related_table, reverse_field?, junction_table?, sort_field?, meta?`). 201 with the relations made. |
| PATCH /relations/{table}/{field} | `schema: {on_delete}`, `meta: {one_field, sort_field, one_deselect_action}`; `one_field` adds or removes the reverse field. |
| GET /entries/{table} | `{data, meta?}`. `fields` (dot paths through relations, `*`), `filter` (JSON or bracket parameters), `search`, `sort` (`-` descending), `limit` (100, at most 1,000), `offset` or `page`, `meta=total_count,filter_count`. |
| GET /entries/{table}/{id} | One entry, with `fields`. 404 for no entry, or a key the primary key's type cannot hold. |
| POST /entries/{table} | One object, or a list of at most 1,000, with nested writes through relations. 201 with the entries as `fields` reads them. |
| PATCH /entries/{table}/{id}, PATCH /entries/{table} | One entry's changes; `{keys, data}` or a list of objects that carry their key. |
| DELETE /entries/{table}/{id}, DELETE /entries/{table} | 204; a list of keys or `{keys}`. The foreign keys' actions decide what happens to linked entries; a link that blocks it is a 409. |

Entries: each value is checked against its field's type before SQL, and an unknown field, a value of the wrong type or a
required field left empty is a 422 naming the field (`title`, `1.title`, `comments.create.0.text`). A taken unique value
is a 409; a link to no entry a 422. The API fills a `uuid` key, `date_created`/`user_created` on create and
`date_updated`/`user_updated` on update, from the signed-in user; sending them is a 422. A key written by hand cannot
contain `/` or be `.` or `..`, since no entry URL could address it (a 422 on the key). Writes to `users` are a 403.
Every request is one transaction under the shared structure lock.

## MCP

Connect an external client to `https://<install-host>/mcp`. Approve access in the browser and disconnect individual clients at `/oauth/apps`. The server offers the data model's tools and, when Files is set up, the nine Files tools below; the same tools run behind the private bot endpoint.

For unattended clients, issue a named bearer token with `php artisan vinci:mcp-token <email> <name>` inside the API container. [CLI example and revocation](../../docs/install/configuration.md#unattended-mcp-clients).

For the discovery contract and design sources, see [Describing Vinci data tools](../../.agents/references/mcp-tool-design.md).

### Data model tools

One tool per action, each running the route above it names as the acting user, with that route's validation, lock and transaction. A refusal is a tool error whose text is JSON: `status`, `message`, and `errors` (keyed by the value's path) or `fields` (to delete first). The server's instructions say what all of them share: read the schema first, how relations are read and written, value formats, filled-in fields, the first problem only, and that a delete is for good.

| Tool | Arguments | Route |
|---|---|---|
| `get_schema` | `tables?` | GET /schema, compact: without `tables` each table's key, `names`, `note`, `hidden`, `read_only`; with them, also `primary_key`, `display_template`, `sort_field`, `archive_field` and its values, and `fields` by key with `type`, `primary_key`, `required`, `filled_by_server`, `unique`, `note`, `names`, `choices` and `relation`. |
| `create_table` | `table`, `primary_key?`, `meta?`, `fields?`, `optional_fields?` | POST /tables; answers the table as `get_schema` shows it. |
| `update_table` | `table`, `meta` | PATCH /tables/{table} |
| `delete_table` | `table` | DELETE /tables/{table} |
| `create_fields` | `table`, `fields` (1 to 200 definitions) | POST /fields/{table} with a list; answers the fields by key. |
| `update_field` | `table`, `field`, `schema?`, `meta?` | PATCH /fields/{table}/{field} |
| `delete_field` | `table`, `field` | DELETE /fields/{table}/{field} |
| `reorder_fields` | `table`, `fields` (keys in the new order) | PATCH /fields/{table}, with `sort` 1, 2… |
| `create_relation` | `kind`, `table`, `field`, `related_table`, and what the kind takes: `reverse_field`, `related_field`, `junction_table`, `on_delete`, `sort_field`, `one_deselect_action`, `schema`, `meta` | POST /relations; answers the relations made. |
| `update_relation` | `table`, `field`, `schema?`, `meta?` | PATCH /relations/{table}/{field} |
| `query_entries` | `table`, `fields?`, `filter?` (an object), `search?`, `sort?`, `limit?`, `offset?`, `counts?` (`meta=*`) | GET /entries/{table}; answers `{data, meta?}`. |
| `get_entry` | `table`, `key`, `fields?` | GET /entries/{table}/{id} |
| `create_entries` | `table`, `entries` (1 to 1,000), `fields?` | POST /entries/{table} with a list |
| `update_entries` | `table`, `keys` with `data`, or `entries`; `fields?` | PATCH /entries/{table} |
| `delete_entries` | `table`, `keys` | DELETE /entries/{table} with a list |

### Private Files on the Docker install

Call `upload_file` only when the user explicitly asks to save an original. Installed bots pass the workspace path and optional tags. Other MCP clients pass `filename`, byte `size` (1–52,428,800) and optional `tags`, then PUT the original bytes to the returned `upload_url` with `Authorization: Bearer <upload_token>`. The ticket expires after ten minutes. A retry with the same ticket returns the first saved file. The response includes its ID, indexing status and authenticated download link.

Use `list_files` and `get_file` for metadata and status, `set_file_tags` and `rename_file` to change a file, `trash_files` and `restore_files` for the trash, and `retry_file_index` after a failure. Only a user deletes a file for good, in the web app. `search_files` searches by word and by meaning at once and takes `query`, `tag`, `kind`, `added_after`, `added_before` and `limit`.

A file belongs to one user and only they reach it. A bot's daemon names the bot and chat as `source` when it uploads a file. Every other client is refused that argument.

| Method and path (under `/api`) | Input or result |
|---|---|
| GET /files | Newest first. `page`, `per_page` (1–200, default 50), `kind`, `tag`, and `trashed=1` for the trash. Returns `data` and `next_page`. |
| GET /files/summary | Counts of all, searchable, still reading, unreadable and trashed files, and each tag with its count. |
| GET /files/{id} | The file with up to four similar files. |
| GET /files/{id}/passages | What was read, 50 passages a page. |
| GET /files/{id}/pages/{number} | A page, slide, image or video frame as WebP, also while the file is in the trash. |
| GET /files/{id}/content | The original. Takes one byte range. `inline=1` opens images, audio, video and PDF in place. |
| POST /files/download | `{"file_ids":[…]}`, up to 50 originals as one zip. |
| POST /files, then PUT /files/upload-content | The upload ticket as above. |
| PATCH /files/{id} | `name` and `tags`, each optional. |
| PATCH /files/bulk | `file_ids` (up to 200) with `add_tags` and `remove_tags`. A file holds 20 tags. |
| POST /files/trash, POST /files/restore | `{"file_ids":[…]}`. All of them or, if one is not there, none. |
| DELETE /files | `{"file_ids":[…]}`, for good. Every one must be in the trash. Files already gone are passed over. |
| POST /files/reindex | `{"file_id":"…"}`, for a failed file. |
| POST /files/search | `query` (up to 1,000 characters) with the filters above. Files in order with their hits, and how many files were searched, are still being read or cannot be read. |

A file in the trash is in no list or search. Passage IDs are strings. A hit's `ranges` and a passage's boxes count Unicode code points. Its `marks` are fractions of a page from the top left.

Search takes a word where a word starts, in any case. Quoted text is the only thing searched for and must stand there as written. Passages with every word come first, and of those the ones close in meaning. Then come files whose name or tags match, then passages by meaning. `closeness` is `words`, `very_close`, `close` or `less_close`. `FileSearch::CLOSENESS` holds the limits for the Granite model. When nothing is close the three nearest passages are returned as `less_close`.

The `indexing` service reads uploads one at a time. A recording may take 45 minutes. Trashing a file leaves its reading to finish, and deleting one ends it. `vinci:resume-indexing` runs when the service starts and hands back the file a stop interrupted.
