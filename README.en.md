# Dogy

[Português](README.md)

Documents, work items, meetings and a map of the links between them, organized by space.
It runs on your computer or on your server. AI programs, such as Claude Code and Cursor, can read and
edit your Dogy through an MCP address (the standard these programs use to talk to others).

The project is new: make backups, and do not make it the only home of anything important.
Some screens exist only in Portuguese. Read the [known limits](#known-limits) too.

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

## Turn on MCP

1. In Dogy, open **Settings**, **Access tokens**.
2. Turn on **Permitir programas de IA nesta Dogy (MCP)** (allow AI programs). A new installation
   starts with it off.
3. Click **Criar token** (create token). The screen shows the steps for Claude Code, Cursor, Claude
   Desktop and others, already with the address of your installation.

More details and troubleshooting: [HOW-TO-CONNECT.md](HOW-TO-CONNECT.md).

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
- **Language.** Dogy's own screens (work items, meetings, brain and access tokens) exist only in
  Portuguese. The MCP server also answers in Portuguese.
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

## License

Dogy is free software under the [AGPL-3.0](LICENSE). It is a modified work, based on the open source
core of [Docmost](https://github.com/docmost/docmost) 0.98.1, with changes since December 2026.
Docmost, Inc. and its contributors own the rights to the original code. Dogy is independent: they do
not make, sponsor or endorse it.

The source code of the running version and the notices of the libraries are on the **About and licenses** screen of
the program. If you change Dogy and let other people use it over a network, they are entitled to the
code with your changes. That screen already delivers it.
