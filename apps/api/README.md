# Vinci API

The Laravel API starts with the main Vinci Docker stack as the `api` service.
Laravel connects to the `vinci` PostgreSQL database over the internal `api` network. The stack
keeps its data in the `postgres-data` volume.
`GET /` returns HTTP 200 with the body `ok`. The image uses this route for its health check.
The image runs the migrations at every start, before Apache.

This app is the install's login: the
`/auth/*` pages, Sanctum tokens as logins in the `vinci_session` cookie, the hub's `/internal/session`
(check a login, change one's own password) and `/internal/users/*` routes, and `php artisan vinci:user`.
See "Login with Vinci accounts" in `docs/install/install.md` and `.agents/references/team-workspace.md`.

Build the image from the repository root with `bun run build:images api`.
On an installed stack, check the route with:

```sh
docker compose exec -T api php -r 'echo file_get_contents("http://127.0.0.1:8080/");'
```

## HTTP API

Send JSON requests to `http://api:8080/api` on the internal network with the signed-in user’s `vinci_session` cookie. Type keys, field keys and relation labels start with a lowercase letter and contain up to 64 lowercase letters, digits and underscores.

### Define the schema

| Method and path | Input or result |
|---|---|
| POST /entity-types | `{"key":"person","label":"Person","plural_label":"People","icon":"user"}`. Labels default to the key. |
| GET /entity-types | List types by key. |
| GET /entity-types/{type} | Read the type with its ordered fields. |
| PATCH /entity-types/{type} | Edit labels or icon. |
| DELETE /entity-types/{type} | Remove an empty type. Active or archived entities and relation fields on other types that target it prevent deletion. |
| POST /entity-types/{type}/fields | Create a field with a key, kind, optional label, required flag and kind-specific settings. |
| PATCH /entity-types/{type}/fields/{key} | Edit label, required flag or settings. Field keys and kinds are immutable. |
| PUT /entity-types/{type}/fields/order | Supply every field key once in `{"keys":["employer","city"]}`. |
| DELETE /entity-types/{type}/fields/{key} | Remove the definition. Stored properties and relation rows survive. |

Scalar kinds are `text`, `number`, `boolean`, `date` (YYYY-MM-DD), `datetime` (ISO timestamp including seconds and timezone), and `url` (HTTP or HTTPS). For `select` and `multi_select`, supply ordered `settings.options`, e.g. `[{"value":"open","label":"Open","color":"green"}]`. Entities store option values. Field additions and schema changes validate existing data, including archived entities.

### Connect Ada to Acme

The following calls assume empty tables and use the IDs returned by the two entity creates.

| Method and path | JSON body |
|---|---|
| POST /entity-types | `{"key":"company"}` |
| POST /entity-types | `{"key":"person"}` |
| POST /entity-types/person/fields | `{"key":"employer","kind":"relation","settings":{"label":"works_at","direction":"outgoing","target_type":"company","many":false}}` |
| POST /entity-types/company/fields | `{"key":"employees","kind":"relation","settings":{"label":"works_at","direction":"incoming","target_type":"person","many":true}}` |
| POST /entities | `{"type":"company","name":"Acme"}` |
| POST /entities | `{"type":"person","name":"Ada","related":{"employer":1}}` |
| POST /entities/query | `{"type":"person","related":{"entity_id":1,"label":"works_at","direction":"outgoing"}}` |

Reading Acme now returns `related.employees: [2]`. Repeating the connection through `POST /relations` with `{"from_entity_id":2,"label":"works_at","to_entity_id":1}` returns the same relation. Either direction's field enforces its target type and cardinality. Labels without a field can also connect two entities.

### Work with entities and relations

| Method and path | Behavior |
|---|---|
| GET /entities or POST /entities/query | Returns up to 50 rows in `data`, with `page` and `next_page` (null at the end). Repeat the query with `page` set to `next_page`. Supply `page`, `type`, `sort` (id, name or property key), and `order` (asc or desc). POST also accepts a `properties` object of exact JSON values and a `related` filter as above. Direction is relative to the result entity. |
| GET /entities/{id} | Read name, type, properties and related IDs by field key. |
| PATCH /entities/{id} | Patch name, properties and related fields together. Unspecified keys retain their values. A single relation takes an ID or null. A many relation takes an array of IDs. Setting a field replaces its links. |
| DELETE /entities/{id} | Hide the entity and all incident relations. |
| POST /entities/{id}/restore | Restore the same ID and retained links whose other endpoint is visible. Hidden links still count toward field cardinality. |
| GET /relations | Paginate visible links. Filter by label or entity_id, optionally with incoming or outgoing direction relative to that ID. |
| GET /relations/{id} | Read endpoints, label and properties. |
| POST /relations | Connect two active entities. An existing pair with the same label returns its original ID. Optional properties merge by key. |
| PATCH /relations/{id} | Merge supplied properties by key. |
| DELETE /relations/{id} | Disconnect the endpoints unless a required field depends on the link. |

Extra entity properties retain their JSON values. Defining a field for an extra key validates its existing values before exposing it as a field. Schema, entity and relation writes each commit atomically.

### PostgreSQL storage

Each entity type has a physical table in the `entity` schema. For example, defining the `invoice` type with a `due_date` date field and an `amount` number field creates `entity.invoice` with `due_date date` and `amount numeric`. The immutable API keys determine the SQL names. SQL keywords are quoted. A 64-character key uses a hashed SQL name to fit PostgreSQL’s 63-byte limit. Field names occupied by Vinci or PostgreSQL gain a leading underscore, for example `entity_id` becomes `_entity_id`. Changing a display label leaves the table or column name intact.

```sql
SELECT e.id, e.name, i.due_date, i.amount
FROM entity.invoice AS i
JOIN entities AS e ON e.id = i.entity_id
WHERE e.deleted_at IS NULL AND i.due_date < CURRENT_DATE
ORDER BY i.amount DESC;
```

The shared `entities` row holds identity, type, name, deletion state and extra JSON properties. Each type row references an entity of that type. Declared scalar fields use native columns, multi-select uses `text[]`, and relation fields use the shared `relations` table. A type row retains enough formatting information to return supplied timestamp spellings and distinguish an explicit null from an omitted property.

Adding a field validates and moves existing extra values into its column. Removing the field moves those values back before dropping the column. Both operations include archived rows and commit atomically. Schema changes and writes take an exclusive application lock, so a large field conversion can delay other API requests. Each new type has at most 1,597 scalar field slots. PostgreSQL counts dropped columns toward that limit until the table is rebuilt. Relation fields use no column slots.

## MCP

Connect an external client to `https://<install-host>/mcp`. Approve full data access in the browser and disconnect individual clients at `/oauth/apps`. A data model contains tables, fields, entries and relations. The same 23 tools run behind the private bot endpoint. For example, call `create_table` with `{"table_key":"contact"}`, then `create_entry` with `{"table_key":"contact","name":"Ada"}`. Use `get_table` to inspect available fields before writing entries. A relation field such as Employer belongs to the Contacts table. A saved relation such as “Ada works at Acme” connects two entries. `update_field` edits the shared field. `update_entry` edits one entry’s values.

For unattended clients, issue a named bearer token with `php artisan vinci:mcp-token <email> <name>` inside the API container. [CLI example and revocation](../../docs/install/configuration.md#unattended-mcp-clients).

### Import and query data

Call `create_field` with `{"table_key":"contact","field_key":"external_id","kind":"text","unique":true}`. Uniqueness covers active and archived entries in that table. Null values may repeat. `upsert_entry` accepts one non-null unique value in `match`. Supply `name` for a new entry. The result contains `entry` and an `outcome` of `created` or `updated`. An archived match returns a conflict.

Use `query_entries` with `name`, `name_mode` (`exact` or case-insensitive `contains`), and `state` (`active`, `archived`, or `all`). For an archive time range, select archived or all entries and use inclusive `archived_after` and exclusive `archived_before`. For a table-specific comparison, send e.g. `{"table_key":"invoice","comparisons":[{"field_key":"due_date","op":"lt","value":"2027-01-01"}]}`. All filters apply together. Use `GET /api/entities/{id}?include_archived=1` or the boolean `include_archived` tool argument to inspect a hidden entry.

The direct REST endpoints `POST /api/entities/upsert` and `POST /api/entities/query` use the REST keys described above, including `type`, `properties` and `comparisons[].field`. REST upsert returns `entity` and `outcome`.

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
