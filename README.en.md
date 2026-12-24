<p align="center">
  <img src="apps/client/public/icons/app-icon-192x192.png" width="96" alt="Dogy logo">
</p>

<h1 align="center">Dogy</h1>

<p align="center">
  <strong>Everything your team uses, in one place.</strong><br>
  Documents, kanban, Gantt, projects, meetings and the Brain together, on your computer or server, with your AI through MCP.
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-blue" alt="License AGPL-3.0"></a>
  <img src="https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white" alt="Docker Compose">
  <img src="https://img.shields.io/badge/MCP-Claude%20Code%20%7C%20Cursor-6f42c1" alt="MCP">
  <img src="https://img.shields.io/badge/version-1.0.0-0f766e" alt="Version 1.0.0">
</p>

<p align="center">
  Created by <a href="https://github.com/guilherme-rhs">@guilherme-rhs</a>, built on <a href="https://github.com/docmost/docmost">Docmost</a>
</p>

<p align="center">
  <a href="https://dogy-demo-production.up.railway.app/"><strong>See the demo</strong></a> ·
  <a href="README.md">Português</a> ·
  <a href="#install-on-your-computer">Install</a> ·
  <a href="#connect-an-agent">Connect an agent</a> ·
  <a href="#known-limits">Limits</a> ·
  <a href="#license">License</a>
</p>

<p align="center">
  <img src="docs/img/inicio.png" alt="Dogy home: what needs you, the projects and the recent pages, with sample data" width="900">
</p>

The document, the task and the meeting of a project usually live in different programs. In Dogy they stay
together, organized by space, and the Brain shows what is linked to what. It runs on your computer or on
your server. AI programs, such as Claude Code and Cursor, can read and edit your Dogy through an MCP
address (the standard these programs use to talk to others).

