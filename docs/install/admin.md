---
title: Admin tasks
description: Everyday work for the person who runs the server.
---

Everyday work for the person who runs the server. Each task ends with a prompt you can paste to an AI coding agent that has SSH access to the server.

Every command here runs on the server as root, in `/opt/vinci`:

```sh
cd /opt/vinci
```

## Where each person's data lives

Each person has one Docker volume, mounted at `/data` in their container, and rows in the install's database. Their bots, settings, paired devices and saved secrets are rows in the Laravel API's PostgreSQL database under their id; saved secrets are encrypted there with `API_APP_KEY`. Their volume holds the rest:

| Path in the container | What it holds |
| --- | --- |
| `/data/data/` | each bot's history (its Pi store), each bot's own MCP server list, the bots' avatars |
| `/data/agents/<bot>/` | each bot's working folder and uploaded files: on the person's sandbox disk, not in the volume ([disk limits](#disk-limits)) |
| `/data/pi/` | model provider settings: `models.json` and `auth.json` |
| `/data/home/` | the person's home folder: shared skills, instructions and tool settings |
| `/home/bot/` (sandbox only) | the bots' home folder: what their bots install, and download caches. On the person's sandbox disk ([disk limits](#disk-limits)); her Vinci sees an empty folder at `/data/bot-home` |

Treat a volume as secret: it contains the person's keys. The volume of user `alice` is the Docker volume `vinci_data-alice`; her container is `vinci-daemon-alice-1`.

Her bots' tools (reading and writing files, running commands) run in a second container, her sandbox `vinci-sandbox-alice-1`. It mounts only her bot folders (`/data/agents`) and her bots' home (`/home/bot`), both from her sandbox disk, and, read only, `/data/home/.agents` of her volume, plus a small folder her Vinci shares with it (the volume `vinci_sandbox-alice`, read only there). It never sees `/data/data`, her Vinci's token to the API, `/data/pi` or the rest of her home folder.

## Admins

The admin panel lives at `https://<team>.<domain>/admin`. Only accounts that hold the admin role may open it; everyone else gets 403 there. An admin is an account: they need not be a user and have no bots of their own. An admin who is not a user can open only the panel, nothing else.

- The first admin comes from the install: `vinci:daemon <id> <email> --admin` ([install, step 7](install.md#7-start-vinci)), or [cloud-init](install.md#install-with-cloud-init).
- In the panel, admins add and remove other admins. The last admin cannot be removed.
- By hand, `docker compose exec -T api php artisan vinci:admin <email>` makes an existing account an admin, and `--remove` takes that away (not from the last admin).
- **Add admin** also makes a login for someone who has none and shows the password once; give it to them. If it is lost, remove the admin and add them again. **Remove** deletes that login too, unless the account also has a Vinci: their login and Vinci stay. Removing an admin's Vinci keeps their login for the panel but disconnects their MCP clients and CLI tokens. The data MCP server serves only users with a personal space that is on: an admin who is not a user cannot connect an MCP client or get a CLI token, and while an admin's Vinci is disabled their MCP clients and CLI tokens get 403, and work again once it is enabled.
- The panel changes a person's settings and bots through that person's owner socket. It never pairs as a device and cannot send messages or answer questions as them.
- Every change made in the panel is recorded with the admin's email: see [Activity](#activity).

> [!WARNING]
> Admins are fully trusted. Through a bot's MCP servers, plugins and skills an admin can run code inside any person's Vinci, so they can technically read that person's data. The panel only offers no way to chat or answer as someone. Make someone an admin only if you would give them the server.

**Give this to your agent:**

> On `root@<server>`, in `/opt/vinci`, show me the hub log lines from the last day that start with "Admin". If nobody can open the admin panel any more, make `<my email>` an admin again with `docker compose exec -T api php artisan vinci:admin <my email>`.

## The user list

The API's database holds the one list of people. Each person has a user id, their login email, a display name, whether they are enabled and whether they are an advanced user. The admin panel's **Users** page shows and changes it. By hand, run the commands below in `/opt/vinci`; this shell function calls the API from inside the hub, with the hub's own secret, and prints the answer:

```sh
people() { docker compose exec -T -e M="$1" -e P="$2" -e B="$3" hub bun -e 'const r = await fetch("http://api:8080/internal/daemons" + process.env.P, { method: process.env.M, headers: { authorization: "Bearer " + process.env.HUB_ACCOUNTS_TOKEN, accept: "application/json", "content-type": "application/json" }, body: process.env.B || undefined }); console.log(r.status, await r.text())'; }
people GET ''   # 200 and every person, the template and removed ids, with no secrets
```

- The user id is short: lowercase letters, digits and dashes. It names the person's container and volume, so never reuse an id for someone else: a removed person's id stays taken until [`purge`](#remove-a-person). `template` is taken: it is the template workspace (see [Global settings and suggested bots](#global-settings-and-suggested-bots)).
- Each email has at most one Vinci. It is the email the person logs in with.
- `name` is what the admin panel shows; it defaults to the account's name. A disabled person cannot log in and has no container; their volume, rows and login account stay.
- An advanced user sees more settings in their app; see [What people see](#what-people-see). It changes nothing their workspace allows.
- An admin has no Vinci of their own unless they also have one.
- After every change by hand, run `bun deploy.ts apply`. It reads the list from the API, writes `users.compose.yaml` from it and starts or stops containers to match. Never edit that file by hand: the next `apply` overwrites it. The admin panel runs the same `apply` after each of its changes.
- `apply` never restarts the hub or the other people's containers, so nobody else is logged out.
- The hub reads the list from the API, at most a second old.

## Add a person

In the admin panel: add them with their name and email, and leave ticked the [suggested bots](#global-settings-and-suggested-bots) they should start with. It creates their Vinci with the global settings and those bots, and their login account, and shows the password once, with **Copy**: give it to them, since it is not shown again.

By hand:

1. Create their login account; the password is printed once:

   ```sh
   docker compose exec -T api php artisan vinci:user <email> --name "<name>"
   ```
2. Give them their Vinci, then apply:

   ```sh
   docker compose exec -T api php artisan vinci:daemon <id> <email> --name "<name>"
   bun deploy.ts apply
   ```

   `--advanced` makes them an advanced user. `apply` creates their volume, network and container and waits until the container is healthy. Like someone added in the panel, they follow every section of Global settings; the panel's **Add from suggested bots** gives them bots.
3. Send them the address, `https://<team>.<domain>`, and the password. On their first visit they log in with their email and that password, and change it in their settings. Their browser pairs itself and shows their bots. They see no setup steps: no provider sign-in, no model choice, no bot to create. Add their bots first (in the admin panel, or see [Create a bot for someone](#create-a-bot-for-someone)).

Model keys come from the server's `.env` (see [Set model API keys](#set-model-api-keys)); a new person gets them automatically.

**Give this to your agent:**

> On `root@<server>`, in `/opt/vinci`, add `<email>` as Vinci user `<id>`: create their login with `docker compose exec -T api php artisan vinci:user <email>` and tell me the password is in the output, once, without repeating it. Then run `docker compose exec -T api php artisan vinci:daemon <id> <email>` and `bun deploy.ts apply`, and confirm `docker compose ps` shows `vinci-daemon-<id>-1` healthy.

## Disable a person

Disabling locks someone out without deleting anything: every login they have ends (open chats included, and apps connected to the data MCP), the login page answers *Wrong email or password* to them as to anyone with a wrong password, their container stops and is removed, and their volume, data and login account stay. In the API's database their row in `users` has `disabled_at` set and they have no rows in `sessions`. Enabling them again starts a new container on the same volume, and they log in with their old password. An admin who is also a person keeps their login, to open the panel, as on removal.

In the admin panel, switch them off. By hand, with the `people` function from [the user list](#the-user-list), change their row (it ends their logins at once), then apply:

```sh
people PATCH /<id> '{"enabled":false}'   # 200; '{"enabled":true}' switches them on again
bun deploy.ts apply
```

**Give this to your agent:**

> On `root@<server>`, in `/opt/vinci`, disable Vinci user `<id>` with `people PATCH /<id> '{"enabled":false}'` (the `people` function in the user list section of `docs/install/admin.md`), run `bun deploy.ts apply`, and confirm `vinci-daemon-<id>-1` is gone and their volume `vinci_data-<id>` still exists. Don't delete their volume.

## Remove a person

In the admin panel: delete them. Their login account and every login of it go, their container stops and is removed, their volume stays. By hand:

1. Remove their row with the `people` function from [the user list](#the-user-list), then apply:

   ```sh
   people DELETE /<id>   # 200
   bun deploy.ts apply
   ```

   Their login account and every login of it go at once (an admin's account stays), and the hub refuses them within about a second and closes their open connections. `apply` then stops and removes their container and network. Their volume stays, and their row stays as removed, so the id stays taken.
2. Their bots, settings, devices and saved secrets stay in the API under their id until `purge`.
3. Keep their volume and sandbox disk (a removed or disabled person's disk stays mounted) until you have a backup or are sure it is not needed. To delete it for good:

   ```sh
   bun deploy.ts purge <id>
   ```

   This deletes their volume, their sandbox disk (`disks/<id>.img`), their sandbox's volume and network, their owner-socket folder, their files in the file library, and their row in the API with their bots, settings, devices, saved secrets, the hub's saved ID for them and their global settings modes; their id is free again. It restarts the hub, which takes a few seconds; everyone's open chats reconnect on their own. It refuses while they are still a person of the install.

   It keeps the [audit trail](#activity) rows about them: those are a record of what admins did, not the person's data.

**Give this to your agent:**

> On `root@<server>`, in `/opt/vinci`, remove Vinci user `<id>` (`<email>`) with `people DELETE /<id>` (the `people` function in the user list section of `docs/install/admin.md`), run `bun deploy.ts apply`, and confirm their container is gone. Keep their volume.

### Calls

With the voice key set you can also let people **call** a bot: a spoken conversation in the web app, like a phone call. A voice model from OpenAI (GPT-Live) listens and talks; every real request goes to the bot itself, which answers with its own model, memory and tools, as in the chat. Calls are off until you switch them on:

1. In the admin panel open **Global settings → Tools**.
2. Under **Calls**, below the voice key, turn on **Allow calls**. Optionally change **Call voice** (Bossa by default; a language next to a name is the accent the voice was made for, and every voice speaks other languages too, so listen before you choose), **Longest call** (30 min by default, up to 120) and **Call minutes per person per day** (120 by default). A new voice is used from the next call on.
3. Each change saves at once. Everyone whose Tools follow global gets it within seconds; the **Call** button appears in each bot's chat the next time their app checks.

Turning **Allow calls** off, or removing the voice key, ends any call in progress. A person whose Tools you override keeps their own setting.

What you accept by switching it on:

- **Audio goes to OpenAI directly.** During a call the person's browser sends their voice straight to OpenAI and plays OpenAI's voice back; it does not pass through your server, so Vinci can neither record it nor see it. OpenAI also sees the person's IP address, as a phone company would. Vinci asks OpenAI not to store the session (`store: false`); OpenAI's API terms apply (no training on API data, abuse monitoring for 30 days).
- **What Vinci keeps.** Each request the bot handles during the call is a message in that bot's chat, marked as asked during the call, with the bot's answer. When the call ends the bot's model writes a short summary, which is the call's entry in the chat, with its length. The words of the whole call are held only in that person's Vinci while the call runs, sent once to the bot's model provider to write the summary, and then dropped: they are never saved. To notice a goodbye, the last few lines also go to one of your model providers after each reply the voice gives on its own; that is not saved either. No audio is ever kept.
- **What it costs.** OpenAI bills the voice key by the minute while a call is connected (a little over a minute for a minute of call; the delegated requests cost what the bot's own model costs, as chat messages do; to notice when the person says goodbye, each reply the voice gives on its own is followed by one short yes/no question about the last few lines to a classifier or the cheapest model of your model providers). The limits are in minutes, never money: one call at a time per person, the call ends by itself at the maximum length (the voice warns a minute before), and a person who used their daily minutes cannot start another call until the next day. Use a voice key with a spending limit.
- **Approvals stay on the screen.** When the bot needs an OK for something it does during the call, the voice says so and the same approval card appears on the call screen; the person taps it. The same goes for another bot the called bot asks for help during the call: while it waits on that bot, that bot's approvals in that conversation appear and are named by the voice. Approvals of other bots' unrelated work never do. A spoken "yes" never approves anything.
- **The nightly backup ends calls.** The backup stops each person's Vinci for a few seconds while it copies their data (at 03:00 server time unless you set `BACKUP_TIME`), so a call running at that moment ends as lost, and its summary may be missing. Pick a time nobody calls; the backup does not wait for calls, since one can last up to two hours.
- **Networks.** A call needs the browser to reach OpenAI over WebRTC (UDP). Some strict company networks block that; the call then fails to connect. Nothing on your server needs opening.

**Give this to your agent:** nothing; calls are switched on in the panel only.

## The admin panel's provisioner

The admin panel adds, disables and removes people through the provisioner, a small service in the stack. It runs exactly the same `bun deploy.ts apply` as you do by hand, one change at a time, and answers only the hub, with the secret `PROVISIONER_TOKEN` from `.env`, on a network only the two share. It cannot do anything else: no other Docker commands, no backups, no purges.

A change waits only for that person's Vinci to start, so another person's broken container does not block it. If a change fails, an add or a switch-on is undone in the API, so you can simply try again (a failed add keeps its id until `purge`, so the next try gets a new one); a switch-off or removal stays done, so the login stays gone. The panel and `bun deploy.ts apply` by hand never run at once: whichever comes second stops with *Another apply or admin panel change is running* and can be repeated a minute later.

> [!WARNING]
> The provisioner holds the Docker socket, which is full control of the server. A flaw in the provisioner, or anyone who gets `PROVISIONER_TOKEN` and can reach it, could take over the server. Only the hub can reach it, so the hub is now part of what protects the server: keep images current and keep `.env` readable by root only. To turn the panel's user changes off, stop it with `docker compose stop provisioner`; the panel then cannot add or remove people, and `bun deploy.ts apply` by hand still works.

**Give this to your agent:**

> On `root@<server>`, in `/opt/vinci`, check the provisioner: `docker compose ps provisioner` must be healthy, `docker inspect vinci-provisioner-1` must show `ReadonlyRootfs` true, `CapDrop [ALL]`, no `CapAdd`, no `PortBindings`, and only the network `vinci_provisioner`; `docker network inspect vinci_provisioner` must list only the hub and the provisioner. Report `docker compose logs provisioner --since 1h` without secrets. Change nothing.

## Set model API keys

The admin sets provider keys once, in `/opt/vinci/.env`. Every person's Vinci gets them:

```sh
ANTHROPIC_API_KEY=sk-ant-...
OPENAI_API_KEY=sk-...
```

Supported: `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, `MISTRAL_API_KEY`, `GROQ_API_KEY`, `XAI_API_KEY` and `DEEPSEEK_API_KEY`. Leave a line empty to skip that provider. After a change, restart the daemons:

```sh
docker compose up -d --wait
```

This restarts only the containers whose settings changed: every person's Vinci, not the hub or the web app.

Bots cannot read these keys: their commands run in the person's sandbox, which does not have them ([what a bot can reach](#what-a-bot-can-do-and-reach)). Every person's Vinci uses them, though, so use keys with a spending limit.

An advanced user can also add their own key in Vinci, **Settings → Models** (see [What people see](#what-people-see)); you can do it for anyone in the panel. Theirs wins over the shared one.

Do not use a Claude or ChatGPT subscription login for the team. The providers' terms do not allow one subscription to serve several people.

**Give this to your agent:**

> On `root@<server>`, set the `<provider>` API key for Vinci: read it from `<where you keep it>`, write it as `<VARIABLE>` in `/opt/vinci/.env` without printing it, then run `docker compose up -d --wait` in `/opt/vinci` and confirm every `vinci-daemon-*` container is healthy.

## Voice

People can talk instead of typing in the web app's chat box, and hear the bots' replies read aloud. Both use one OpenAI API key, which you set once for everyone:

1. In the admin panel open **Global settings → Tools**.
2. Paste the key in **Voice → OpenAI API key for voice** and press **Save**.

Every person whose Tools follow global gets it within seconds, and the buttons appear the next time their app checks (within a minute, or on reload). Without a key nobody sees the microphone or the read-aloud buttons. **Remove key** takes them away again. Under **Read aloud**, **Read-aloud voice** picks the voice that reads replies (Cedar by default); it applies from the next reply read aloud. The key is separate from the model keys: an install whose bots use Anthropic, xAI or any other provider can still offer voice, and an OpenAI model key in `/opt/vinci/.env` is not used for it. A key saved before reading aloud existed is the same key: nothing to do.

Who can see the key: nobody. Each person's Vinci keeps it encrypted with the other secrets; the apps only learn whether a key is set, and neither a person's device nor a bot can read or change it (a device that tries gets *Your admin manages this*). Only you set it, in the panel; to give one person a different key, override their Tools there and set it on their page.

What it costs: OpenAI bills the key for every recording, by its length, and for every reply read aloud, by the length of the speech. A recording stops by itself after 5 minutes; a reply longer than about 6,000 characters (after code is left out) is not read aloud. Use a key with a spending limit, as for the model keys.

Privacy: a recording goes from the browser through the hub to that person's Vinci, which sends it to OpenAI's transcription service (`gpt-transcribe`; the language is detected, so Portuguese and English both work) and hands only the text back to the browser. A reply to read aloud goes the same way to OpenAI's Realtime API (`gpt-realtime-2.1-mini`), and the speech streams back to the browser as it is made. Vinci keeps no recording and no audio: each is held in memory for that one request and dropped, and neither the audio nor the text is written to any log or to the audit trail. The browser plays the speech and keeps nothing either. OpenAI's own data policy applies to what it receives.

What people do with the microphone: press it, allow the browser to use it the first time, speak, then press **Stop** (the square) to transcribe or **Cancel** (the ×, or Escape) to throw the recording away without sending anything. While the text is being made the chat box stays editable. The text goes where the cursor was, replacing a selection, with a space before it when it lands right after a word; a second recording goes in at the new cursor. If something goes wrong they see why: the microphone was not allowed or not found, the recording was too long, OpenAI refused the key (check it here), or the transcription failed (try again).

What people do to listen: each bot reply has a speaker button (on a phone, in the reply's ⋮ menu) that reads it aloud and turns into a stop button while it plays. The loudspeaker button next to the microphone (**Read new replies aloud**) reads each new reply of that chat as soon as it is finished, while they keep typing or dictating as usual; a short message confirms each switch. It stays on while the chat is open and turns off when they leave the chat or reload the page. Sending a message, pressing stop or starting the microphone stops the speech. The speech is in the reply's language (Portuguese is asked for with a European accent), and it is made for the ear: code is described instead of read, long lists and tables are summed up, and links are named by their site. The chat still shows the whole reply. If it fails they see why: OpenAI refused the key, the reply is too long, too many at once, or the browser blocked the sound. Only the web app and the installed web app have these buttons; the phone and desktop apps do not yet.

## The admin panel

Open `https://<your team host>/admin` and log in as usual. Only admins see it; an admin does not need to be a user and has no workspace of their own.

- **Users** lists everyone with their workspace state. Add a user with a name and email; open one to manage them.
- For one user, **Bots** and **Settings** show the same forms the user sees in their own app, saved straight to that user's workspace. A person's **Settings** has no *General* tab: notifications, where they go, and appearance are the person's own choices, made in their app. **Devices** lists the browsers and phones they signed in with; revoking one signs it out. Below it, **Rate limits** sets how much that person's Vinci accepts before it answers *too many requests*: requests per minute from each device and in total, pairing attempts per minute, and requests and live updates at the same time. Each field shows its default and its allowed range, and the person's Vinci refuses a value outside it. Limits are per person, not part of global settings; each save is recorded in **Activity**. People can't change their own limits.
- **Advanced user** (a switch on the person's page) shows them the advanced settings in their own app; see [What people see](#what-people-see). Off for everyone until you turn it on, and recorded in **Activity** as `users/advanced` `on` or `off`.
- Adding a person also creates their login account, and the panel shows their password once, with **Copy**: give it to them, since it is not shown again. **Reset password** on the person's page asks first, then shows a new one the same way; the old password stops working and every browser signed in as that person is signed out within 5 seconds, open chats included, and their devices are removed, so their notifications stop. See [Passwords and logins](#passwords-and-logins). **Remove user** also deletes their login account, except for an admin from the admin list, who keeps it to open the panel. Turning sign-in on for someone who has no login account yet (a person added before the switch to passwords) creates it and shows its password. If the accounts service does not answer, the panel says so and nothing changes. The first admin gets their account at install, not from the panel.
- **Turn off sign-in** ends all of the person's logins and stops them from logging in; turning it on again lets them log in with the password they had. **Remove user** removes their login and stops their workspace; their data stays on the server (deleting it is `bun deploy.ts purge <id>` on the server).
- **Global settings** edits the template workspace: the team's default settings and the suggested bots. Each person follows each section or overrides it; see [Global settings and suggested bots](#global-settings-and-suggested-bots).
- **Admins** lists who can open the panel. Add or remove admins there; the last admin cannot be removed.
- The line at the bottom of every panel page, such as *Vinci 0.2.0*, is the version the install runs: the release, followed by the short commit, such as *Vinci 0.2.0 (48c774c)*, when the images are a `main` or branch build instead of exactly that release. Select it to copy it into a bug report. Only admins see it: the app, the login page and every public response show no version. During an upgrade it shows the hub's version. On the server, `bun deploy.ts status` prints the same version on its first line.

The panel never pairs a device and never acts as the user in a chat. It can read a person's conversations (see [Reading a person's conversations](#reading-a-persons-conversations)) but cannot send messages, answer approvals or questions, react, stop, clear or change anything in a chat.

- **Conversations** shows a person's chat with each of their bots, read only: search (press Enter), older messages as you scroll up, and **Refresh** for anything new. Details below.

- A bot's **Routines** and **Todos** belong to the user. The panel shows them but cannot add, change, run or delete them.
- Provider sign-ins with a Claude or ChatGPT account are left out: they would put the admin's own account in someone else's workspace. Enter an API key instead.
- A bot's **MCP servers** tab has **Edit as JSON**: the servers only that bot uses, in the usual `mcp.json` format (`{ "mcpServers": { … } }`), one or many at once. Each server is a `url` (with `headers`) or a `command` with `args` (and `env`). The `url` is `https`, or plain `http` only for an internal service whose IPv4 address and port are in `VINCI_INTERNAL_ALLOW` (`http://172.17.0.1:48290/mcp`, port 80 when omitted; a name such as `localhost` is refused). A header is sent whole: type `"Authorization": "Bearer <token>"` in `headers`. A secret's hosts are names, never IP addresses, so for an internal service type the value instead of using `secrets.NAME`; names are lowercase letters, numbers and dashes. Values you type in `env` and `headers` are saved encrypted, and the editor then shows a reference (`mcp.…`) in `envCredentials` or `headerCredentials` instead: leave it to keep the value, or type a new one (in `headers`, or right there in place of the reference: anything that is not `secrets.…` or `mcp.…` counts as a typed value). An error names the server and the field to fix. `secrets.NAME` uses a secret the person already has (a header secret only for its allowed hosts). Saving replaces the whole list and reconnects the bot's servers; shared servers from Sources are not in it. Only the panel can save it: the person's own app answers *Your admin manages this*.
- MCP servers that need a browser sign-in can be added, but the sign-in itself is not in the panel: the provider would send the browser back to your own login, not the user's Vinci. The user signs in from their own app.
- The app has no form to add a secret (a bot asks for one in chat), so neither does the panel. Secrets the user added show in **Settings → Secrets**, and you can remove them there.
- A bot's commands see only a placeholder for each secret. The person's Vinci swaps in the value only over HTTPS to the secret's allowed hosts. Whatever those hosts send back has the value replaced by the placeholder again, at any size: in the body (also when compressed with gzip, br, deflate or zstd; another compression is refused), in headers such as a redirect's address, and in the forms a value is usually echoed in (URL-encoded, base64, inside a Basic sign-in). A host that changes the value some other way before sending it back can still hand it to the bot, so give a secret only hosts you trust with it. Uploads and downloads of any size stream through without being held in memory, and the proxy answers only the person's own bots (it listens inside their Vinci, reachable from their sandbox). Images built before the Bun 1.4.4 pin refused every such request with *Proxy authorization required*, so secrets work only after you upgrade to an image from that pin or later.

A user whose sign-in is off shows *This workspace is stopped because sign-in is off*: turning sign-in on starts it again. A workspace that is stopped for any other reason, or still starting, shows *Can't reach this user's workspace*; use **Try again** once it runs.

### Passwords and logins

Each login is a Laravel session the API keeps in PostgreSQL, one per browser; the hub checks it with the API on every request. What ends a login, within 5 seconds and open chats included:

- **Sign out** in the person's own menu: that browser's login, also any copy of its cookie.
- **Change password**, the person's own (avatar menu → **Settings** → **General**; for an admin who is not a user, **Change password** in the panel's header): the current password, then a new one of at least 12 characters. The person's other logins end, and so do the tokens of every MCP client and `vinci:mcp-token` job of theirs; the browser they changed it in stays signed in. Admins change their own password the same way.
- **Reset password** on a person's page: all of their logins, their devices (so their notifications stop) and their OAuth tokens for the data MCP, and the new password shows once.
- **Remove user**: their login account, all of its logins, their devices and its OAuth tokens. **Turn off sign-in**: all of their logins, and their OAuth tokens for the data MCP; the account and its password stay, but the login page refuses them like a wrong password until sign-in is on again.
- A login ends by itself in the browser 7 days after the login (or after the last page it got from the Laravel API itself: an app's consent page, a file download); using Vinci does not extend it. On the server the login ends 7 days after the person's last request to the Laravel API itself (a login page, a consent page, a file download, the Files library, the data model); the hub's checks only read it and do not extend it, so a copied cookie stops working then at the latest.

Wrong passwords lock an email for a while: 5 from one address in a minute, or 20 from any addresses in an hour; wrong current passwords at **Change password** count toward the hourly limit. The login page names how long. To lift every lock at once: `docker compose exec -T api php artisan cache:clear` in `/opt/vinci` ([Troubleshooting](troubleshooting.md#the-login-page-says-too-many-attempts)).

The first admin's password comes from `vinci:user` on the server, printed once ([install, step 7](install.md#7-start-vinci)). With [cloud-init](install.md#install-with-cloud-init) it is in `/opt/vinci/admin-password` until that admin changes it: any admin's change of their own password has the provisioner delete the file. `vinci-install` run again never resets that password.

### Reading a person's conversations

An admin can read every conversation a person has with their bots, read only, in the person's **Conversations** tab. It goes through the same private door as the forms; the admin never pairs a device or uses the person's own address.

**What you can read**

- One chat per bot. Hidden and muted chats are listed too.
- The messages, photos (click to enlarge) and files (click to download), tool calls with the approval asked and its answer, answers to the bot's questions, and silent turns, as they happened. Scroll up for older messages.
- A subagent run: click its card to read what it did. A private conversation between two of the person's bots: click the bot's name in *Messaged …* to read it.
- An artifact: click its card to open it read only, at the version that message made. **Version** lists the other versions the bot keeps; pick one to see it. It looks as in the person's app, but nothing you tick, type or pick is saved, and you can't rename or restore it. Closing the pane forgets what you changed. Outside content is off until you load it (next part).
- What waits for the person: an approval a bot asked for shows as **Waiting for approval** with the command or tool and what it would do; a bot's question shows as **Waiting for an answer** with its text and choices (a secret question names the secret, never a value). Only the person can answer, in their app; the panel has no buttons for it.
- Search: type and press Enter. It searches every chat of that person; a hit opens the chat at that message. Like the app's search, it looks at recent messages first, so an old match may need a more recent word.

**Outside content stays off until you load it**

The viewer loads nothing from outside servers on its own. A picture in an artifact or a message whose address is on another server shows as a grey box with its description, a reaction GIF shows as its emoji, and a page (an HTML artifact, or a page in a message) shows without its scripts, links and inner frames. Where that happened, a line says *Outside content is off here. Loading it can be used for tracking, analytics and spying on who opens this.* with a **Load outside content** button. A picture from outside tells its server your IP address, your browser and when you opened it; a page's script can do the same through a network probe (WebRTC) that no browser setting blocks inside the page, which is why scripts are off too.

Press **Load outside content** only when you need to see it. The hub records the click first (one row, *Loaded outside content*, with the person, the bot and the conversation), then that one artifact or message loads as in the person's app: its pictures load, and a page runs its scripts in the app's sandbox (it still cannot make requests, open windows or post forms; only the WebRTC probe and sending its own frame to an address get out, and the panel then closes the page and says so). Nothing is remembered: closing the pane, picking another version or opening the chat again turns it off. If the hub cannot record the click, nothing loads and the panel shows an error.

Without scripts a page can still be clicked, but a link inside it no longer opens: the app refuses any address in a page's frame, so the panel closes the page instead.

**What leaves no trace**

Reading changes nothing the person sees: nothing is marked read, unread counts, order, pins, hidden and muted flags stay as they were, and no bot runs or notifies anyone. The panel reads when you open a chat, scroll up or press **Refresh**, never in the background.

**The audit trail**

Every read is recorded with your email, the person, the bot and the conversation, never the content: one row when you open a chat, press **Refresh** or load older messages, one per chat searched, one per file opened, one per artifact version opened, one for the waiting approvals and one for the waiting questions when something is waiting (opening a chat with nothing waiting adds no row for them), one each time you press **Load outside content**, and one when the person's Bots tab reads their routines or todos. See them under [Activity](#activity). If the hub cannot record a read, it refuses the read: the panel shows the chat or file as failed, and nothing is shown unrecorded.

**What the panel does not show (known gaps)**

- A reply still being written appears after **Refresh**; so does an approval or question asked after you opened the chat.
- Links show without a preview or a site icon. A preview is fetched live by the person's Vinci each time (it stores none), so showing one would make their workspace fetch an address of your choice, and the preview's picture and the icon would load in your browser from outside sites. Previews were removed in the wave 3 review for that reason, and stay off.
- A page without its scripts may look incomplete (charts drawn by script stay empty and the frame keeps a fixed height; it still gets the panel's colours). The notice shows on every page that has script, since the panel cannot tell what a script would do without running it.
- After **Load outside content**, a picture address can point at the panel's own read addresses, so your browser makes that read as you: it shows nothing to the bot, but a file read through it is recorded as yours.
- **Cleared history is gone.** When the person clears a chat, its messages, files, subagent runs and private conversations are replaced by an empty chat; only the routines, todos and the latest version of each artifact carry over. You then see the same as the person.
- The template workspace has no conversations with anyone.
- There is no export.

**Give this to your agent:**

> On the Vinci team install at `https://<team host>`, I'm an admin. Open `/admin`, add user `<name>` with email `<email>`, then on their page create a bot called `<bot>` with model `<model>` and these instructions: `<text>`. The panel shows their password once: tell me it is there, without repeating it. Confirm the bot appears in their Bots tab.

## The app on phones and computers

People install the web app themselves and turn notifications on in **Settings → General → Notifications**; send them [Install the app on your phone and computer](install-app.md). There is nothing to set up: each person's Vinci makes its own Web Push key the first time a browser asks for notifications and keeps it encrypted in its own data, and it sends notifications to the browsers' push services (Google, Apple, Mozilla, Microsoft) over the public internet, which daemons already reach. A backup and restore keeps the key, so installed apps keep their notifications.

## What people see

Admins see **Admin panel** in the user dropdown at the bottom of the sidebar. It opens `/admin`; the hub checks admin access on every request. **Back to app** in the admin header returns to `/rooms`.

The app a person opens is simpler than the one a single owner gets: it hides what most people never need. Hiding is not a permission; the panel always shows you everything, whatever a person sees.

**Everyone sees:** appearance, the Enter key and notifications; sidebar sections, pin, hide and mute; artifacts and every chat action; a bot's replies without its steps (no tool calls, thinking or *N steps* line), and while it works a plain status line such as *Gathering data* or *Searching the web*, in their app's language, never a tool's name, query or file; approvals while they wait (once answered, or expired, nothing of them stays in the chat). Hiding the steps is the app's: their device still receives them, and the phone app still shows them; answering a bot's questions, a secret included; routines and todos; resetting a chat; removing their own devices and stored secrets; creating and deleting bots; a bot's name, handle, avatar, instructions, *Also read the shared instructions*, skills, *Use shared plugins*, shared MCP servers on and off, adding MCP servers from the presets and removing them, MCP sign-in with their own account; and a bot's main and fallback model and reasoning, from the providers you configured. **Settings → Tools → Approvals**: which tool calls ask them first, per MCP server and per tool, and *Trust this server* (see [Approvals](#approvals)).

**Only an advanced user (or an admin) sees:** a bot's steps, the tool calls and thinking behind each reply; **Settings → Chat**'s workspace settings (new messages while a bot works, hiding tool calls and thinking, GIFs); **Settings → Models** (adding a provider key, subscription sign-in, sign-out, *Replace a model across bots*); the Jev key in **Settings → Tools**, only while you have overridden their Tools (to give one person their own key, override their Tools in the panel and set it there); **Settings → Sources**.

**Nobody sees (you set these in the panel):** a bot's mode (Read only, Normal, No questions); approval rules and the approval timeout; how bots use secrets; **Settings → Server**; the desktop app's connection settings; *Create pairing PIN*; the avatar and chat lab links.

New bots a person creates start at **Normal**, the app's default: they follow the person's [approvals](#approvals), so commands and file edits in the sandbox and read-only tools of the servers Vinci ships run without asking, and the bot asks before a tool that changes something. Choose **Read only** in the panel for a bot that may change nothing, or **No questions** for one that never asks. The upgrade that brought these three modes moved **Ask first**, **Sandbox** and **Auto** to **Normal**, and **Full access** to **No questions**: a bot that was on **Ask first** no longer asks before each command in the sandbox.

**A bot's page waits for one click.** An HTML page a bot makes (an artifact or a page in a reply) that has script shows without it, under *This page's code is off until you run it…*, until the person presses **Run page**; that browser then remembers that exact page, and a changed page asks again. Script in a page can tell an outside server that someone opened it (WebRTC and Chrome's early connections, which no content rule stops), and a bot tricked by a web page could write one. Artifacts built from blocks (charts, lists, checklists), pictures and GIFs load as before. On the web and in the desktop app; the phone app's pages still run at once. A page never reaches the app's cookies, storage or the hub, and since this change cannot open any address in its frame either.

**Refused for everyone, advanced or not:** each person's Vinci itself refuses a few security settings from any of their devices, so these hold even in an old browser tab or the phone app: changing a bot's mode, approval rules, the approval timeout and the approval defaults that come with global settings, how bots use secrets, changing or removing a global secret, adding an MCP server that runs a command on the server (the presets are web addresses and work), editing a bot's MCP servers as JSON, and rate limits. They answer *Your admin manages this*. You change all of them in the panel (rate limits on the person's **Devices** page). A bot can't add a command MCP server for them either.

A settings section that follows global shows *Managed by your admin* above the values, which can't be changed there: its add, remove, edit and **Save** buttons are hidden, and Tools shows only whether a Jev key is set; **Approvals** above it stays the person's own and always editable. The panel's sections that follow global hide the same buttons; there Tools still shows the approval rules and timeout, with the Jev key's state instead of its field. Where a normal person can't open **Settings → Sources**, a bot's *Also read the shared instructions* and its empty skills list say your admin sets them instead of pointing there. An advanced user also gets **Change it for me** on Models, Chat and Sources (not on Tools or Secrets, which only you override): that section becomes **Overridden** for them (you see it in the panel and in **Activity** as `sections/overridden`, by their email), they can edit it, and later global changes leave it alone until you use **Back to global**. **Settings → Secrets** is the exception: it always lists every secret, global ones marked *From your admin*, and the person can remove their own whether or not the section follows global.

The switch, and a section you switch back to global, reach the person's open app within about a minute, or when they load it again. Phone and desktop apps that don't load the web app still show everything (see the team workspace notes); the security refusals apply to them too.

## Global settings and suggested bots

Besides one Vinci per person, the server runs one more: the **template workspace** (`daemon-template`, volume `vinci_data-template`). Nobody logs into it and it has no login account. `apply` always keeps it running; you never add it by hand. It holds two things:

- **Global settings.** Its settings are the team's defaults, edited in the admin panel with the same forms as a person's. There are five sections: Models (provider API keys and the model for new bots), Chat (busy mode, hide tool calls, GIFs), Tools (approval rules and timeout, the Jev key, the [voice](#voice) key and [calls](#calls), and the approvals, which become everyone's approval defaults), Secrets and Sources (shared skill, instruction, plugin and MCP folders, and the files in its `~/.agents`).
- **Suggested bots.** Its bots are offered when you add a person.

For each person, each section either **follows global** or is **overridden**:

- Chat, Tools, Secrets and the model for new bots are read from the template: a user who follows one of them uses the template's values the next time their Vinci needs them. Nothing is copied, so Chat, Tools and Secrets are never *pending* or *failed* (Models still can be, for its provider keys), and a user whose Vinci was stopped or restored gets the current global values as soon as it runs. A save on the template reaches running Vincis within seconds (the hub tells them), and within a minute at most if that message is lost.
- Models' provider API keys and Sources are still copied: saving one on the template copies it to everyone who follows that section, within seconds.
- A new person follows every section, and gets the template's values before *Add user* finishes.
- While a person follows a section, the panel cannot change that section for them (the hub answers `409 SECTION_FOLLOWS_GLOBAL`). Switch the section to *overridden* to edit it for that person. For Chat, Tools, Secrets and the model for new bots, overriding starts from the global values they had a moment before, which become their own; later global changes leave them alone. For the copied parts their current values stay.
- **Back to global** for Chat, Tools and Secrets switches at once: the user reads the global values again, and nothing of theirs is removed. Their own values stay underneath, unused while they follow global; the next override starts from the global values again.
- Switching Models or Sources back to *global* copies the template's values in again, replacing theirs: for Sources it replaces their `~/.agents` folder, for Models it signs out API keys the template doesn't have. The panel lists exactly this before you confirm, including a stored provider entry with an empty key, which the copy also removes. A provider whose key is in the person's own `models.json` is listed as *Global's key will be used instead*: the template's stored key takes over, and the file itself is not changed. Not listed, because global never carries them: account sign-ins (OAuth), which stay unless the template has a key for the same provider; and inside `~/.agents`, `node_modules`, `.git` folders and symlinks, which the replace removes. If the person's `~/.agents` is over 2000 files or 6 MiB, the list shows the Sources settings only and says the folder is too large to list; confirming still replaces the whole folder.
- Overriding a section while a copy to that person is running keeps the override: the copy skips sections that are no longer global.
- A person who is turned off catches up when you turn them on again.
- If a copy of Models or Sources fails (for example, the person's Vinci was restarting), the section shows *failed* with the reason. *Sync now* (`POST /admin/api/global/sync`) tries again.
- After an upgrade or a rollback the hub copies Models and Sources again by itself the first time it starts, as *Sync now* does, and **Activity** shows it as `global/sync` by `hub start`. Overridden sections are left alone. A plain restart (the nightly backup, removing a user, a server restart) copies nothing, unless someone was left *failed*. An upgrade restarts everyone's Vinci with the hub, so the hub first waits until the template and each person's Vinci answer, up to 2 minutes, and then copies; a copy that still fails is tried again up to 5 times. A person whose Vinci still does not answer then shows *failed*, the `global/sync` row says `502`, and the next hub start copies again. A person whose Vinci is stopped (not turned off) is skipped without failing the sync: their Models and Sources show *pending* until you start their Vinci and press *Sync now*. A person who is turned off catches up when you turn them on. A template file you edit by hand reaches people with *Sync now*.
- Secrets come in two kinds. **Global secrets** come from the template; they show *From your admin*, and the person can't remove or change them. **Their own secrets** are the ones they gave a bot. Following global and **Back to global** never touch them, and the person can remove each one in **Settings → Secrets**, whichever mode the section has. You see them by name on the person's **Settings → Secrets** and can remove them there, even while the section follows global. *How bots use secrets* stays yours alone.
- If the template has a secret with the same name as one of the person's own, the global one wins while they follow Secrets: bots get the global value, and the person's own value stays unused. Overriding their Secrets then replaces that own value with the global one: it is gone, with no warning. If a bot later asks the person for a global secret's name, their answer is not stored; the bot uses the global value.
- A user whose Secrets are overridden never gets a global secret's value from the template: the API refuses it. The global secrets they had when you overrode the section are copied to them, and later ones don't reach them. To take one away from one person, override their Secrets and remove it.
- A person whose Vinci `apply` creates empty follows every section, like one added in the panel: the first admin of the install, and anyone you add by hand later with `vinci:daemon`. Within seconds the hub copies Global settings to them, so a key you saved under Models reaches them with no click. People whose Vinci already had data when global settings arrived (an upgrade) start with every section *overridden*: nothing of theirs is replaced until you switch a section to *global*. `apply` marks in the API who it created empty, and the hub clears the mark once it has acted on it, so each person is made to follow global once: a restore later never puts anyone back on global.
- A bot form with no model to pick says why: no model provider is set up. In the panel it links to Global settings → Models, or to the person's own Settings → Models when they override Models. A person sees that their admin has not set up a model yet; an advanced person gets a link to Settings → Models.

Suggested bots: tick them in *Add user*, or copy one later from the person's page. A copy is a new bot of that person, with the same name, avatar, instructions, model, fallback, approval mode and the bot's own skill, instruction and MCP files. Conversations, routines and todos are never copied. The copy is independent: changing the template bot later does not change it. A copy does not start the bot: nothing calls a model until the person arrives. The first time the person opens the bot's chat on one of their devices, the bot starts once: it introduces itself and sets up the routines its instructions describe (for example "check the inbox every hour"). Opening the bot or its conversation in the panel does not start it. A copy fails if the person already has a bot with that handle, or if the bot's own files are over 2000 files or 6 MiB; the panel names each bot it couldn't copy, and a failed copy leaves nothing behind, so you can fix it and copy again. Links, FIFOs and hard links in the template bot's folder are never copied; the panel then says *Copied without files that are links or special files, which are never copied:* and names them.

What global settings cannot carry:

- Sign-ins with a Claude or ChatGPT account (OAuth). They are bound to one Vinci and stay where they are; only API keys are copied. A person who follows Models keeps their own sign-ins.
- `models.json` (a provider's address or custom models). A person added in the panel gets none. If your provider needs one (a gateway, a proxy, a local model), write it into each new person's `/data/pi/models.json` as uid 1000 and restart their container, as before. A key stored in Global settings → Models wins over the `apiKey` in a person's `models.json` for the same provider (the file itself is kept), and the *Back to global* list says so for that provider: if each person has their own key in `models.json`, leave that provider out of Global settings or keep their Models overridden.
- Files outside `~/.agents` in the template, and `node_modules` or `.git` folders inside it: a plugin that needs its dependencies must have them installed for each person. A shared folder path pointing elsewhere is copied as a path; the files there are not. After you change template files by hand, run *Sync now* for Sources: editing files does not trigger a copy. A Sources copy reaches each person's sandbox at once, with no restart: their bots' tools and MCP servers that run a command see the new `~/.agents` as soon as the copy ends. During the copy a bot sees each file either old or new, never half written, so a skill folder can briefly mix old and new files.
- Anything of a person's own bots. A global save never changes a bot's settings, skills or files.
- Notification and device settings, the theme and the Enter key: they belong to one person or one browser.
- Sign-ins to MCP servers that use OAuth: like provider sign-ins, each person signs in for themselves.
- Links inside `~/.agents`: a symlinked file or folder is skipped, never followed.

The template workspace is a full Vinci: 90-130 MiB of memory idle, like a person's; plan it as one more person. Back it up like a person: `bun deploy.ts backup template`. It can't be purged.

### In the panel

**Global settings** in the panel's top bar opens the template workspace with the same forms as a person's settings.

- **Settings** has the sections that can be shared: Models, Chat, Tools, Secrets and Sources. Saving one reaches every person who has not overridden that section: Chat, Tools, Secrets and the model for new bots are read from the template, provider keys and Sources are copied in the background.
- On a person's **Settings**, each of those sections says **Global** or **Overridden**. A global section is read-only there. **Override for this person** makes it editable with the person's own values. **Back to global** on Chat, Tools and Secrets switches at once, since nothing is lost. On Models and Sources it first shows what that person would lose: what will be removed, what will be replaced with the global value and what will be added, by name only (never a key value), or says that nothing will be lost. Confirm replaces the person's values for that section with the global ones. If the person's workspace or the global settings don't answer, the list can't be shown and there is nothing to confirm. If anything changed after the list was shown, the switch is refused and the list reloads. A turned-off person's Vinci is stopped, so their sections can't be switched back to global from the panel until you turn them on again.
- *Copying the global values…* means a copy of Models or Sources is running. *Couldn't copy the global values* shows the reason and a **Try again** button.
- **Models → Model for new bots** is the model (with its reasoning level and fallback) that a bot starts with when someone creates one, in their app or in the panel. They can still pick another of the configured models. It goes with the Models section: a person who follows Models uses yours, one who overrides it keeps their own (set in the panel on their **Settings → Models**). With none set, or when the chosen model is not offered to them, the form starts with the newest model, as before. A model is not checked when you pick it, only offered in the form when that person's Vinci has it.
- **Suggested bots** are bots you create in Global settings with the usual bot form. In a team install that form has **Also read the shared instructions** (the bot's Instructions tab) on for a new bot, and so does a bot a person creates: every bot reads the shared instruction files in Sources unless someone turns it off. A copy keeps the switch as the suggested bot has it, so turn it on in each suggested bot made before this change; bots people already have are not changed. Creating or editing a bot in the panel never starts it (no model call): it starts the first time the person opens its chat. **Add user** lists them, all ticked; the ticked ones are copied to the new person. On a person's **Bots**, **Add from suggested bots** copies more later. Copies are independent: changing a suggested bot later does not change anyone's copy.
- **Sync status** shows, per person, which sections they override and whether the last copy failed. A person whose sign-in is off shows *Sign-in off* instead of *Syncing*: their sections catch up when sign-in is turned on. **Sync now** copies Models and Sources again.

**First setup, in this order:** in Global settings add a model provider's API key under Models first (people then need no sign-in of their own, and without one nobody's bot form has a model to pick), set the other sections, create the suggested bots, then add people with the bots each should start with. People added by hand already follow every section, so whatever you set reaches them too; give them suggested bots with **Add from suggested bots** on their **Bots**.

**Give this to your agent:**

> On the Vinci team install at `https://<team host>`, I'm an admin. Open `/admin`, go to **Global settings → Settings → Tools** and set the approval timeout to `<minutes>`. Then open **Sync status** and confirm no person shows *Sync failed*; for any that does, open them, read the error and use **Try again**. Finally open user `<name>`, confirm their Tools section says Global and shows the new timeout.

## Activity

**Activity** in the admin panel lists what admins read and changed, newest first: when, which admin, what happened, whose workspace (or *Global settings*), and the bot (by name, or the start of its id once deleted) and conversation when there is one. Filter by admin, person and kind (reads or changes); click an admin or a person in a row to filter by them; **Load more** shows older rows. A person's page has an **Activity** button that opens the list for that person. Nobody can edit or delete a row in the panel, and reading the list is not itself recorded.

What is recorded, one row each, never content or values:

- Reads: a conversation list, history or search, a person's routines or todos, a file opened, and **Load outside content** pressed in a conversation.
- Changes: a person added, renamed, their sign-in turned on or off, or removed; an admin added or removed; a settings section switched to global or overridden; a global sync; suggested bots copied; and every save in a person's or the template's settings and bot forms, recorded as the form's action (for example `secrets/save`) and the bot it names. What was typed into the form, an API key or a secret value included, is never stored. A refused attempt is recorded too, with its status.

The rows live in the API's database (`audit_entries`). Restarts, upgrades and `apply` keep them, [nightly backups](#backups) include them with the database, and `purge` keeps a removed person's rows. If the hub cannot record a row, a read is refused, and a change still happens and the hub logs `The audit trail could not record a change; the change stands` (refusing a change that was already made would only make you make it again). The hub also writes each row to its log as a `hub-audit` line, as before; that copy goes with the hub container.

To read the newest rows on the server without the panel (read only, safe while everything runs; times in UTC):

```sh
docker compose exec -T postgres psql -U vinci -d vinci -c "SELECT created_at, admin, kind, action, detail, user_slug, status FROM audit_entries ORDER BY created_at DESC LIMIT 20"
```

A row takes a few hundred bytes: 10,000 rows, a busy month for a small team, are a few MB, so a year stays small. Nothing is pruned. To remove old rows by hand:

```sh
docker compose exec -T postgres psql -U vinci -d vinci -c "DELETE FROM audit_entries WHERE created_at < '2026-01-01'"
```

## Set up bots, skills and tools for a person

Users can do all of this themselves in the app, and an admin can do it for them in the [admin panel](#the-admin-panel). For an assistant that hands questions to specialist bots, see [Bots that work together](bots-together.md). For files the forms do not cover, edit their volume:

| What | Where, inside the person's volume |
| --- | --- |
| Skills for all their bots | a folder per skill in `/data/home/.agents/skills/` |
| Instructions for all their bots | `/data/home/.agents/AGENTS.md` (a bot only reads it when instruction inheritance is turned on for it) |
| MCP servers for all their bots | `/data/home/.agents/mcp.json` or `/data/pi/mcp.json` |
| Skills for one bot | `/data/agents/<bot>/.pi/skills/` |

Skill and instruction changes show up within about 30 seconds. Files must be owned by the container user.

A bot can write its own folder, so a team install loads no plugins and no MCP files from it (`/data/agents/<bot>/.agents/plugins`, `.pi/plugins`, `.agents/mcp.json`, `.pi/mcp.json`): code there would run inside the person's Vinci, outside the sandbox. Put plugins and MCP servers in the shared places above, or set MCP servers in the panel. Vinci never follows a link out of the bot folders, and never reads a bot's FIFO, socket, hard-linked file, or skill or instruction file over 1 MiB: such a file is skipped and the bot carries on. An instruction file shows in the person's Vinci log as `Skipped a bot instruction file that links outside the bot folders, is not a plain file or is over 1 MiB`. A skill folder whose path leads out of the bot folders logs `Skipped a bot skill folder that links outside the bot folders.` `apply` and `restore` delete any hard link from the bot folders to Vinci's own files and print `Removed <path>: a hard link to a daemon file outside the bot folders.`

A skill whose `SKILL.md` can't be loaded (for example a header value with an unquoted colon) is skipped. **Settings → Sources** then lists it under *Skipped skills*, with the file and the reason, in Global settings and on the person's page. Fix the file; the list clears when you open Sources again.

**Give this to your agent:**

> On `root@<server>`, add the skill in `<local folder>` for all bots of Vinci user `<name>`: copy it to `/data/home/.agents/skills/<skill name>/` in their volume, owned by the container user. Don't restart anything. Confirm the skill appears in their bot's skill list within a minute.

### Approvals

What a bot may do without asking depends on what a tool call does, not on how it runs.

**A bot's mode** (its **Tools** tab, set in the panel): **Read only** may change nothing (it reads and searches files; no commands, edits or MCP tools). **Normal** follows the person's approvals below. **No questions** never asks.

**The person's approvals** (**Settings → Tools → Approvals**, for all of their Normal bots). For each call, in this order:

1. A choice the person made for this tool, or for its whole server: **Never ask** runs it, **Always ask** asks.
2. Otherwise your default for everyone (the same list in **Global settings → Settings → Tools**), tool before server.
3. Otherwise: a file edit in the sandbox runs, and so does a command, unless the person has a secret and the command would use it to change something outside (see **Commands that act outside** below); without a sandbox, in development or the desktop app, both ask; a tool that a server Vinci ships (Cloudflare, Linear, Notion, Sentry, matched by its exact address) declares read-only runs; any other tool of those servers asks; every tool of another server asks, unless the person chose **Trust this server**: then its read-only tools run too. Trusting a server is only ever the person's own act: your defaults carry **Never ask** and **Always ask** choices, never trust, and a bot can never trust a server. `bot_mcp_add` and `bot_note` always ask, whatever is chosen.

A server's read-only mark comes from the server itself (MCP's `readOnlyHint`), which is why Vinci only believes it for the servers it ships and for servers the person trusted on purpose. A tool without the mark counts as one that changes something.

**When a bot asks**, the card shows a sentence about the effect, written by Vinci, never by the bot: *Create issue “Fix login” in Linear*, or for a tool Vinci has no sentence for, *Use Search on Acme*, with its main arguments below. **Approve**, **Decline**, or **Don't ask again for this tool**, which saves **Never ask** for that tool in the person's approvals, for every bot of theirs (not offered for `bot_mcp_add` and `bot_note`). A question nobody answers is declined after the approval timeout (Settings → Tools), and the bot is told and carries on; nothing waits forever.

**Commands that act outside.** A command in the sandbox can't hurt the install, and only a secret lets it act anywhere else. So once a person has at least one secret, a decision model reads each command of their Normal bots before it runs, with the secret names and the hosts they are for. A command that stays in the sandbox or only reads (a `GET`, a search, a clone) runs. One that would send, create, change, delete, push, publish or pay somewhere outside (`curl -X POST` to a mail API, `gh issue close`) asks first, with the command on the card. That card has no **Don't ask again**, and a **Never ask** for commands (also one carried over from an old **Always approve** list) does not switch this check off: use an approval rule, or the bot's **No questions** mode, for work you never want asked. A person without secrets gets no check and no extra cost.

**Approval rules** (Global settings → Settings → Tools) are plain sentences, each with *Allow automatically* or *Ask first*: "ask before sending email", "never ask for Linear". The same model checks them on commands that could use a secret and, outside a sandbox, on tool calls; an ask rule always wins over an allow rule. Read-only MCP calls are never checked.

**Which model decides.** In this order: Jev with the key in Settings → Tools; else Jev or Clef, or another decision model, from a provider signed in under **Settings → Models** (Cloudflare Workers AI and OpenRouter carry Clef and Jev, an OpenAI API key carries its own); else the lowest-priced chat model of the bot's own provider. So it works with no setup, and a decision model makes it faster and steadier: about a third of a second per command, against one to two seconds for a small chat model. A provider whose cheapest model is very weak errs toward asking; sign in to one that carries a decision model if bots ask about plain commands. When the model fails, takes too long (5 seconds for a decision model, 15 for a chat model) or the command is longer than 8,000 characters, Vinci asks.

**Your defaults and theirs.** What you choose in Global settings → Tools becomes everyone's default within seconds, for people who follow Tools. A person's own choices win over yours and are never overwritten by a sync or by **Back to global**. Overriding a person's Tools keeps the defaults they last got.

**Accepted risk, for now.** The check reads the command, not what it starts. A script the bot wrote earlier (`python send.py`) or a command that hides what it does can still use a secret without asking. Give a bot only the secrets it needs, and limit each secret to the hosts it is for. More shipped servers and rules you lock for everyone come later.

The upgrade that brought approvals moved each bot's old **Always approve** list into the person's approvals, as **Never ask** for those tools, except MCP tools, which ask once more (answer **Don't ask again for this tool**).

### Create a bot for someone

Each person's Vinci has a private door: its owner socket, which only the server can reach. It accepts the same settings and bot changes as the app and the conversation viewer's reads, but nothing that sends chat messages, answers approvals or pairs a device. The admin panel uses it; use the panel when you can. Without the panel, call it from inside the person's container:

```sh
docker compose exec daemon-<id> bun -e 'const r = await fetch("http://localhost/rpc/bots/create", { method: "POST", unix: "/data/data/ipc/rpc.sock", headers: { "content-type": "application/json", "x-bots-protocol": "1" }, body: JSON.stringify({ json: { name: "Helper", handle: "helper", modelProvider: "anthropic", modelId: "claude-sonnet-4-5", thinkingLevel: "low" } }) }); console.log(r.status, await r.text())'
```

`200` and the new bot mean it worked. `403` means the door does not serve that action. Some models refuse `thinkingLevel: "off"`, so always send one. The full list of what the door serves is in [`api.md`](../../.agents/references/api.md#owner-socket-private-door).

Don't pair a device of your own into someone's Vinci instead: it can read and act as that person.

**Give this to your agent:**

> On `root@<server>`, in `/opt/vinci`, create a bot named `<name>` with handle `<handle>` and model `<provider>/<model>` for Vinci user `<id>`. Use `docker compose exec daemon-<id> bun -e` with `fetch` to `http://localhost/rpc/bots/create` over the unix socket `/data/data/ipc/rpc.sock`, headers `content-type: application/json` and `x-bots-protocol: 1`, body `{"json": {...}}` with `thinkingLevel` set. Don't pair a device. Confirm the reply is 200 and the bot appears in `bots/list`.

## What a bot can do and reach

A bot's tools (reading, writing and editing files, running commands) run in its person's sandbox, `vinci-sandbox-<id>-1`, never in their Vinci. The sandbox has the person's bot folders (all of their bots', read and write), their shared skills and instructions (read only), and nothing else of their data: no database, no keys, no Pi settings, no owner socket, no model keys in its environment, and it cannot see Vinci's processes. Commands run as an ordinary user. Secrets reach a command only through the secrets proxy, as before.

**Tools.** The sandbox has Bun 1.4.4, Node 24 with npm and npx, Python 3.13 with pip, venv and uv, git, curl, wget, jq, ripgrep, sqlite3, poppler (`pdftotext`, `pdftoppm`), zip, unzip, xz, bzip2, tar, file, less, patch, ps and the usual text tools (sed, awk, grep, find, diff). People attach files up to 10 MB (images, PDF, text, Markdown, CSV, JSON; the app refuses anything else, or bigger, before uploading, and makes large photos smaller first). Bots see images as images (an image over 8.3 megapixels, such as a photo the iOS app sends unchanged, is refused and the bot is told how to shrink it first, since decoding it could crash the person's Vinci) and read a PDF as its text; a scanned PDF has no text, so the bot is told to look at its pages as images, and a password-protected one needs a copy without the password. Word, Excel, zip and audio files cannot be attached. It has no compilers (gcc, make), no `gh`, no ssh client and no GnuPG: a package that must compile code while installing fails, and one with a prebuilt binary or wheel works. No file in it is setuid, and nothing runs as root, so `apt` cannot install anything.

**The bots' home.** `HOME` is `/home/bot`, the folder `bot-home` on the person's sandbox disk, shared by all of that person's bots and kept across restarts, upgrades and backups. Bots install there without root: `npm i -g`, `pip install --user`, `uv tool install` and `bun add -g` put programs in `~/.local/bin` or `~/.bun/bin`, which are on `PATH`, and they keep working after a restart. Download caches go to `~/.cache`, which backups leave out. A new home starts with Debian's shell files and a `~/.gitconfig` with no name or email, so `git commit` asks a bot to set its identity first. Another person's bots never see it, and the person's Vinci sees only an empty read-only folder there, so nothing a bot puts in it (programs, links) is ever read or run by Vinci. `/tmp` is still a 256 MB folder in memory that a restart empties, and programs cannot run from it. The home counts against the person's [disk limit](#disk-limits), together with the bot folders.

With a secret saved, every command's web requests go through the secrets proxy, and each tool trusts its certificate: curl, wget, git, Node (`fetch` and `https`), Bun, Python (`requests`, `httpx`, pip), uv and npm. A secret travels in a header or in the address's query (`?token=$NAME`), never inside a `user:password@` address or Basic login: the proxy does not swap those, so the destination gets the placeholder.

MCP servers that run a command (`"command": …` in an MCP file, or added in the panel) run in the same sandbox too, never in their Vinci: the Vinci starts one there for each bot that has it, when the Vinci starts (after a restart, an upgrade or a reboot) or when the server is added, and talks to it over the folder they share. The server sees exactly what the bot's commands see and nothing more, so it cannot read the person's database, keys or Pi settings. Two things follow, said plainly. First, **the person's bots can read such a server's `env` values, secrets included**: they run as the same user in the same sandbox (Sources → MCP files says so too). Put only keys there you would let that person's bots use; a key for a web service is better given as a secret with hosts, which bots use through the proxy without seeing it. Each bot runs its own copy of the server, and a server in the template's MCP file runs in the sandbox of every person who follows Sources, with the same `env` values: a shared API key put there can be read by the bots of every one of those people (also in plain text in their read-only `~/.agents/mcp.json`). Second, the server shares the sandbox's limits (512 MB, 256 processes). Measured on an x86 server, each bot's copy of `@modelcontextprotocol/server-filesystem` through `npx` takes about 110-190 MiB (`npm exec` stays running next to `node`) and `uvx mcp-server-time` about 70 MiB, so two bots with both servers leave the person's bots about 200-250 MiB of the 512 MB for their own commands; a sandbox peaked at 497 of 512 MiB while a bot installed packages. Raise `SANDBOX_MEMORY` if you give people such servers, and count it in the server's memory ([install](install.md#before-you-start)). A broken or hostile server can slow or block that person's bot tools until it stops, never anyone else's or the Vinci itself (the Vinci cuts off a server that floods it). Removing the server in the panel, or `bun deploy.ts apply` after `docker compose restart sandbox-<id>`, stops it and everything it started. The command must exist in the sandbox: its [tools](#what-a-bot-can-do-and-reach) (`npx`, `uvx`, `node`, `python3`, `bun` and the rest) or anything installed into a bot folder; otherwise the panel's MCP tab says *The command … is not installed in the sandbox where this MCP server runs*. The first start of an `npx` or `uvx` server downloads it into the bots' home (about 10 seconds for the filesystem server, up to a minute is allowed); later starts take about a second. Give an exact version (`@modelcontextprotocol/server-filesystem@2025.8.21`): an unpinned server changes under you. Servers find their command with the image's `PATH`, never a program a bot left in `~/.local/bin`, but the downloaded code stays in the bots' home cache (`~/.cache/npm/_npx`, `~/.cache/uv`), which those bots can change: like `env`, a command server is something the person's bots can tamper with. MCP servers over https are unchanged: their Vinci connects to them. Whatever the transport, a tool's text result reaches the bot cut like any other tool output: the first 2000 lines or 50 KB, then a line saying how much was dropped. A result of any size, even gigabytes, costs the Vinci about the same memory.

The sandbox is always there: `apply` gives every person and the template one, and there is no setting to run without it. If a person's sandbox is not running, their bots' tool calls fail with *Bot tools are off: the sandbox where they run is not running* after about 10 seconds, and nothing runs in their Vinci instead; `bun deploy.ts status` shows which one, and `bun deploy.ts apply` starts it again. If the sandbox stops while a command runs, that call fails at once with *The sandbox where bot tools run stopped during this tool call*; Docker restarts a crashed sandbox within a few seconds and the next call works. A sandbox stopped on purpose (`docker stop`, `docker kill`) stays stopped until `apply`. Plugins and MCP files inside a bot's own folder are not loaded ([set up bots](#set-up-bots-skills-and-tools-for-a-person)).

The Vinci itself still makes the model requests, connections to MCP servers over https and the secrets proxy's requests. From either container, bots reach the public internet (model providers, web pages, MCP servers over https) and DNS, and nothing internal:

| From a person's sandbox or Vinci | Reachable |
| --- | --- |
| Public internet and DNS | yes |
| The hub, on any of its networks | no: the hub opens connections to each person's Vinci, never the other way; the sandbox cannot even look it up |
| The person's own Vinci, from the sandbox | no: they share only a folder the Vinci owns and the sandbox reads |
| The web app, the provisioner, Caddy, the API, cloudflared | no |
| Other people's Vinci and sandboxes, and the template workspace | no |
| The server itself: SSH, Docker's gateway addresses, its public address, any other service on it | no |
| The cloud metadata service (`169.254.169.254`) | no |
| Private and internal ranges: `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `100.64.0.0/10` (Tailscale), link-local, multicast | no |
| IPv6 | no: people's networks have IPv6 off, so only public IPv4 goes out |
| A destination listed in `VINCI_INTERNAL_ALLOW` | yes, that address and port only |

The same holds for a bot's web requests through its Vinci's secrets proxy (what curl, git and Bun `fetch` use): the proxy looks up the name once, refuses with *The proxy does not connect to … : bots cannot reach internal addresses.* when any answer is internal (also a name that points at one, a redirect to one, or a name that changes its answer between lookups), and otherwise connects to exactly the address it checked. It allows the same `VINCI_INTERNAL_ALLOW` destinations.

The `firewall` container keeps this. Each sandbox is alone on its own network, named like a person's (a bridge `mv-d<9 hex>`), so the same rules cover it with no extra rule. It adds two named rule sets for people's networks to the server's firewall, `VINCI-DAEMONS` (in Docker's `DOCKER-USER`) and `VINCI-DAEMONS-HOST` (in `INPUT`); it changes no policy and no other rule, so it cannot lock you out of SSH. Its health check runs every 2 seconds: it puts back anything missing or moved and then reports the firewall unhealthy until the next check, and also when Docker or the kernel no longer send people's traffic through the rules. A person you add gets the same protection with no extra step. The rules stay in place when the container stops or restarts; a reboot clears them until the firewall starts again.

Nobody's Vinci starts without them. `apply` (and the admin panel) start the firewall first and stop with its message if it does not become healthy; Compose starts a person's Vinci only while the firewall is healthy. After a reboot or a Docker restart, when Docker starts every container at once, each person's Vinci first waits until the firewall rejects it (its log then says `Waiting for the firewall` and `The firewall confines this container after … ms`), so no bot runs before the rules exist. If someone deletes the rules while everything runs, bots can reach internal addresses until the next check, at most about 2 seconds; if they emptied the whole firewall, Docker's rules included, that check also stops all traffic out of people's networks until Docker restarts.

Check it with:

```sh
bun deploy.ts firewall status
```

It prints the firewall's health, its last check and the last problems its checks found (missing rules it put back, for example), and exits non-zero unless the firewall is healthy. `docker compose ps firewall` shows `(healthy)` too.

To let every person's Vinci reach one internal service anyway, such as a model server on your private network, name it in `/opt/vinci/.env` as `<IPv4>:<port>` (TCP), comma-separated for more than one, and run `bun deploy.ts apply`:

```sh
VINCI_INTERNAL_ALLOW=10.0.0.5:8080
```

The firewall and every person's Vinci restart (about 10 seconds), since each person's secrets proxy reads it too. It is empty by default. Allow only what every person may use: everything allowed is open to every bot, from the sandboxes too.

To check from inside a person's sandbox, where bots' commands run (it should print `public: 200`, then `blocked` for the metadata service, the server's SSH on the sandbox's gateway address, the hub, the person's own Vinci and a private address). It uses only the image's programs, not ones a bot left in its home:

```sh
docker compose exec -e PATH=/usr/bin:/bin sandbox-<id> /bin/bash -c 'gw=$(awk '\''$2 == "00000000" { print $3; exit }'\'' /proc/net/route); gw=$(printf "%d.%d.%d.%d" 0x${gw:6:2} 0x${gw:4:2} 0x${gw:2:2} 0x${gw:0:2}); curl -sS -o /dev/null -w "public: %{http_code}\n" https://example.com; for t in 169.254.169.254:80 $gw:22 hub:47192 daemon-<id>:47191 10.0.0.1:80; do timeout 4 bash -c "exec 3<>/dev/tcp/${t%:*}/${t##*:}" 2>/dev/null && echo "$t REACHABLE" || echo "$t blocked"; done'
```

And from inside the person's Vinci, which makes the model requests (`public: 200`, then `blocked` for the metadata service, the server's SSH, the hub and a private address):

```sh
docker compose exec daemon-<id> bun -e 'const gw = (await Bun.file("/proc/net/route").text()).split("\n").map((l) => l.split("\t")).find((f) => f[1] === "00000000")[2].match(/../g).reverse().map((h) => parseInt(h, 16)).join("."); const tcp = (host, port) => Promise.race([Bun.connect({ hostname: host, port, socket: { data() {} } }).then((s) => (s.end(), "REACHABLE"), () => "blocked"), Bun.sleep(3000).then(() => "blocked")]); console.log("public:", (await fetch("https://example.com")).status); for (const [host, port] of [["169.254.169.254", 80], [gw, 22], ["hub", 47192], ["10.0.0.1", 80]]) console.log(`${host}:${port}`, await tcp(host, port)); process.exit(0)'
```

`bun deploy.ts firewall remove` stops the firewall and deletes both rule sets and their jumps. Use it only when tearing Vinci down (see [Tear down](#tear-down)): the next `apply` puts them back.

**Give this to your agent:**

> On `root@<server>`, in `/opt/vinci`, check what bots can reach: `bun deploy.ts firewall status` must say `healthy` (report any problem it lists); `iptables -S DOCKER-USER` and `iptables -S INPUT` must each start with a jump to `VINCI-DAEMONS` / `VINCI-DAEMONS-HOST` for `-i mv-d+`, and the `INPUT` policy must be unchanged. From one person's sandbox and from their Vinci, run the two checks in the "What a bot can reach" section of `docs/install/admin.md`: public 200, everything else blocked. `bun deploy.ts status` must exit 0. Don't change `VINCI_INTERNAL_ALLOW` unless I name an address.

## Disk limits

Each person's bots write only to their own sandbox disk: a file system of `SANDBOX_DISK` (default `5g`) that holds their bot folders (the files people send in chats included) and their bots' home (`/home/bot`: installed tools, virtual environments and download caches). When it is full, bots get *No space left on device* from their commands and file tools, a file sent in the app gets *Your bots' disk is full*, and nothing else notices: the person's chats, settings and Vinci keep working (they live in the volume, not on the disk), and nobody else's data, the hub's [audit trail](#activity) or the backups lose any room. The person (or a bot) frees space by deleting files in the bot folders. Creating a bot for them (in their app, in the panel, a suggested bot copied to them, or a bot creating one) is refused with *No space left on your disk* and leaves nothing behind; try again once there is room. If a bot's folder cannot be made when their Vinci starts, that bot alone is unavailable (logged as `Cannot configure a bot at start`); their Vinci and other bots start. It comes back at the next start, or when its settings are saved. To free space from the server: `rm` in `disks/<id>/agents/…` or `disks/<id>/bot-home/…`.

A disk is the file `disks/<id>.img` in `/opt/vinci`, mounted at `disks/<id>`. It is sparse: it takes only what is written, so a new person's disk costs a few MB. `apply` creates it, mounts it, and on a server with systemd writes `vinci-disks.service`, which mounts every disk at boot before Docker starts anyone. The admin panel's **Add user** creates one the same way.

```sh
bun deploy.ts status       # each person's disk use; FULL at 95%, and the server's own free space
```

`status` exits non-zero when a disk is full or not mounted, or the server has less than 10% free.

- **More room for everyone:** raise `SANDBOX_DISK` in `.env` (for example `10g`; an install upgraded from before disk limits has no such line yet, so add it) and run `bun deploy.ts apply`. It grows every disk without stopping anyone. Shrinking is not automatic: a disk stays at its size, and `apply` says so.
- **What fits on the server:** the disks are promises, not reservations. People times `SANDBOX_DISK` should fit in the server's free space next to the system, images and backups; `apply` warns when they could outgrow it. With the 40 GB minimum and 5 people plus the template workspace, the default of 5 GB fits. Today a person's whole data is a few MB: almost all of it is chat history in the volume, and the bot folders hold what bots and people put there.
- **Files count too:** a disk holds about 650,000 files and folders per 5 GB (one per 8 KB), so millions of tiny files (a big `node_modules`) fill it like bytes do, and `status` shows `% of files`.
- **Freed space goes back to the server** at the next `apply` or boot (both trim the disks); until then it stays inside that person's disk.
- **Backups grow with the disks:** the nightly backup copies every person's bot folders (compressed), and keeps 7 daily and 4 weekly runs. A person adds at most their `SANDBOX_DISK` per run, less in practice. Empty space inside a file (a *sparse* file, such as one made with `truncate -s 1T`) stays empty in the backup and after a restore: it costs neither backup time nor room. Keep `BACKUP_KEEP_DAILY` and `BACKUP_KEEP_WEEKLY` in line with the server's disk ([nightly backups](#nightly-backups)).
- **After a reboot on a server without systemd**, nobody's Vinci starts until you run `bun deploy.ts disks mount` and then `docker compose up -d`: a Vinci never starts without its disk.

Docker keeps at most 30 MB of log per container (`docker compose logs` shows the newest), so nothing a bot prints can fill the server either.

**Give this to your agent:**

> On `root@<server>`, in `/opt/vinci`, run `bun deploy.ts status` and `du -sh disks/*.img`, and tell me whose sandbox disk is full or close and how much the server has free. Change nothing.

## Backups

**Backups hold every secret.** Each person's backup has their model keys (`auth.json`), their chats and their saved secrets; the saved secrets, in each person's rows file and in the database dump, are encrypted with `API_APP_KEY`, and the deployment files have `.env` with that key, the tunnel token, the provisioner token and the shared model keys. Anyone with a backup folder can read all of it. Keep backups readable by root only, and copy them only to a place you trust as much as the server.

### Nightly backups

The server backs itself up every night with a systemd timer. Turn it on once, in `/opt/vinci`:

```sh
bun deploy.ts nightly install
```

Expected: `Wrote /etc/systemd/system/vinci-backup.service`, `Wrote /etc/systemd/system/vinci-backup.timer` and `The nightly backup runs at 03:00 server time into /opt/vinci/backups`. Set `BACKUP_TIME=02:15` in `.env` before `install` for another time. A server that was off at that time backs up once when it starts. `bun deploy.ts nightly remove` turns it off and keeps the backups.

Each run writes one folder, `backups/<time>/` (UTC, such as `2026-11-13T030000Z`), with mode 700 and every file mode 600:

| File | What it holds |
| --- | --- |
| `<id>.tar.gz` | One person's whole volume and sandbox disk except their bots' download caches (`bot-home/.cache`, which npm, pip, uv and Bun fill again on the next install), for every person (disabled people too) and `template.tar.gz` for the template workspace. Someone removed is no longer backed up: back them up by hand before you remove them if you may need their data. |
| `<id>.rows.jsonl.gz` | The same person's rows in the database: bots, settings, saved secrets (encrypted with `API_APP_KEY`), paired devices, sidebar sections and bot activity records. With `<id>.tar.gz` it restores that one person. |
| `postgres.sql.gz` | The API's PostgreSQL database, dumped while it runs (nobody is stopped for it): the people and admins, login accounts and open logins (the `sessions` table: session ids in clear, useless without `API_APP_KEY`, which encrypts the cookie), every person's bots, settings, devices and saved secrets, the hub's saved IDs, section modes and audit trail, the data model with its tables, fields, entries and relations, and the records and read passages of everyone's files. |
| `files.tar.gz` | The file library: original files, their page images and their search vectors. |
| `deployment.tar.gz` | `.env`, `users.compose.yaml`, `compose.yaml`, `caddy.compose.yaml`, `daemon.yaml`, `sandbox.yaml`, `deploy.ts`, and any other file `COMPOSE_FILE` loads (`cloudflared.compose.yaml` with the tunnel). |
| `manifest.json` | The image tag, each person (enabled, advanced, how long they were stopped), and each file's size and SHA-256. Written last: a folder without it is a run that did not finish. |

People are backed up one at a time. Each person's Vinci and sandbox stop for their own copy and start again, so no database is copied half-written: about 7 seconds each on a 2-CPU x86 server (up to about 17 seconds for a person whose bots' home holds many installed packages), and a browser saw 0.5 to 2 seconds without answers. Open chats reconnect on their own. Then the database is dumped while everything runs, and the file library's storage and search stop for their copy. A file being read when they stop is read again afterwards. The hub keeps running, so a run adds no `global/sync` row to **Activity**. A run waits up to five minutes for an `apply` or an admin panel change that is in progress, and admin panel changes made while it runs ask to try again in a minute. If someone's Vinci does not come back healthy after their copy (for example it cannot start), their backup is still complete and kept, and the run goes on with everyone else. The run then ends failed (the timer's service shows `failed`), the journal has `The Vinci of <id> did not come back healthy after its copy`, `bun deploy.ts nightly status` names them and exits non-zero until a later run brings everyone back, `manifest.json` marks them `"back": false`, and `bun deploy.ts status` shows them.

**Retention.** After a good run, the server keeps every run of the last 7 days that have one, and the newest run of each of the last 4 weeks (weeks start on Monday, UTC), and deletes every other run folder, including unfinished ones. Change the numbers with `BACKUP_KEEP_DAILY` and `BACKUP_KEEP_WEEKLY` in `.env`. A run that fails deletes only its own unfinished folder, never an older run. Backups you made by hand (`backups/<id>-<time>.tar.gz`) are never deleted, nor is anything whose name is not a run's time. A run you start by hand, such as the one before an upgrade, stays like the nightly ones: a later run on the same day does not replace it.

**Check it:**

```sh
bun deploy.ts nightly status
```

```text
Last run: backups/2026-11-13T030000Z, started 5.2 h ago: ok
Tag 3335196, 4 workspaces, 0.1 MiB, took 14 s; longest stop template 2.7 s
Finished backups on this server: 9 (2026-10-25T030000Z to 2026-11-13T030000Z)
Off-site copy to acme-vinci-backups/vinci/: last upload 2026-11-13T030000Z, 5.2 h ago
```

followed by the timer's next run. It exits with an error when the last run failed, when it still says `running` after two hours (the run was killed, for example by a power loss), when the last good run is more than 36 hours old, or when the [off-site copy](#off-site-copy) is on and its last upload failed, so a monitoring check can run it. A failed run also ends the systemd job with an error and writes one line to the journal, `Nightly backup failed: <reason>`: see `journalctl -u vinci-backup.service`. A run stopped by systemd (after two hours, or by a shutdown) or by Ctrl-C starts whoever it had stopped again and counts as failed. Only a hard kill or a power loss in the few seconds someone is stopped can leave their Vinci or the hub stopped: `bun deploy.ts apply` starts it again. To back up right now, run `bun deploy.ts nightly`; it is the same command the timer runs.

### Off-site copy

Backups on the server's own disk are lost with the server. Each nightly run can also upload its backup to a bucket at an S3 provider: Amazon S3, Cloudflare R2, Backblaze B2 or any other S3-compatible storage. Off by default; the backups on the server stay as they are either way. It replaces the earlier `BACKUP_OFFSITE_SCRIPT`, which is no longer run: if your `.env` has it, set up the bucket below and delete that line.

**The copy is encrypted on the server before it leaves**, with GnuPG (OpenPGP, AES-256) and a passphrase you choose. Nothing is uploaded without one. The bucket only ever sees encrypted files and their checksums: no names, no secrets.

> **Losing the passphrase means the off-site copies can never be restored.** Nobody can recover it, not even with access to the server and the bucket. Keep it outside this server, in your password manager, next to the bucket's keys. It is also in `.env`, so the backups on the server hold it, but those are gone with the server.

1. Create a bucket and an access key that can list, read, write and delete in it (and nothing else, if your provider allows). Keep the bucket private.
2. Make a passphrase and save it in your password manager first:

   ```sh
   openssl rand -hex 32
   ```

   Use letters and digits only: `.env` values lose anything written with `$`.
3. Add these to `/opt/vinci/.env`, as in one of the examples below:

   | Setting | What it is |
   | --- | --- |
   | `BACKUP_S3_BUCKET` | The bucket. Setting it turns the off-site copy on. |
   | `BACKUP_S3_ENDPOINT` | The provider's S3 address. Leave empty for Amazon S3. |
   | `BACKUP_S3_REGION` | The bucket's region (`auto` for R2). |
   | `BACKUP_S3_PREFIX` | Optional folder in the bucket, such as `vinci/`. |
   | `BACKUP_S3_ACCESS_KEY_ID`, `BACKUP_S3_SECRET_ACCESS_KEY` | The access key. |
   | `BACKUP_PASSPHRASE` | The passphrase from step 2, at least 20 characters. |

   Amazon S3:

   ```sh
   BACKUP_S3_BUCKET=acme-vinci-backups
   BACKUP_S3_REGION=eu-central-1
   BACKUP_S3_PREFIX=vinci/
   BACKUP_S3_ACCESS_KEY_ID=AKIA...
   BACKUP_S3_SECRET_ACCESS_KEY=...
   BACKUP_PASSPHRASE=<64 hex characters>
   ```

   Cloudflare R2 (an R2 API token with *Object Read & Write* on the bucket gives the key pair; a bucket with an EU jurisdiction uses `https://<account id>.eu.r2.cloudflarestorage.com`):

   ```sh
   BACKUP_S3_ENDPOINT=https://<account id>.r2.cloudflarestorage.com
   BACKUP_S3_REGION=auto
   BACKUP_S3_BUCKET=acme-vinci-backups
   BACKUP_S3_ACCESS_KEY_ID=...
   BACKUP_S3_SECRET_ACCESS_KEY=...
   BACKUP_PASSPHRASE=<64 hex characters>
   ```

   Backblaze B2 (an application key for the bucket: its *keyID* and *applicationKey*; the endpoint is on the bucket's page):

   ```sh
   BACKUP_S3_ENDPOINT=https://s3.us-west-004.backblazeb2.com
   BACKUP_S3_REGION=us-west-004
   BACKUP_S3_BUCKET=acme-vinci-backups
   BACKUP_S3_ACCESS_KEY_ID=...
   BACKUP_S3_SECRET_ACCESS_KEY=...
   BACKUP_PASSPHRASE=<64 hex characters>
   ```

4. Run one backup and check it: `bun deploy.ts nightly`, then `bun deploy.ts nightly status`. Expected: `Uploaded <time> to <bucket>/<prefix>, encrypted (… MiB).` and `Off-site copy to <bucket>/<prefix>: last upload <time>, 0 min ago`.

After each good run on the server, the run checks the backup against its `manifest.json`, encrypts it to one file and uploads `<prefix><time>.tar.gpg`, then `<prefix><time>.sha256` with that file's checksum. It uploads every backup kept on the server that the bucket does not have yet, so the first run uploads all of them, and a backup whose upload failed goes up with the next run. Then the bucket keeps what the server keeps (see Retention above, with the same `BACKUP_KEEP_DAILY` and `BACKUP_KEEP_WEEKLY`): it deletes only objects under the prefix named like a backup (`<time>.tar.gpg`, `<time>.sha256`), so other files in the bucket are never touched, and it deletes nothing when an upload failed. Give each install its own prefix: two installs with the same bucket and prefix delete each other's backups. An upload cut off midway (power loss, a stopped run) can leave hidden parts of a multipart upload that the provider bills but never lists: where your provider allows it, add a lifecycle rule to the bucket that aborts incomplete multipart uploads after a few days (R2 does this after 7 days by itself).

**When the upload fails** (wrong key, the provider unreachable, no passphrase), the backup on the server is kept and counts as good. The run ends with an error and the journal line `Off-site upload failed: <reason>`, and `nightly status` shows the reason and exits with an error until an upload works again:

```text
Off-site copy to acme-vinci-backups/vinci/: last upload 2026-11-12T030000Z, 26.5 h ago
Last off-site failure 2.4 h ago: an unexpected error has occurred (DNSResolveFailed)
The off-site copy is not up to date: the last upload failed or none was made yet.
```

The reason in brackets says what went wrong: `DNSResolveFailed` or `ConnectionRefused` (check `BACKUP_S3_ENDPOINT` and the server's internet access), `SignatureDoesNotMatch` or `InvalidAccessKeyId` (check the key pair), `NoSuchBucket` (check `BACKUP_S3_BUCKET` and the region). Fix `.env` and run `bun deploy.ts nightly` to try again at once.

The last upload and failure that `nightly status` shows belong to the bucket and prefix they were made for: after you change `BACKUP_S3_BUCKET` or `BACKUP_S3_PREFIX`, it says `none yet` (and exits with an error) until the next run uploads to the new place.

The upload holds the same lock as the backup, so admin panel changes made during it ask to try again in a minute. How long it takes depends on the size of the backups and the server's upload speed; the first run uploads every backup the server keeps.

The bucket's own encryption at rest, if your provider offers it, is an extra layer; it does not replace the passphrase, because the provider holds those keys.

To restore from the bucket, see [Restore from the off-site copy](#restore-from-the-off-site-copy). To decrypt one by hand on any computer with GnuPG: `gpg --decrypt <time>.tar.gpg | tar -x` asks for the passphrase and gives the run's folder.

### Back up one person by hand

```sh
bun deploy.ts backup <id>
```

It takes a few seconds and writes `backups/<id>-<time>.tar.gz` (their volume and sandbox disk) and `backups/<id>-<time>.rows.jsonl.gz` (their rows in the database), readable only by root. The saved secrets in the second file restore only onto an install with the same `API_APP_KEY`. Copy both off the server, keeping them private:

```sh
scp -p 'root@<server>:/opt/vinci/backups/<id>-<time>.*' <safe folder>/
```

These stay on the server until you delete them by name (`rm /opt/vinci/backups/<file>`).

### Restore one person

From last night's run (the folder) or a backup made by hand (the file):

```sh
bun deploy.ts restore <id> backups/<time>
bun deploy.ts restore <id> backups/<id>-<time>.tar.gz
```

It checks the file against the run's `manifest.json` first and refuses a damaged one, a file that does not unpack, and a file not named for that person (`<id>.tar.gz` or `<id>-<time>.tar.gz`), so a mistyped id cannot put someone else's data in their place. It takes the rows file from the run folder (checked the same way) or from next to the file. Then it stops that person's Vinci and sandbox, saves what is there now to `backups/<id>-<time>.tar.gz` and its rows file, loads the backup's rows into the database (all or nothing: it refuses another person's rows, a damaged file, or saved secrets that do not decrypt with this install's `API_APP_KEY`, and then their Vinci runs on as before), replaces their whole volume and sandbox disk and starts both again (their bots' home included, without its caches). Expected: `Saved the current data of <id> to backups/…` and `Restored <id> from … and ….rows.jsonl.gz`. Other people are not affected.

What the person gets back is what they had at backup time: bots, chats, saved secrets, keys, settings and devices. Their browsers paired before the backup keep working. A browser or phone they paired after it is refused once and pairs again by itself the next time they open Vinci (no PIN). When their Vinci's saved ID differs from the one the hub knows (a backup from before the id was purged and added again), the restore sets it and restarts the hub, which takes a few seconds for everyone. A backup made before backups held each person's rows has no rows file: the restore then says so and puts back only the volume and sandbox disk, and their bots, settings, devices and saved secrets stay as they are now. Their name, sign-in, advanced switch and login account are not in a backup. Neither are their files in the file library. The hub is otherwise not touched:

- **The audit trail keeps everything**, including rows about changes the restore has just undone. The restore itself writes no row; it shows in the shell where you ran it.
- **Section modes stay as they are now.** Chat, Tools, Secrets and the model for new bots that follow global use today's global values at once. Models' provider keys and Sources hold the values from backup time until the next global change: in the panel, open **Global settings** and press **Sync now** so they get today's values (`sync status` still says *in sync* until then). Models or Sources switched to global after the backup keep the person's old values until that sync.
- **A purged id added again follows global.** Its new Vinci started empty, so it follows every section like any new person. If you restore their old backup into it, switch the sections they should keep to *overridden* first, or the next global change replaces those values.

### Restore a whole install on a new server

From one run folder alone, for example when the server is lost. Images are not in the backup: you need the same tag as `"tag"` in its `manifest.json`.

1. Prepare the new server with [install](install.md) steps 1 and 2, and pull the images of that tag as in step 3 (or build them from that commit if it was not a release). Install Bun as in step 3.
2. Copy the run folder to the new server and unpack the deployment files from it:

   ```sh
   ssh root@<new server> 'mkdir -p -m 700 /opt/vinci/backups'
   scp -rp <run folder> root@<new server>:/opt/vinci/backups/
   ssh root@<new server> 'cd /opt/vinci && chmod 700 . && tar -xzpf backups/<time>/deployment.tar.gz'
   ```

3. Stop the old server's Vinci if it still runs (`docker compose down` there). With the tunnel it has the same tunnel token, and Cloudflare would share people between both servers; without it, point the hostname's DNS record at the new server.
4. Restore:

   ```sh
   ssh root@<new server> 'cd /opt/vinci && bun deploy.ts restore backups/<time>'
   ```

   It refuses a server that already has people's volumes, refuses a run without `postgres.sql.gz` (it holds the people), and checks every file against `manifest.json`. It creates and fills every person's and the template's volume and the file library, loads the API's database in place of any already there (the people, admins, logins, every person's rows, the hub's saved IDs, section modes and audit trail), and only then starts everything with `apply`. Expected, after about 20 seconds: `Restored the whole install from backups/<time> (tag <tag>)`.
5. Turn the nightly backup on again: `bun deploy.ts nightly install`. Note that the next run's retention deletes the folder you restored from once it is older than the 7 newest days with a run; copy it under a name that is not a run's time first if you want to keep it.

With the tunnel nothing changes in Cloudflare: the tunnel token in `.env` connects the new server to the same tunnel. Without it, Caddy gets a new certificate on the new server once DNS points there. For people, the install is as it was at backup time: browsers paired before the backup open Vinci as usual and chats continue; a browser paired after the backup pairs again by itself; anything done after the backup (chats, settings, panel changes, people added) is gone and needs doing again. Admins, saved IDs and section modes are the backup's, and the audit trail ends at the backup.

### Restore from the off-site copy

When the server is lost, or its disk no longer has the backup you want. You need the bucket settings and the passphrase from your password manager, and the images of the tag the backup was made with.

1. Prepare the new server with [install](install.md) steps 1 and 2, pull the images as in step 3 (the tag you last upgraded to; step 4 tells you the backup's own tag; build them by hand if it was not a release) and install Bun as in step 3.
2. Copy `deploy.ts` from that checkout and write a `.env` that holds only the image tag and the off-site settings:

   ```sh
   ssh root@<new server> 'mkdir -p -m 700 /opt/vinci'
   scp scripts/deploy.ts root@<new server>:/opt/vinci/deploy.ts
   ssh root@<new server> 'cd /opt/vinci && umask 077 && cat > .env'
   ```

   Type or paste `VINCI_TAG=<tag>`, `VINCI_REGISTRY=ghcr.io/meetvinci/` (leave it out for images loaded by hand), every `BACKUP_S3_` line and `BACKUP_PASSPHRASE=<passphrase>`, each on its own line, then press Ctrl-D.
3. List the backups in the bucket and pick one (UTC times, oldest first):

   ```sh
   ssh root@<new server> 'cd /opt/vinci && bun deploy.ts nightly fetch'
   ```

4. Fetch it:

   ```sh
   ssh root@<new server> 'cd /opt/vinci && bun deploy.ts nightly fetch <time>'
   ```

   It downloads `<time>.tar.gpg`, refuses it unless it matches `<time>.sha256`, decrypts it into `backups/<time>/` (refusing a wrong passphrase) and checks every file against the run's `manifest.json`. Expected: `Fetched <time> into backups/<time>; every file matches its manifest (tag <tag>).` If that tag is not the one you loaded, load its images now and set `VINCI_TAG` to it in `.env`.
5. Unpack the deployment files from it. This replaces the short `.env` with the one from the backup, which has the same off-site settings:

   ```sh
   ssh root@<new server> 'cd /opt/vinci && tar -xzpf backups/<time>/deployment.tar.gz'
   ```

6. Go on with [Restore a whole install on a new server](#restore-a-whole-install-on-a-new-server) from step 3: stop the old server's Vinci if it still runs, `bun deploy.ts restore backups/<time>`, then `bun deploy.ts nightly install`.

To restore one person from the bucket on a server that still runs, fetch the backup (step 4) and run `bun deploy.ts restore <id> backups/<time>` as in [Restore one person](#restore-one-person).

**Give this to your agent:**

> On `root@<server>`, in `/opt/vinci`, run `bun deploy.ts nightly status` and report the last run, its age, its result and the off-site copy. If it failed or is older than a day, show `journalctl -u vinci-backup.service --since -2d | grep -E "failed|Nightly"` and run `bun deploy.ts nightly` once. Never print `.env` or the content of a backup.

## Upgrades

An upgrade moves the server to another image tag: a release such as `v0.2.0`, `main`, or a full commit ([images from CI](#images-from-ci)). It takes a minute or two, and people see their open chats reconnect once. The steps below are the whole procedure for an install that is already on a recent version. An install that skips versions also reads [Notes for older versions](#notes-for-older-versions), the notes for each version it passes, before it starts.

### The normal upgrade

Before the first upgrade with Files, generate a new `FILES_S3_SECRET` with `openssl rand -hex 32` in the private install environment as in install step 7. Take the pre-upgrade backup with the running version’s deployment files. After installing the new files, run `bun deploy.ts apply` to publish the enabled workspace roster. Ordinary removal retains the library. Purging the removed workspace deletes its originals, page images, metadata and vectors.

**Prepare**, without stopping anything:

- From a checkout of the new tag (`git checkout <tag>`), copy the deployment files into `/opt/vinci` again, never `.env`:

  ```sh
  scp deploy/compose/compose.yaml deploy/compose/daemon.yaml deploy/compose/sandbox.yaml deploy/caddy/caddy.compose.yaml scripts/deploy.ts root@<server>:/opt/vinci/
  ```

  With the [Cloudflare Tunnel](install.md#optional-cloudflare-tunnel), also `deploy/cloudflare/cloudflared.compose.yaml`.
- If `docker run --rm --entrypoint /usr/local/bin/bun ghcr.io/meetvinci/vinci-daemon:<tag> --version` prints another version than `bun --version` on the server, install Bun from the new image as in [install, step 3](install.md#3-get-vinci-onto-the-server); otherwise leave it.
- A server installed with [cloud-init](install.md#install-with-cloud-init) also keeps its version in `/etc/vinci-install.env`: set `VINCI_REF` and `VINCI_TAG` there to the new tag too, or a later run of `/usr/local/sbin/vinci-install` copies the old deployment files and sets the old tag again.

**Upgrade**, on the server in `/opt/vinci`:

```sh
TAG=v0.2.0
for image in daemon sandbox web hub provisioner firewall api indexer; do docker pull -q ghcr.io/meetvinci/vinci-$image:$TAG; done
bun deploy.ts nightly && bun deploy.ts nightly status
sed -i "s/^VINCI_TAG=.*/VINCI_TAG=$TAG/" .env && docker compose up -d --wait
bun deploy.ts apply
```

Run the lines one at a time and read each output: stop if the backup does not end `ok`.

1. **Pull** the eight images first, so the switch does not wait on the download.
2. **Back up** everyone, the template workspace and the database ([nightly backups](#nightly-backups)); `nightly status` must say `ok`. A new version can change the database, and the old version may not read it again. Note the run's time (`Last run: backups/<time>`): it is the one to restore if the new version goes wrong, and it stays for 7 days like the nightly runs, a later run on the same day included. The backup restarts each person's Vinci as it was, on the old version, although the new deployment files are already in place; the next step moves everyone. The [audit trail](#activity) is in the database, so the upgrade keeps it.
3. **Switch** to the new tag. Every Vinci container restarts, which takes about 10 seconds; Caddy (and cloudflared) stay up. Open chats reconnect on their own. Routines that were due during the restart run once when Vinci is back.
4. **Apply.** It writes the per-person files again from the people in the API with the new `deploy.ts`, starts anything the new version adds, and usually restarts nobody (about 4 seconds). When the new `deploy.ts` changes what each person's Vinci is started with, it recreates every person's Vinci and the template once more (the upgrade to the version where people's Vinci wait for the firewall did: about 9 seconds; the hub stays up and logs one `502` for a person's open tab). Never skip it: it can leave a new version half installed (an upgrade to the version with global settings otherwise runs no template workspace, the hub logs `template: false`, and **Global settings** in the panel cannot work).

Nothing to press afterwards: the new hub copies Models and Sources again as it starts, as **Sync now** would; Chat, Tools, Secrets and the model for new bots need no copy. Step 3 restarts everyone's Vinci with the hub, and the hub answers first, so it waits for each person's Vinci to answer before it copies (about 10 seconds; up to 2 minutes). A person whose Vinci is stopped is skipped (their Models and Sources show *pending*): start it, then press **Sync now**.

### Check after an upgrade

- The admin panel's bottom line and the first line of `bun deploy.ts status` show the new version (*Vinci 0.2.0*, or *Vinci 0.2.0 (48c774c)* for a commit that is not a release); reload the panel if it was open. A hub image from before this line existed shows none, and `status` prints `Vinci unknown: the hub image records none`.
- `docker compose ps` shows the new tag on the hub, the provisioner, web, the firewall, `vinci-daemon-template-1` and every person's daemon, all healthy; `bun deploy.ts status` prints every person's Vinci and sandbox, and the template's, as `running (healthy)` and exits 0; `bun deploy.ts firewall status` says `healthy`.
- From your checkout, `bun scripts/deploy.ts check https://<team>.<domain>` prints only `ok` lines ([install, step 8](install.md#8-check-it-works)).
- A minute after step 3: `docker compose logs hub` has `The global sync at start ended` with `failed: []` (and `skipped: 0`, unless someone's Vinci is stopped), **Activity** has a `global/sync` row by `hub start` with `200`, the sync status shows no *failed* section, and a person who follows global for Secrets sees the template's secrets marked *From your admin*. No `Global section copy failed` line is expected; a `502` row lists the failed sections in the log line before it (`Still failed after the global sync at start: <id>/<section>, …`): fix that person's Vinci, then press **Sync now** (or restart the hub).

Harmless in the hub log during the restart: `The global sync at start could not list people yet; trying again` once or twice, because the provisioner restarts at the same moment, when no error line follows; one or two `ERROR … 502` `Request refused` for `/health` with `The daemon of <id> did not answer /health`, when someone had Vinci open while their Vinci restarted (it reconnects on its own). Only the same line again after the containers are healthy means a problem.

### Roll back

Copy the old version's deployment files into `/opt/vinci` again (from a checkout of that version), set the old tag, and run `docker compose up -d --wait` and then `bun deploy.ts apply`, as for an upgrade. Both steps matter: only the old `deploy.ts apply` writes the per-person file the old version expects.

If the new version changed someone's chats or files, restore their backup from before the upgrade ([Restore one person](#restore-one-person)); the database comes back only with a [whole restore](#restore-a-whole-install-on-a-new-server). A rollback past a version that changed the database always needs a restore: see [Rolling back past older versions](#rolling-back-past-older-versions) and [People in the API](#people-in-the-api).

**Give this to your agent:**

> On `root@<server>`, upgrade Vinci in `/opt/vinci` to image tag `<tag>` as "The normal upgrade" in the Upgrades section of `docs/install/admin.md` says, after reading its "Notes for older versions" for every version between the installed `VINCI_TAG` and `<tag>`. Copy the deployment files from a checkout of `<tag>`, pull the eight images, back up everyone with `bun deploy.ts nightly`, confirm `bun deploy.ts nightly status` says `ok` and note that run's time: it is the backup to restore if the upgrade goes wrong. On the first upgrade to the version with the firewall, first check that `iptables --version` says `(nf_tables)` (stop if not) and arm the 10-minute `vinci-fw-undo` timer from those notes. Set `VINCI_TAG=<tag>` in `.env`, run `docker compose up -d --wait`, then `bun deploy.ts apply` (on the first upgrade to the version with the firewall it recreates the hub and everyone's Vinci on new networks itself). Run every check in "Check after an upgrade", the `global/sync` by `hub start` line included; with the undo timer armed, cancel it only after a new SSH login works and `iptables -S INPUT` shows only our jump added. Don't switch anyone's settings sections to global. If anything fails, roll back as "Roll back" says: the previous version's deployment files, the previous tag, `docker compose up -d --wait`, then `bun deploy.ts apply`.

### Notes for older versions

Each note applies once: to the first upgrade that reaches that version. An install already past it ignores it.

#### The first data model removed

This version replaces the data model with a new one. Read all of this before you upgrade:

- **The upgrade deletes the old data model for good.** Its migration drops every table, field, entry and relation, the links between files and entries, and which passage of a file an entry value came from, with no copy kept: the backup of step 2 is the only one. Files, their tags, indexing and search stay as they were; a file no longer lists entries. The new data model starts empty, in the web app's **Data model** section and through the data MCP server's new tools (`get_schema`, `create_table`, `query_entries`, `create_entries` and the rest), which work also on an install without Files. A bot or MCP client that calls an old tool such as `create_entry` gets an error that the tool does not exist.
- **Saved approval choices for the old data tools are cleared.** Several new tools reuse an old name (`create_table`, `query_entries`, `get_entry`…), and an old **Never ask** or **Always ask** for that name would otherwise apply to a new tool nobody chose it for. So the migration removes every such choice for one of the old data tools on the data server, each person's and your defaults in Global settings, and each new data tool starts from the default ([Approvals](#approvals)): a Normal bot asks before using it, unless the person chose **Trust this server** for the data server, which lets its read-only tools run. Choices for the Files tools and for other servers stay. A choice made for the whole data server stays too, and now also covers the new tools that write and delete: a **Never ask** for the whole server lets bots create, change and delete tables and entries without asking.
- **Change no tool settings until step 3 has restarted everyone's Vinci and the template.** A Vinci still running the old version keeps the old choices in memory and writes them back with the next change made in it, in the panel or in **Settings → Tools**. The normal upgrade's step 3 restarts them all; a person whose Vinci was stopped starts on the new version.

A rollback to an older version must restore that backup too ([Rolling back past older versions](#rolling-back-past-older-versions)).

#### Global settings read from the template

Followers of Chat, Tools and Secrets, and of the model for new bots, now read the template's values instead of a copy. Nothing moves in the upgrade and nothing is to do by hand. The values earlier copies wrote into each user's own settings stay there, unused while they follow global; overriding a section later replaces them with the global values of that moment. Global secrets an older hub copied to a follower are no longer used: the template's own list is. The first hub start of this version marks these sections *in sync* for everyone who follows them, so an old *pending* or *failed* on them goes away. A rollback to an older version copies the sections again at its first start, as before.

#### MCP access needs a personal space

The data MCP server (`/mcp`) now serves only users whose personal space is on. **An admin who is not a user, or whose own Vinci is disabled, loses MCP access:** each call of an MCP client or `vinci:mcp-token` job they set up gets 403 with *this account has no active personal space*, and the consent page tells them *This account can't connect apps* instead of offering **Allow**. Nothing is revoked: to give such an admin access back, add a user with their email or enable their Vinci, and their clients and tokens work again with no new consent. Users keep their access. To see who is affected, compare the panel's admins with its users: an admin with no user, or with a disabled one, is refused.

#### MCP tokens with scopes

The data MCP server (`/mcp`) now requires the `mcp:use` scope, and access tokens last a day (refresh tokens 90 days) instead of a year. The upgrade's migration gives every registered MCP client and the `vinci:mcp-token` client that scope, and revokes the tokens issued without it. **Each MCP client that connected without asking for the scope reconnects once:** its next call gets a 401, and it opens the login and consent page again under the client it already registered. A client that asked for the scope, and every `vinci:mcp-token` token, keep working. Nothing to do by hand.

#### Logins as Laravel sessions

A login is now a Laravel session (a row in the API's new `sessions` table) instead of a Sanctum token, and the old tokens' table is dropped. The upgrade logs everyone out once: each person logs in again with the same email and password. Nothing to do by hand: the image sets the new session settings itself, and `.env` needs no new line.

#### People in the API

From this version the Laravel API's database keeps the people and admins, the hub's state (saved IDs, section modes, the audit trail) and each person's bots, settings, saved secrets and paired devices. **There is no data migration.** This version never reads `users.yaml`, the `hub` folder or the database inside each volume (`data/app.sqlite`, `data/credentials.key`); it leaves them where they are, unused. On the first upgrade:

- **Take step 2's backup before you copy the new deployment files**, with the old `deploy.ts`: the new one asks the API for the list of people, which the old API cannot answer.
- **Step 3 ends with `container vinci-daemon-<id>-1 is unhealthy`** and exit code 1: under the old per-person file each Vinci has no token for the API and stops at start (`VINCI_API_URL and VINCI_API_TOKEN are required` in `docker compose logs daemon-<id>`). That is expected. The API and PostgreSQL run.
- **Before step 4, create the people again in the API**, with the same ids, so each finds their volume. Read them from `users.yaml`. Everyone keeps their login account and password; `--new` leaves an existing account alone and prints a password only for an account it creates. For each person:

  ```sh
  docker compose exec -T api php artisan vinci:user <email> --new
  docker compose exec -T api php artisan vinci:daemon <id> <email> --name "<name>"
  ```

  Add `--advanced` for a person marked `advanced: true`, and `--admin` for one also under `admins:`. For an admin under `admins:` with no Vinci of their own, run `vinci:user <email> --new`, then `docker compose exec -T api php artisan vinci:admin <email>`. `HUB_ADMIN_EMAILS` in `.env` is no longer read; delete the line.
- **Step 4's `apply` then starts everyone again** on their volume. An `apply` run before the people exist in the API lists only the template workspace and stops and removes everyone's Vinci (their volumes, sandbox disks and owner-socket folders stay); create the people and run `apply` again.
- **Vinci's own data starts empty, for everyone and the template workspace:** bots, settings, saved secrets, paired devices and sidebar sections. What is Pi's or the bots' stays on the volumes: model keys people signed in with (`/data/pi/auth.json`), `~/.agents`, and the old bots' chats and folders, which no bot opens any more. Set up Global settings and the suggested bots again, then each person's bots. Every browser pairs again by itself on its next visit.
- **Everyone's sections start *overridden*,** because their volume already exists, and the audit trail starts empty; the old rows stay in `hub/audit.sqlite`, unread.
- **A nightly backup from before this version cannot be restored whole:** its database has no people, so a whole restore brings back the volumes and login accounts but starts only the template workspace (create the people as above afterwards), and a run without `postgres.sql.gz` is refused. Its `<id>.tar.gz` files still restore one person's volume.

#### Move from Cloudflare Access

Vinci no longer logs people in through Cloudflare Access: the Laravel API is the only login. An install that still uses Access (`VINCI_AUTH=access`, or no `VINCI_AUTH` line, and `cloudflared.compose.yaml` instead of `caddy.compose.yaml` in `COMPOSE_FILE`) must move before it upgrades: `bun deploy.ts apply` of this release stops with *People log in with Vinci accounts only* until it has. People and their workspaces stay; each person gets a password instead of an email code.

1. Back up first: `bun deploy.ts nightly` ([Nightly backups](#nightly-backups)).
2. Copy the new release's deployment files as in [The normal upgrade](#the-normal-upgrade), `deploy/caddy/caddy.compose.yaml` included, and keep `cloudflared.compose.yaml` if the server keeps the tunnel.
3. In `/opt/vinci/.env`: delete `VINCI_AUTH`, `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`, `CLOUDFLARE_ZONE`, `CLOUDFLARE_NAME`, `CLOUDFLARE_ACCESS_DOMAINS` and `CLOUDFLARE_API_TOKEN`, and generate `API_INTERNAL_TOKEN`, `API_APP_KEY` as in [install, step 6](install.md#6-set-the-login-secrets). Set `COMPOSE_FILE`:
   - keeping the tunnel: `compose.yaml:caddy.compose.yaml:cloudflared.compose.yaml:users.compose.yaml`;
   - with ports 80 and 443 open and the hostname's DNS record pointing at the server (DNS only): `compose.yaml:caddy.compose.yaml:users.compose.yaml`.
4. With the tunnel, update its route and remove Access in Cloudflare: run `cloudflare apply` from [the tunnel option](install.md#optional-cloudflare-tunnel) with the install's `--zone`, `--hostname` and `--name`, then delete the Access applications `vinci-<team>` and `vinci-<team>-favicon` (and `vinci-<team>-ssh`, if you set up SSH through the tunnel) and the policies `vinci-<team>-allow`, `vinci-<team>-bypass` and `vinci-<team>-ssh-allow` in the Cloudflare dashboard (Zero Trust › Access controls). Until the application is gone, Cloudflare still asks for its email code in front of the Vinci login. SSH through the tunnel was protected by Access and is gone with it: keep port 22 or your provider's console.
5. Run `docker compose up -d --remove-orphans --wait` and `bun deploy.ts apply`, then create each person's and admin's login with `docker compose exec -T api php artisan vinci:user <email>` (or **Reset password** on their page in the admin panel) and hand out the passwords.

**Give this to your agent:**

> On `root@<server>`, move the Vinci install from Cloudflare Access to Vinci accounts as "Move from Cloudflare Access" in `docs/install/admin.md` says: back up first, keep the tunnel `<yes or no>`, generate the secrets on the server, never print `.env` or a password. Report `bun deploy.ts status`, and tell me which people now have a login, without the passwords.

#### Images from GitHub Container Registry

The first upgrade from images loaded by hand, or from the old private registry (`registry.example.com/vinci/`, releases up to `v0.1.7`), also needs `VINCI_REGISTRY=ghcr.io/meetvinci/` in `.env`. The old registry's login can stay, unused (`docker logout registry.example.com` removes it).

#### PostgreSQL

Before the first upgrade that adds PostgreSQL, run the password generation command in [install, step 7](install.md#7-start-vinci). Set both values in `/opt/vinci/.env` before copying the new Compose file.

#### The admin panel

The first upgrade to a version with the admin panel needs `PROVISIONER_TOKEN` in `.env` once, before step 3 (the command in [install, step 7](install.md#7-start-vinci)); without it every change in the admin panel fails. The admins themselves are made as [People in the API](#people-in-the-api) says.

#### Global settings

**The first upgrade to a version with global settings changes nobody's settings.** People who were there before start with every section *overridden*: they keep their own keys, secrets, chat and tool settings and `~/.agents` files, and get nothing from Global settings. Before you switch a section of theirs to *global*, set that section in Global settings, and know that the switch replaces their values with the global ones: for Secrets only a secret with a global secret's name, for Sources it replaces their `~/.agents` folder, for Models it signs out API keys the template doesn't have. The panel lists what each switch removes before you confirm. Back them up first. People you add after the upgrade, in the panel or by hand, follow every section.

#### People's own secrets

**After the upgrade to the version where people keep their own secrets**, the secrets an older hub copied get their *global* mark from the copy the new hub makes as it starts, also after a rollback and a new upgrade. An upgrade straight to the version where people keep their own secrets but before the hub copies at start still needs **Sync now** once. Nobody loses a secret. A rollback to an older version keeps every secret, but its next sync removes the own secrets of everyone whose Secrets follow global, as before; override their Secrets first if they must keep them.

#### The Advanced user switch

From the version with the **Advanced user** switch on, every Vinci is marked as part of a team: `for c in $(docker compose ps --format '{{.Name}}' | grep daemon-); do echo "$c $(docker inspect $c -f '{{range .Config.Env}}{{println .}}{{end}}' | grep DAEMON_TEAM)"; done` prints `DAEMON_TEAM=true` for every person and the template. From the version where every Vinci is part of a team by itself, the setting is only kept so that an older version under the new files still is; when you roll back past that version, still put the old `daemon.yaml` back with the old tag. After the first upgrade to the switch, nobody is advanced until you switch them on.

#### The firewall

The first upgrade to a version with the [firewall](#what-a-bot-can-do-and-reach) needs a check before step 3. The firewall service starts in step 3 (`up -d --wait`), not in step 4.

- Before step 3: `iptables --version` must end with `(nf_tables)`. If it says `(legacy)`, stop: the firewall refuses such a host, step 3 reports it unhealthy and step 4's `apply` stops with `This server's Docker uses iptables-legacy`. Don't run `iptables-legacy` commands to look: on an nf_tables host they create empty legacy tables and every later `iptables` command warns about them.
- Before step 3, if you upgrade over SSH and want a safety net: `systemd-run --on-active=10m --unit=vinci-fw-undo --working-directory=/opt/vinci /usr/local/bin/bun deploy.ts firewall remove` removes the firewall's rules in 10 minutes unless you cancel it with `systemctl stop vinci-fw-undo.timer` once a new SSH login works, `iptables -S INPUT` shows the policy and rules it had before plus only the jump to `VINCI-DAEMONS-HOST`, the [checks](#check-after-an-upgrade) pass and a bot answers. The rules only match people's networks (`-i mv-d+`), so SSH is not at risk; if the undo does run after step 4, the hub reaches nobody until you roll back as below.
- If bots use a service on the server or your private network (such as a test model on `172.17.0.1:48290`), set `VINCI_INTERNAL_ALLOW` in `.env` before step 3 ([what a bot can reach](#what-a-bot-can-do-and-reach)), or their turns fail after the upgrade.

Step 4's `apply` moves every person's network to the firewall's settings, once. Docker can only do that by recreating the network, so `apply` first removes the hub's and those people's containers (`Moving daemon-… to the firewall's networks` in its output) and then creates them again on the new networks. Nobody's data is at risk: it removes containers, never volumes. The hub and everyone's Vinci are down for about 7 seconds until `apply` ends; cloudflared may log `ERR … lookup hub` for an open tab meanwhile, which is harmless. Only a by-hand `apply` does this: until it has run, the admin panel's add, change and remove refuse with `vinci_user-<id> … predate the firewall: run bun deploy.ts apply on the server once` and change nothing. Before this version the step was a manual `docker compose rm -sf …` between step 3 and step 4; it is no longer needed. `iptables -S DOCKER-USER` must then show the jump to `VINCI-DAEMONS`, and `ip -br link` a bridge `mv-d<9 hex>` per person and the template. `vinci-firewall-1` shows `Up` on the new tag; before the version with its health check it showed no health status.

#### Nightly backups and the audit trail

On the first upgrade to the version with nightly backups, step 2's backup stops the hub for about 7 seconds instead of 3: the running hub still has the old health check.

#### The sandbox

**The first upgrade to the version with the [sandbox](#what-a-bot-can-do-and-reach) needs no extra step**, only the new image (`vinci-sandbox`) and file (`sandbox.yaml`) above; `.env` needs nothing (the sandbox limits default to 512 MB, 1 CPU and 256 processes). Between step 3 and step 4 nobody's Vinci runs: under the old per-person file the new Vinci has no shared folder for its sandbox and restarts over and over (`Vinci's daemon image runs only as a person's daemon in a Docker install … no volume is mounted there` in `docker compose logs daemon-<id>`; an image from before that check says `EROFS: read-only file system, rm '/run/sandbox/exec.sock'`), so step 3 ends with `container vinci-daemon-<id>-1 is unhealthy` and exit code 1. That is expected on this one upgrade: go straight on to step 4, which renders the new file and starts everyone (proven on an x86 server; about 20 seconds of downtime in all). Step 4's `apply` creates each person's sandbox, its network and its shared-folder volume, adds the folders the sandbox mounts to older volumes, and recreates everyone's Vinci once more (about 20 seconds; open chats reconnect). Bots keep their folders and files. Plugins and MCP files inside a bot's own folder stop loading from then on; move any you rely on to the shared places ([set up bots](#set-up-bots-skills-and-tools-for-a-person)).

#### The bots' home folder

**The first upgrade to the version with the bots' [home folder](#what-a-bot-can-do-and-reach) needs no extra step** either: step 4's `apply` adds `bot-home` to every volume and recreates each sandbox on it, and each sandbox fills its empty home with the starting files as it starts. The sandbox image is about 350 MB bigger (Node, Python, uv and the other tools). Bots' tool calls wait a few seconds while the sandboxes restart. Anything a bot left in its old home in `/tmp` was gone at every restart anyway.

#### Disk limits

**The first upgrade to the version with [disk limits](#disk-limits) needs no extra step either**: step 4's `apply` gives every person and the template a sandbox disk of `SANDBOX_DISK` (5 GB unless `.env` says otherwise), stops each one for a moment, moves their bot folders and their bots' home (`bot-home`, with whatever bots installed there) onto it and starts them again (about 10 seconds in all for three people; it fails with a clear message, changing nothing, when someone's bot folders and home do not fit). It also writes the boot unit. Check with `bun deploy.ts status`: a `disk … of 4.8 GiB` column for everyone (5 GB less the file system's own space).

#### Bot modes and approvals

**The first upgrade to the version with bot modes and [approvals](#approvals) needs no extra step.** Each person's Vinci migrated its database on start: **Ask first**, **Sandbox** and **Auto** become **Normal**, **Full access** becomes **No questions**, **Read only** stays. Each bot's **Always approve** list becomes the person's own **Never ask** choices for those tools, across their bots; MCP tools in those lists ask once more. A bot that was on **Ask first** no longer asks before commands in its sandbox. The hub's start sync gives everyone who follows Tools your approval defaults from Global settings (empty until you set some). Ask people to reload open browser tabs and update the phone app: an app from before this version still shows the old levels and the old *Always approved* list, and its bot form and Tools tab fail until it updates. Rolling back needs a restore ([Rolling back past older versions](#rolling-back-past-older-versions)).

#### OpenAI bots and tool search

**After the upgrade that renamed the tool search, reset each chat of an OpenAI bot that fails once.** Before it, every bot on an OpenAI model failed with *Function 'tool_search.tool_search' is not allowed in reserved namespace 'tool_search'* (see [Troubleshooting](troubleshooting.md#an-openai-bot-fails-with-reserved-namespace-tool_search)). The new version offers the tool under another name, but a chat that already started keeps the old one in its history: the person types `/reset` in that chat (or **Reset** in its menu) once. New bots and Anthropic bots need nothing.

#### Rolling back past older versions

The [normal rollback](#roll-back) plus, for each version you roll back past:

- **Global settings.** Rolling back past global settings removes the template container and keeps its volume, so a later upgrade finds the global settings and suggested bots again.
- **The Advanced user switch.** Until the old `apply` runs, the old hub refuses a `hub/users.json` that has `"advanced": true` for anyone (`unrecognized_keys`, *every request is refused*), and the old `apply` writes it without that key. A version from before the switch also drops `advanced` from `users.yaml`: its hub sends the admin list to its provisioner as it starts, and that provisioner rewrites `users.yaml` without the key. So before rolling back past the switch, copy the list: `cp users.yaml users.yaml.before-rollback`. After upgrading again, turn the switch on in the admin panel for each person who has it in that copy; a version that keeps people in the API no longer reads `users.yaml`. A rollback to a version with the switch keeps it, and so does upgrading again from there.
- **Admin as a role.** From this version an admin holds the `admin` role, and the `is_admin` column of `users` is gone; the upgrade moves every admin over by itself. An older API finds no admin, so nobody can open the admin panel. Before copying the old files, with the new version still running, put the column back: `docker compose exec -T api php artisan migrate:rollback --path=database/migrations/2026_11_30_000060_make_admin_a_role.php --force`. A later upgrade moves the admins over again.
- **The first data model removed.** The older API needs the old data model's tables, which this version drops: roll back past it with a [whole restore](#restore-a-whole-install-on-a-new-server) of the backup from before the upgrade. Tables, fields and entries made in the new data model since are lost.
- **Logins as Laravel sessions.** The older API needs the login tokens' table that this version drops, so its login page fails until the database comes back: roll back past it with a [whole restore](#restore-a-whole-install-on-a-new-server) of the backup from before the upgrade. Everyone logs in again.
- **The firewall.** First, with the new files still in place, run `bun deploy.ts firewall remove`; after copying the old files, run `docker compose rm -sf $(docker compose ps --services | grep -e '^hub$' -e '^daemon-')` before the old `apply`, which puts people's networks back without the firewall's settings (the old `apply` does not do it itself). A rollback to a version with the firewall but before its health check needs none of this.
- **Disk limits.** The bot folders are on the disks, which an older version does not know. Before the old `apply`, with everyone stopped (`docker compose stop`), copy each person's back into their volume: `for d in disks/*/; do id=$(basename $d); for f in agents bot-home; do cp -a $d/$f/. /var/lib/docker/volumes/vinci_data-$id/_data/$f/; done; done` (the volume's `agents` and `bot-home` folders are empty since the upgrade), then `systemctl disable vinci-disks.service`. Keep `disks/` until the rollback is checked; a later upgrade moves only into a new disk, so delete `disks/` (`umount disks/*/` first) before upgrading again, or that person's bot folders on the old disk win.
- **The sandbox.** Run the old `bun deploy.ts apply` before `docker compose up -d --wait` (the other way round, `up` stops at `No such image: vinci-sandbox:<old tag>`, because the per-person file still lists sandboxes). The old `apply` removes the sandbox containers, and the old Vinci runs bots' tools inside itself again, with everything that reaches. **It also loads every plugin and MCP file bots wrote in their own folders while the sandbox ignored them**: before rolling back, list them with `find /var/lib/docker/volumes/vinci_data-*/_data/agents \( -path '*/.agents/plugins*' -o -path '*/.pi/plugins*' -o -name '*mcp.json' \)` and remove what nobody put there on purpose, or restore each person from the backup made before the upgrade. In the rollback test, a plugin a bot had left there ran in the old Vinci at once, read its model key, and then kept it from starting. The `vinci_sandbox-<id>` volumes and networks stay unused until a later upgrade or `docker volume rm` / `docker network rm` by name.
- **The images that always wait for the firewall.** Run the old `bun deploy.ts apply` before `docker compose up -d --wait` too. The other way round, until the old `apply` runs, the old Vinci and sandboxes run under the new per-person file, which no longer asks them to wait, so a reboot between the two steps starts them before the firewall's rules.
- **The bots' home folder** needs no step: the old sandbox uses `/tmp` as its home again, and `bot-home` stays in each volume, unused, until a later upgrade.
- **Versions that change everyone's database.** An older Vinci refuses the newer database and restarts over and over, naming the migration it does not know in `docker compose logs daemon-<id>` (`corrupted migrations: previously executed migration … is missing`). Rolling back past one, restore every person and the template (`template` as the id) from the backup you made before the upgrade, as in [Restore one person](#restore-one-person); what they did since is lost. These versions are:
  - the version where a copied bot starts on first open: `0006_bot_start`;
  - the version where bots start on **Sandbox**: `0008_bot_sandbox_permission`;
  - the version where every bot greets on its first open: `0009_bot_start_all`.
  - the version with three bot modes and [approvals](#approvals): `0010_bot_modes`. A backup from before it brings back each bot's level (**Ask first**, **Sandbox**, **Auto**, **Full access**) and its **Always approve** list; the person's approvals, their trusted servers and **Don't ask again** answers made since are lost.

### Images from CI

GitHub Actions (the **Images** workflow) builds all Vinci images for amd64 and arm64 and publishes them to GitHub Container Registry as `ghcr.io/meetvinci/vinci-<image>`:

| Trigger | Tags |
| --- | --- |
| A release tag `vX.Y.Z` | `vX.Y.Z` |
| A push to `main` | `main` and the full commit |
| A manual run on any branch or tag (`gh workflow run images.yml --ref <branch>`) | the full commit |

There is no `latest`. The workflow pushes with its own `GITHUB_TOKEN`; it needs no secret. A newer push to main cancels a main build still running; release tags and manual runs always finish. GitHub keeps every version, so rolling back to any earlier release or commit only needs its tag.

The packages are public: servers pull them with no `docker login` and no password to keep. GitHub creates each package private the first time the workflow pushes it, so a new image needs an org owner to set it public once: the package's page under the `meetvinci` organization, **Package settings**, **Change visibility**, **Public**. Until then a server's pull fails with `unauthorized` or `denied`.

Releases up to `v0.1.7` were published only to an old private registry (`registry.example.com/vinci/`); nothing new is published there. An install still on it moves as [Images from GitHub Container Registry](#images-from-github-container-registry) says.

## Status and logs

```sh
docker compose ps                        # every container and its health
bun deploy.ts status                     # the Vinci version, each person's Vinci, sandbox and disk, the server's free space; exits non-zero on a problem
docker stats --no-stream                 # memory and CPU per container
docker compose logs hub --since 1h       # the hub: logins refused, users loaded, pairing
docker compose logs hub | grep -B1 -A9 'hub-audit'   # admin reads and changes since the hub container started; the full trail is in Activity
docker compose logs daemon-<id> -f       # one person's Vinci, live
docker compose logs sandbox-<id>         # their sandbox: start, firewall wait
```

**Give this to your agent:**

> On `root@<server>`, in `/opt/vinci`, report `docker compose ps`, `bun deploy.ts status`, `docker stats --no-stream` and any error in `docker compose logs --since 1h`. Change nothing.

## Tear down

Removes the team's Vinci from the server, and the tunnel from Cloudflare if it has one. Back up everyone first if anything may be needed later. Do the steps in this order: the connector must stop before Cloudflare deletes the tunnel.

1. On the server, stop and remove the containers and networks, then remove the firewall's rules. Volumes stay:

   ```sh
   cd /opt/vinci && docker compose down && bun deploy.ts firewall remove
   ```

   Expected: `Removed VINCI-DAEMONS and its jump from DOCKER-USER` and the same for `VINCI-DAEMONS-HOST` and `INPUT`.

2. With the tunnel only: on your computer, in the Vinci repository, list what the Cloudflare script would delete. Use the same `--zone`, `--hostname` and `--name` as at install:

   ```sh
   CLOUDFLARE_API_TOKEN="$(op read '<token reference>')" bun scripts/deploy.ts cloudflare destroy --zone <domain> --hostname <team>.<domain> --name vinci-<team>
   ```

   It lists the DNS record and the tunnel. Check that they name `vinci-<team>` and `<team>.<domain>`, then run the same command with `--yes` to delete exactly those. Expected: one `Deleted …` line per object. Without the tunnel, delete the hostname's DNS record yourself.

3. Only when nobody's data is needed any more, delete it on the server, by name:

   ```sh
   docker volume rm vinci_ipc $(docker volume ls -q --filter name=^vinci_data-) $(docker volume ls -q --filter name=^vinci_disk-) $(docker volume ls -q --filter name=^vinci_sandbox-)
   umount /opt/vinci/disks/*/ ; systemctl disable vinci-disks.service ; rm /etc/systemd/system/vinci-disks.service
   docker volume rm vinci_postgres-data vinci_caddy-data
   for image in daemon sandbox web hub provisioner firewall api indexer; do docker rmi ghcr.io/meetvinci/vinci-$image:<tag>; done
   rm -rf /opt/vinci
   ```

   This deletes every person's bots, chats, files and keys, their sandbox disks in `/opt/vinci/disks`, and the backups in `/opt/vinci/backups`. Never use `docker system prune` or `docker volume prune` instead: they act on everything on the server.

**Give this to your agent:**

> Tear down the Vinci team install on `root@<server>`: run `docker compose down`, then `bun deploy.ts firewall remove`, in `/opt/vinci`. If it uses the Cloudflare Tunnel, then in my Vinci checkout, with `CLOUDFLARE_API_TOKEN` read from `<where you keep it>` inside the command, run `bun scripts/deploy.ts cloudflare destroy --zone <domain> --hostname <team>.<domain> --name vinci-<team>`, show me the list, and check that every object carries `vinci-<team>` or `<team>.<domain>`. Run it again with `--yes` only after I confirm. Keep the volumes and `/opt/vinci` unless I say to delete the data.
