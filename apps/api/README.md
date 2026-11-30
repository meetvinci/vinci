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

## HTTP API

Send JSON requests to `http://api:8080/api` on the internal network with the signed-in user’s `vinci_session` cookie; a write also needs Laravel's CSRF proof (`Sec-Fetch-Site: same-origin`, or the `XSRF-TOKEN` cookie's value as `X-XSRF-TOKEN`). Caddy routes only the file download and the upload ticket here from outside. The web app reaches the table, entry, relation and batch routes through the hub at `/hub/data/*`, which passes on the browser's CSRF proof. Table keys, field keys and relation labels start with a lowercase letter and contain up to 64 lowercase letters, digits and underscores.

### Define the data model

| Method and path | Input or result |
|---|---|
| POST /tables | `{"table_key":"person","label":"Person","plural_label":"People","icon":"user"}`. Labels default to the key. |
| GET /tables | List tables by table key. |
| GET /tables/{table_key} | Read the table with its ordered fields. |
| PATCH /tables/{table_key} | Edit labels or icon. |
| DELETE /tables/{table_key} | Remove an empty table. Active or archived entries and relation fields on other tables that target it prevent deletion. |
| POST /tables/{table_key}/fields | Create a field with a `field_key`, `kind`, optional label, required flag and kind-specific settings. |
| PATCH /tables/{table_key}/fields/{field_key} | Edit label, required flag or settings. Field keys and kinds are immutable. |
| PUT /tables/{table_key}/fields/order | Supply every field key once in `{"field_keys":["employer","city"]}`. |
| DELETE /tables/{table_key}/fields/{field_key} | Remove the definition. Stored values and relation rows survive. |

Scalar kinds are `text`, `number`, `boolean`, `date` (YYYY-MM-DD), `datetime` (ISO timestamp including seconds and timezone), and `url` (HTTP or HTTPS). For `select` and `multi_select`, supply ordered `settings.options`, e.g. `[{"value":"open","label":"Open","color":"green"}]`. Entries store option values. Field additions and schema changes validate existing data, including archived entries.

### Connect Ada to Acme

The following calls assume empty tables and use the IDs returned by the two entry creates.

| Method and path | JSON body |
|---|---|
| POST /tables | `{"table_key":"company"}` |
| POST /tables | `{"table_key":"person"}` |
| POST /tables/person/fields | `{"field_key":"employer","kind":"relation","settings":{"label":"works_at","direction":"outgoing","target_table_key":"company","many":false}}` |
| POST /tables/company/fields | `{"field_key":"employees","kind":"relation","settings":{"label":"works_at","direction":"incoming","target_table_key":"person","many":true}}` |
| POST /entries | `{"table_key":"company","name":"Acme"}` |
| POST /entries | `{"table_key":"person","name":"Ada","related":{"employer":1}}` |
| POST /entries/query | `{"table_key":"person","related":{"entry_id":1,"label":"works_at","direction":"outgoing"}}` |

Reading Acme now returns `related.employees: [2]`. Repeating the connection through `POST /relations` with `{"from_entry_id":2,"label":"works_at","to_entry_id":1}` returns the same relation. Either direction's field enforces its target table and cardinality. Labels without a field can also connect two entries.

### Work with entries and relations

| Method and path | Behavior |
|---|---|
| GET /entries or POST /entries/query | Returns up to 50 rows in `data`, with `page` and `next_page` (null at the end). Repeat the query with `page` set to `next_page`. Supply `page`, `table_key`, `sort` (id, name or property key), and `order` (asc or desc). POST also accepts a `values` object of exact JSON values and a `related` filter as above. Direction is relative to the result entry. |
| GET /entries/{id} | Read name, table key, values and related IDs by field key. |
| PATCH /entries/{id} | Patch name, values and related fields together. Unspecified keys retain their values. A single relation takes an ID or null. A many relation takes an array of IDs. Setting a field replaces its links. |
| DELETE /entries/{id} | Hide the entry and all incident relations. |
| POST /entries/{id}/restore | Restore the same ID and retained links whose other endpoint is visible. Hidden links still count toward field cardinality. |
| GET /relations | Paginate visible links. Filter by label or entry_id, optionally with incoming or outgoing direction relative to that ID. |
| GET /relations/{id} | Read endpoints, label and values. |
| POST /relations | Connect two active entries. An existing pair with the same label returns its original ID. Optional values merge by key. |
| PATCH /relations/{id} | Merge supplied values by key. |
| DELETE /relations/{id} | Disconnect the endpoints unless a required field depends on the link. |

Extra entry values retain their JSON structure. Defining a field for an extra key validates its existing values before exposing it as a field. Schema, entry and relation writes each commit atomically.

### Upgrading existing clients

Switch `/api/entity-types` to `/api/tables` and `/api/entities` to `/api/entries` when upgrading the API. Use `table_key` for table identifiers, `field_key` for field identifiers and `values` for entry and relation values. Relation endpoints are `from_entry_id` and `to_entry_id`. Existing installations migrate their IDs, links, fields and stored values in place. Direct SQL callers should use the storage names below.

### PostgreSQL storage

`public.tables` identifies each table by `table_key`. `public.fields` describes its fields by `(table_key, field_key)`. `public.entries` holds entry identities and `public.relations` connects them.

Each user-defined table has a physical table in the `data` schema. For example, defining the `invoice` table with a `due_date` date field and an `amount` number field creates `data.invoice` with `due_date date` and `amount numeric`. The immutable API keys determine the SQL names. SQL keywords are quoted. A 64-character key uses a hashed SQL name to fit PostgreSQL’s 63-byte limit. Field names occupied by Vinci or PostgreSQL gain a leading underscore, for example `entry_id` becomes `_entry_id`. Changing a display label leaves the table or column name intact.