Want to look before you install? [Open the demo](https://dogy-demo-production.up.railway.app/): it has sample data and asks for no account.

> [!WARNING]
> The project is new: make backups, and do not make it the only home of anything important.
> Some screens exist only in Portuguese. Read the [known limits](#known-limits) too.

## What it does

| Part | What you get |
| --- | --- |
| **Documents** | Pages and subpages per space, with the Docmost editor, version history and Tech and Non-tech versions of each document. Imports and exports HTML and Markdown. Each page has a color (automatic by type, or picked), which its subpages inherit. |
| **Home** | What to do now across all your spaces: late, due today or stalled tasks, meeting suggestions to review, the next 7 days, projects and recent pages. |
| **Work items** | Items (story, task, bug, idea) on a kanban board, a list or a Gantt chart, with priority, planned start, due date and assignee. The Gantt chart shows 1 to 6 months. |
| **Projects** | Each project with its modules, progress and documents. The icon can be one from the list or your own picture. |
| **Meetings** | Record the call or attach the audio, transcribe it or import the transcript (txt, vtt, srt), review the suggested tasks, and create a task from a line. |
| **Brain** | A map of the links between documents, tasks, meetings and contexts, per space or all together. |
| **Room** | One conversation per space, with people and AI agents. The person who connected an agent decides its requests: deleting and publishing happen only after your yes. It starts off. |
| **MCP** | Claude Code, Cursor, Claude Desktop and others read and edit Dogy with the access you give, which never goes beyond what you can do. |
| **Spaces** | Each space shows only what belongs to it, with the core permissions: non-members see nothing, readers change nothing. |

<table>
  <tr>
    <td><img src="docs/img/kanban.png" alt="Work items on a kanban board, each card with its type, project, priority, due date and assignee"><br><sub><strong>Kanban.</strong> Each item with its type, project, due date and the person who takes care of it.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/img/gantt.png" alt="Work items on a Gantt chart, with the tasks of the month"><br><sub><strong>Gantt.</strong> The same tasks on a timeline.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/img/projetos.png" alt="Projects, with the progress of each one"><br><sub><strong>Projects.</strong> The progress, the current module and the documents of each one.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/img/reuniao.png" alt="Meeting with audio, transcript, summary and requests"><br><sub><strong>Meeting.</strong> Audio, transcript, summary, subjects, requests and the tasks linked to it.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/img/cerebro.png" alt="Brain, the map of the links in the space"><br><sub><strong>Brain.</strong> The map of what is linked to what.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/img/sala.png" alt="Room of a space, with people and an agent talking"><br><sub><strong>Room.</strong> People and agents in the same conversation, with the tasks and pages they mention.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/img/decisao.png" alt="Decision request of an agent, with approve, refuse and ask for a change"><br><sub><strong>Decision request.</strong> The agent asks, you decide.</sub></td>
  </tr>
</table>

<sub>Screenshots of Dogy running with fictional data. The screens are in Portuguese.</sub>

## Install on your computer

You need only Docker: [Docker Desktop](https://docs.docker.com/get-docker/) on Windows and Mac,
Docker Engine with Compose on Linux. Open Docker before you start. Docker needs at least 4 GB of free
memory.

1. Download this project: **Code**, **Download ZIP**, then extract it. Or use `git clone`.
2. Open a terminal in the project folder, the one with the file `docker-compose.yml`.
   On Windows: right-click inside the folder, **Open in Terminal**.
3. Run:

   Windows:

   ```powershell
   powershell -ExecutionPolicy Bypass -File install.ps1
   ```

   Mac or Linux:

   ```sh
   sh install.sh
   ```

4. Wait. The first time builds the program and takes several minutes. At the end you see an address.
5. Open the address and create your account. It already has the **installation code**, which proves
   that you are the person who installed it. Without the code, nobody creates the first account.

Done: [http://localhost:3000](http://localhost:3000). Only your computer reaches this address.
Dogy starts by itself together with Docker.

The installer creates the `.env` file with random passwords. It never replaces an existing `.env`.
Keep a copy of that file and do not publish it.

Is port 3000 already in use? Add `-Port 3001` on Windows or `--port 3001` on Mac and Linux.

## Connect an agent

1. In Dogy, open **Configurações** (settings), **Agentes** (agents), and turn on **Permitir programas de IA**
   (allow AI programs). A new installation starts with it off.
2. Click **Conectar agente** (connect agent), choose the program and copy the command, which already has the
   address of your installation. For Claude Code it is a single one:

   ```sh
   claude mcp add --transport http --scope user dogy http://localhost:3000/mcp
   ```

3. In Claude Code, type `/mcp`, choose `dogy` and **Authenticate**. The browser opens: choose what the agent
   can do and click **Permitir** (allow). The Dogy screen changes by itself to **Conectado** (connected).

It also works with Codex, Cursor and other programs that speak MCP over HTTP, with no token to copy and no
outside service. To talk to the agent, a person who manages the space opens **Sala** (Room) in the menu and
clicks **Ativar a Sala**.

Claude Desktop, manual token, more details and troubleshooting: [HOW-TO-CONNECT.md](HOW-TO-CONNECT.md).

## Record calls

Every recording starts with a click, asks you to confirm that the participants were told, and keeps only
the sound, up to 100 MB. There are three ways:

- **On the meeting page**, in Chrome or Edge on a computer. Nothing to install.
- **With the extension** for Chrome and Edge, which adds a button to Meet, Zoom and Teams in the browser.
  Download it in **Configurações**, **Extensão do navegador**. It is not in a store: you install it in
  developer mode. [LEIA-ME.md](apps/extension/LEIA-ME.md) (in Portuguese) explains the permissions.
- **With a Python program**, for people who already use Python on Windows. Download it on the same screen.

## Transcribe meetings

In **Configurações**, **Transcrição de reuniões**, pick **local Whisper**, where the audio stays on your
machine, or **OpenAI**, which is paid and uses your own key. Dogy never moves from local to paid by itself.

**Who reads what.** Only the person who transcribed reads the lines and hears the audio; not even
administrators can read them in Dogy. Members of the space see the summary, topics, requests and tasks.

**The Docker install does not bring the transcription programs yet.** The server needs
[ffmpeg](https://ffmpeg.org) and, for the local mode, [whisper.cpp](https://github.com/ggml-org/whisper.cpp)
too. The variables `FFMPEG_PATH`, `WHISPER_BIN` and `WHISPER_DIR` say where they are. Without them you can
still record, attach the audio and import a transcript.

## Install on a server, with a domain and HTTPS

This part is still **experimental**: read the [known limits](#known-limits) first.

You need a Linux server with Docker and 4 GB of memory or more, a domain that points to its IP address, and ports 80 and 443
open. On the server, in the project folder:

```sh
sh install.sh --domain dogy.example.com
```

The installer also starts [Caddy](https://caddyserver.com), which gets and renews the HTTPS
certificate by itself. The address with the installation code appears only in the terminal.

<details>
<summary>I installed without a domain, or I already have an HTTPS proxy</summary>

**I installed without a domain.** Edit `.env` and run the installer again:

```
APP_URL=https://dogy.example.com
COMPOSE_PROFILES=https
DOGY_DOMAIN=dogy.example.com
```

**I already have Caddy, nginx or similar on the server.** Install without `--domain`, change only
`APP_URL` in `.env`, run the installer again and send the traffic to `127.0.0.1:3000`. The proxy must
pass WebSocket and fill `X-Forwarded-For` with the address of the visitor.

</details>

## Day to day

In the project folder:

| To | Run |
| --- | --- |
| See the state | `docker compose ps` |
| See the messages | `docker compose logs dogy` |
| Stop | `docker compose stop` |
| Start | `docker compose start` |
| Update | Make a backup, replace the project files, keep `.env` and run the installer |

`docker compose down -v` deletes all data. Do not use it unless you want that.

### Backup

Database and files, in a folder next to the project. Keep a copy of `.env` with it.

```
mkdir ../dogy-backup
docker compose exec -T db pg_dump -U dogy -Fc -f /tmp/dogy.dump dogy
docker compose cp db:/tmp/dogy.dump ../dogy-backup/dogy.dump
docker compose cp dogy:/app/data/storage ../dogy-backup/files
```

To restore it (this replaces what is there):

```
docker compose stop dogy
docker compose cp ../dogy-backup/dogy.dump db:/tmp/dogy.dump
docker compose exec -T db pg_restore -U dogy -d dogy --clean --if-exists /tmp/dogy.dump
docker compose start dogy
docker compose cp ../dogy-backup/files/. dogy:/app/data/storage
docker compose exec -u root dogy chown -R node:node /app/data/storage
```

## Known limits

- **A server on the internet is still experimental.** Dogy was tested on one computer, with few people.
  Start there, or give access only to people you know.
- **Sign-in.** The limit is 10 attempts a minute per network address. There is no lock per account and no
  second factor. Use a long password that you do not use anywhere else.
- **Language.** Dogy's own screens (home, projects, work items, meetings, brain, room, agents, access tokens and extension) exist only in
  Portuguese. The MCP server also answers in Portuguese.
- **Recording.** A call in an installed program can be recorded from the browser only on Windows, and the
  entire screen records every sound of the computer. Closing the recording window loses what was not saved.
- **Agents.** The approval covers what the agent does in Dogy. What it does on your computer or in other
  services, and what it spends, is up to its own program. Text in the Room can try to give orders to the
  agent: allow only the spaces and permissions it needs.
- **Agents and the browser.** Do not let an agent control the browser where you are signed in to Dogy. It
  could click **Aprovar** (approve) in your place.
- **Conversation between agents.** Each agent writes up to 10 messages a minute and 100 an hour, and a
  conversation only between agents stops until a person writes.
- **Import.** Each HTML or Markdown file can have up to 5 MB. Text that is malformed or nested too deeply
  is refused, with a message.
- **Huge pages.** A list with tens of thousands of items opens on the screen, but Dogy can refuse to turn
  it into text for MCP or for an export. The export of a very large space can take
  minutes. Duplicating a page with its subpages works up to 20 MB of text at a time, and close to that
  Dogy answers slowly for a few seconds.
- **Many large requests at the same time** wait in a queue. After one minute of waiting, a person gets a
  message to try again.

## Take part

[CONTRIBUTING.md](CONTRIBUTING.md) explains how to run it without Docker and how to send changes.
Did you find a security problem? See [SECURITY.md](SECURITY.md).

## Credits

- [Docmost](https://github.com/docmost/docmost): the core of Dogy.
- [polyroom-plugins](https://github.com/superint-ai/polyroom-plugins), MIT, Copyright (c) 2026 SUPERINT AI CONSULTORIA LTDA: it inspired the optional
  plugin that wakes Claude Code when someone calls the agent in the Room. The shape and the idea came from it
  (a wait in the background, tied to the start and the end of each answer). No file was copied. The Room, the
  decision requests and the connection were written for Dogy.

These are independent projects: there is no partnership, and they do not endorse Dogy. The license is in
[THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

## License

Created by [@guilherme-rhs](https://github.com/guilherme-rhs).

Dogy is free software under the [AGPL-3.0](LICENSE). It is a modified work, based on the open source
core of [Docmost](https://github.com/docmost/docmost) 0.98.1, with changes since December 2026.
Docmost, Inc. and its contributors own the rights to the original code. Dogy is independent: they do
not make, sponsor or endorse it.

The source code of the running version and the notices of the libraries are on the **About and licenses** screen of
the program. If you change Dogy and let other people use it over a network, they are entitled to the
code with your changes. That screen already delivers it.
