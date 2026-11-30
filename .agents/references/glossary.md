# Glossary

The product's vocabulary, for code, interface text, docs and agent guidance. Definitions name no application ("the application", "one application instance"), so the same text serves any build of the product.
Some terms are not built yet: the "Built today" column says what exists now.

## Product terms

| Term | Definition | Built today |
|---|---|---|
| Server | One application instance running for one customer or organization, with one database. It holds one or more teams. Say "machine" for the hardware, and always qualify "MCP server". | Yes |
| Team | A group of people on a server. A server may have more than one. | No: today a server's people are one implicit team |
| Space | Where bots, their daemon and their resources live. Either personal or of a team. | Only personal |
| Personal space | The space of one person: their private bots, conversations, theme and files. Even in a group chat, each person sees it from their own space. | Yes; the interface and the docs still call it "workspace" |
| Team space | The space of a team, with the same things a personal space has: bots, a daemon, resources. People added to the team can switch to it, see it and operate on it through the interface. | No |
| Person | An account that uses the application. Has a personal space and may belong to teams. The interface says "user": the same thing. | Yes, without teams |
| Admin | An account with access to the admin panel. May also be a person, or only administer. | Yes |
| Admin-only account | An admin that is not a person: no personal space, so the application itself stays closed to it. An admin may add themselves as a person for a while, to test, and remove that person afterwards so it uses no resources. | Yes; the interface says "This account only administers" and that it "has no workspace" |
| Bot | An agent that belongs to a space. | Yes, in personal spaces |
| Data model | Tables stored once for the whole server. Permissions and groups decide who sees and changes each table, so a table is not necessarily visible in every space or to every person. | Tables yes; permissions and groups no: today every person sees and changes every table |
| Template | The hidden space with no person that holds the global settings and the suggested bots. It may disappear as a concept. | Yes; the interface calls it "Global settings" and "the global workspace", the docs "template workspace" |

## Technical terms, never shown to people using the application

| Term | Definition |
|---|---|
| Daemon | The process that serves one space. One row in the `daemons` table. Today one per person, plus the template. |
| Sandbox | The container where the tools of a space's bots run. |
| Hub | The server's entry point: it identifies who arrives and routes them to the right daemon. |
| Device | A browser or app paired with a personal space. |
| Session | A login. Never a conversation. |

## Words to avoid or qualify

| Word | Problem | Say instead |
|---|---|---|
| Workspace | Used for the whole server ("team workspace"), for a personal space and for the template. | Server, personal space, template |
| Installation, install (as a noun for the running thing) | The user's word is "server". | Server ("to install" as a verb stays) |
| Client | The company, the apps, and MCP and OAuth clients. | "App" for web, iOS and desktop; "MCP client", "OAuth client" always qualified |
| Entry, record, entity | Three words for a row of the data model: "entry" in the API and the interface text, "record" in the panel's code and the MCP consent page, "entity" in conversation. | Not decided yet: use "entry", as the API does, until the user decides |