```sql
SELECT e.id, e.name, i.due_date, i.amount
FROM data.invoice AS i
JOIN entries AS e ON e.id = i.entry_id
WHERE e.deleted_at IS NULL AND i.due_date < CURRENT_DATE
ORDER BY i.amount DESC;
```

The shared `entries` row holds identity, table key, name, deletion state and extra JSON values. Each business-table row references an entry in that table. Declared scalar fields use native columns, multi-select uses `text[]`, and relation fields use the shared `relations` table. A business-table row retains enough formatting information to return supplied timestamp spellings and distinguish an explicit null from an omitted property.

Adding a field validates and moves existing extra values into its column. Removing the field moves those values back before dropping the column. Both operations include archived rows and commit atomically. Schema changes and writes take an exclusive application lock, so a large field conversion can delay other API requests. Each new table has at most 1,597 scalar field slots. PostgreSQL counts dropped columns toward that limit until the table is rebuilt. Relation fields use no column slots.

## MCP

Connect an external client to `https://<install-host>/mcp`. Approve full data access in the browser and disconnect individual clients at `/oauth/apps`. A data model contains tables, fields, entries and relations. The same tools run behind the private bot endpoint. For example, call `create_table` with `{"table_key":"contact"}`, then `create_entry` with `{"table_key":"contact","name":"Ada"}`. Use `get_table` to inspect available fields before writing entries. A relation field such as Employer belongs to the Contacts table. A saved relation such as “Ada works at Acme” connects two entries. `update_field` edits the shared field. `update_entry` edits one entry’s values.

For unattended clients, issue a named bearer token with `php artisan vinci:mcp-token <email> <name>` inside the API container. [CLI example and revocation](../../docs/install/configuration.md#unattended-mcp-clients).

### Import and query data

Call `create_field` with `{"table_key":"contact","field_key":"external_id","kind":"text","unique":true}`. Uniqueness covers active and archived entries in that table. Null values may repeat. `upsert_entry` accepts one non-null unique value in `match`. Supply `name` for a new entry. The result contains `entry` and an `outcome` of `created` or `updated`. An archived match returns a conflict.

Use `query_entries` with `name`, `name_mode` (`exact` or case-insensitive `contains`), and `state` (`active`, `archived`, or `all`). For an archive time range, select archived or all entries and use inclusive `archived_after` and exclusive `archived_before`. For a table-specific comparison, send e.g. `{"table_key":"invoice","comparisons":[{"field_key":"due_date","op":"lt","value":"2027-01-01"}]}`. All filters apply together. Use `GET /api/entries/{id}?include_archived=1` or the boolean `include_archived` tool argument to inspect a hidden entry.

The REST endpoints `POST /api/entries/upsert` and `POST /api/entries/query` accept the same JSON arguments as their MCP tools. Upsert returns `entry` and `outcome`. REST supplies resource identifiers in the URL for operations such as `PATCH /api/tables/contact/fields/city`.

### Batch reads and writes

`POST /api/batch/read` and `batch_read` accept 1–100 operations with unique labels. Each supplies `op`, `ref`, and the named read tool’s `args`. A valid read operation returns either `data` or `error` under its own label. Requests and combined results are limited to 1 MiB.

For `POST /api/batch/write` or `batch_write`, send the following arguments after defining the contact and company tables and their unique external IDs:

```json
{
  "idempotency_key": "crm-import-42-1",
  "operations": [
    {"op":"upsert_entry","ref":"ada","args":{"table_key":"contact","match":{"external_id":"P-42"},"name":"Ada"}},
    {"op":"upsert_entry","ref":"acme","args":{"table_key":"company","match":{"external_id":"C-7"},"name":"Acme"}},
    {"op":"create_relation","ref":"employment","args":{"from_entry_id":{"ref":"ada"},"label":"works_at","to_entry_id":{"ref":"acme"}}}
  ]
}
```

The transaction applies schema edits first, allocates entries for every create and upsert, then applies their links and the remaining operations. Each phase preserves input order. Entry ID arguments and relation field values accept local entry references, including forward references. Relation constraints are checked against the final graph. Results follow input order and include each operation’s label, operation name, new IDs where available and upsert outcomes. An invalid operation rolls back the transaction. An account can retry the identical ordered payload with the same key for 24 hours to retrieve the committed result. A changed payload under that key returns a conflict. Larger imports should use a distinct key per chunk.

For the discovery contract and design sources, see [Describing Vinci data tools](../../.agents/references/mcp-tool-design.md).

### Private Files on the Docker install

Call `upload_file` only when the user explicitly asks to save an original. Installed bots pass the workspace path and optional tags. Other MCP clients pass `filename`, byte `size` (1–52,428,800) and optional `tags`, then PUT the original bytes to the returned `upload_url` with `Authorization: Bearer <upload_token>`. The ticket expires after ten minutes. A retry with the same ticket returns the first saved file. The response includes its ID, indexing status and authenticated download link.

Use `list_files` for metadata and status, `set_file_tags` to replace tags, and `search_files` with `mode` set to `text` or `semantic` and an optional `tag`. Literal search also matches filenames and exact tags at any indexing status. A metadata match returns the filename and a null page. Passage matches include a page number when available. `retry_file_index` requeues failed indexing. The authenticated HTTP operations under `/api` are `POST /files`, `GET /files`, `PATCH /files/tags`, `POST /files/search`, `POST /files/reindex` and `GET /files/{id}/content`. File writes and reads are separate from data batches.
