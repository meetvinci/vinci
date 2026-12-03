# Glossary

The product's vocabulary, for code, interface text, docs and agent guidance. Definitions name no application ("the application", "one app instance"), so the same text serves any build of the product.
Some terms are not built yet: the "Built today" column says what exists now.

## Product terms

| Term | Definition | Built today |
|---|---|---|
| App instance | The whole application running for one customer or organization, with all its services and one database. It holds one or more teams. Say "instance" once the context is clear. It runs on a server, or on a developer's machine. | Yes |
| Team | A group of users on an app instance. An app instance may have more than one. | No: today an app instance's users are one implicit team |
| Space | Where bots, their daemon and their resources live. Either personal or of a team. | Only personal |
| Personal space | The space of one user: their private bots, conversations, theme and files. Even in a group chat, each user sees it from their own space. | Yes; the interface and the docs still call it "workspace" |
| Team space | The space of a team, with the same things a personal space has: bots, a daemon, resources. Users added to the team can switch to it, see it and operate on it through the interface. | No |
| User | An account that uses the application. Has a personal space and may belong to teams. | Yes, without teams |
| Admin | An account that holds the admin role, which alone opens the admin panel. May also be a user, or only administer. Two separate questions: an account belongs to the team when it has an active personal space, and may administer when it holds the admin role. | Yes |
| Admin-only account | An admin that is not a user: it holds the admin role but has no personal space, so the application itself stays closed to it. An admin may add themselves as a user for a while, to test, and remove that user afterwards so it uses no resources. | Yes; the interface says "This account only administers" and that it "has no workspace" |
| Bot | An agent that belongs to a space. | Yes, in personal spaces |
| Bot files | The folder of files that belongs to one bot. | Yes; the code and the MCP tool text still call it "workspace" |
| Data model | Tables stored once for the whole app instance. Permissions and groups decide who sees and changes each table, so a table is not necessarily visible in every space or to every user. | Tables yes, in the web app's Data model section, the API and its MCP tools; permissions and groups no: today every user sees and changes every table |
| Table | A set of entries of one kind in the data model, such as people or invoices, with the fields each entry has. | Yes |
| Field | One piece of information that every entry of a table has, such as a name or a date. | Yes |
| Entry | One row of a table of the data model. | Yes |
| Link | A field that connects entries of two tables: to one entry, to a list of linked entries, or many to many. The API, its MCP tools and the code call it a relation. | Yes |
| Template | The hidden space with no user that holds the global settings and the suggested bots. | Yes; the interface calls it "Global settings" and "the global workspace", the docs "template workspace" |
| Global settings | The settings held by the template, which every user's sections follow unless overridden. | Yes |
| Suggested bot | A bot on the template that is copied to each new user and is independent afterwards. | Yes |

## Technical terms, never shown to people using the application

| Term | Definition |
|---|---|
| Daemon | The process that serves one space. One row in the `daemons` table. Today one per user, plus the template. |
| Sandbox | The container where the tools of a space's bots run. |
| Hub | The app instance's entry point: it identifies who arrives and routes them to the right daemon. |
| Device | A browser or app paired with a personal space. |
| Session | A login. Never a conversation. |

## Words to avoid or qualify

| Word | Problem | Say instead |
|---|---|---|
| Workspace | Used for the whole app instance ("team workspace"), for a personal space, for the template and for bot files. | App instance, personal space, template, bot files |
| Installation, install (as a noun for the running thing) | The term is "app instance". | App instance ("to install" as a verb stays) |
| Server | Means only the machine an app instance runs on. | Server for the machine only; always qualify "MCP server" |
| Person, people | The term is "user", as the interface says. | User, users |
| Client | The company, the apps, and MCP and OAuth clients. | "App" for web, iOS and desktop; "MCP client", "OAuth client" always qualified |
| Record, entity | Other words for an entry: "record" in the entry panel's copy keys (`data_model_record_*`), "item" in Directus, whose model the data model follows, "entity" in conversation. | Entry |
