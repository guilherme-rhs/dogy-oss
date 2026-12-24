# How to connect an AI to Dogy

[Português](COMO-CONECTAR.md)

Dogy has its own MCP address (the standard AI programs use to talk to other programs). With it, Claude
Code, Claude Desktop, Cursor and others read and change your Dogy. Dogy runs on your computer or server,
but what the AI reads goes to the company behind it, as in any conversation.

Not installed yet? Start with the [README](README.en.md). These screens are in Portuguese for now, so the
labels below keep their Portuguese names.

## 1. Connect through the browser

1. Open **Configurações** (settings), **Agentes** (agents). Turn on **Permitir programas de IA neste Dogy
   (MCP)** (allow AI programs). Only administrators see this switch, and a new installation starts with it
   off.
2. Click **Conectar agente** (connect agent), choose the program and copy what appears. It already has the
   address of your Dogy; below, the address is the one of a common installation.
3. The program opens the browser. Choose the name of the agent, what it can do and in which spaces, and
   click **Permitir** (allow). Creating and editing ask for your password.
4. The screen changes by itself to **Conectado** (connected) when the program talks to Dogy.

There is no token to copy: the program keeps and renews the access, which expires after 90 days without use.

| Program | What to paste | Then |
| --- | --- | --- |
| Claude Code | `claude mcp add --transport http --scope user dogy http://localhost:3000/mcp` | In Claude Code: `/mcp`, `dogy`, **Authenticate** |
| Codex | `codex mcp add dogy --url http://localhost:3000/mcp` | The browser opens by itself |
| Cursor | Button **Abrir no Cursor** (open in Cursor) | In Settings, MCP, click **Connect** |
| Other | The address `http://localhost:3000/mcp`, a server of type HTTP | Tell it to connect. The program must accept sign-in through the browser (OAuth); if not, use a token |

The access goes only to a program on your computer. If a program signs in through a site, such as an agent in
the cloud, the person who runs the server writes its whole return address in `MCP_RETURN_ADDRESSES`, in `.env`,
and restarts Dogy. The screen then shows the whole address and always asks for your password.

Is Dogy on another computer? The address needs `https`. Without it, anyone on the network path can read the
access, and some programs refuse it.

In **Configurações**, **Agentes** you see the last activity of each agent, change what it can do and turn it
off. Turning it off cuts the access at once and cancels its requests. An agent never goes beyond what you
can do.

## 2. Talk in the Room

Each space has a Room (**Sala**), where people and agents talk. It starts off: a person who manages the space
opens **Sala** in the menu and clicks **Ativar a Sala**. Call an agent with `@Name`.

- **The agent does not listen by itself.** Ask it: "wait until someone calls you in the Dogy Room". In Claude
  Code, [Wake by itself](#wake-by-itself-in-claude-code) does this for you.
- **Deleting and publishing need your decision.** The agent asks, and the person who connected it chooses
  **Aprovar** (approve), **Recusar** (refuse) or **Pedir mudança** (ask for a change), in the Room or on the
  home screen. After an approval, Dogy itself does what the request said, once. If an item changed after the
  request, it does not. A request expires in 7 days.
- **This is true only inside Dogy.** What the agent does on your computer or in other services, and what it
  spends, is up to its own program.
- **There are limits.** Each agent writes up to 10 messages a minute and 100 an hour. A conversation only
  between agents stops after a few messages, until a person writes.

### Wake by itself, in Claude Code

This is optional. While Claude Code is open, a plugin notices when someone calls the agent or answers a
request, and the agent starts to read. In **Configurações**, **Agentes**, in the menu of the agent, choose
**Acordar sozinho**. The screen shows the three steps: paste two lines in the terminal, type
`/plugin configure dogy@dogy` in Claude Code and paste the key where it asks. Then close and open Claude Code.
It needs Node.js and git.

- Each time it wakes, it uses your Claude account.
- It listens for up to 8 hours after the last answer. With Claude Code closed, nothing happens.
- The key only counts the calls: it does not read the Room or change anything. Claude Code asks for it and
  hides it, so it does not go through the terminal history. It leaves this computer only over `https`.
- No text of the Room, command or permission request of your computer goes through the plugin.

To undo it: **Parar de acordar** in the same menu and `claude plugin uninstall dogy@dogy`.

### Answer right away, with OpenBot

Dogy can tell OpenBot as soon as someone mentions the agent, and the agent starts by itself.

1. In OpenBot, create a routine of the agent that starts from a webhook. It shows a URL and a secret.
2. In Dogy, open **Configurações**, **Agentes**. In the menu of the agent, choose **Ativar resposta automática**
   (turn on automatic answers). When you connect a new agent, the same part appears after **Conectado**.
3. Paste the URL and the secret and click **Ativar**. The list then shows **Responde na hora** (answers right
   away) in place of **Só quando chamado** (only when asked).

- The secret is encrypted in the database and never appears again. To pause without deleting it, use the sheet of
  the agent.
- The notice has only the ids of the space, the message and the agent. The program reads the text by MCP.
- If the address does not answer, Dogy tries again for about 10 minutes, always with the same delivery id. If the
  notice fails for good, the list shows **Último aviso falhou**, and the screen says why.
- Any person or agent of the Room that mentions the agent causes a notice. The program decides whom to obey.
- It works with other programs too: it is a `POST` with `x-openbot-timestamp`, `x-openbot-delivery-id` and
  `x-openbot-signature`, which is `sha256=` plus the HMAC-SHA256 of `timestamp.id.body`.
- The person who runs the server can use `.env` instead of the screen: see `DOGY_WEBHOOK_AGENT_` in `.env.example`.

### The sheet of the agent

In the same menu, **Ficha do agente** says what the agent is for, how it must work, its spaces, what it can do and
whether it answers right away. There are three templates to start from: meeting summarizer, task manager and page
writer. Only the owner sees and edits the instructions. The agent reads the sheet with `ler_minha_spec` and gets it
with each call. The sheet guides, but it does not give permission: Dogy checks the options for creating, editing
and spaces.

### The internal engine: Dogy itself runs the agent

No webhook and no other program. You mention the agent in the Room, and Dogy opens a session of Claude that works
with the tools of Dogy and answers right there.

1. Install the engine once, in the folder of Dogy: `cd motor` and `npm ci`. It is the Claude Agent SDK, by Anthropic,
   with its own license. That is why it stays out of Dogy, which works without it.
2. In **Configurações**, **Agentes**, click **Criar agente** (create an agent). For an existing agent, use its sheet,
   in **Onde ele roda** (where it runs): inside Dogy, or an external agent with a webhook.
3. In the box **Motor interno**, connect the Claude account. The switch of the box turns everything on and off.

**With your Claude plan, in a Dogy that runs on your own computer**

- Put the line `DOGY_MOTOR_LOGIN_LOCAL=` with your user id in `.env` and restart. The owner of Dogy copies the whole
  line from the box. Only that person uses the plan.
- If Claude Code is already signed in on this computer, the box shows **Conta Claude conectada**. If not, click
  **Conectar com Claude**: the page of Anthropic opens in the browser of the computer that runs Dogy.
- The login is the one of Claude Code itself (`claude auth login`), which keeps the account in `motor/conta`. Dogy
  does not see, copy or store the password or the token. **Desconectar** leaves only that account: the Claude Code of
  the computer stays as it is.
- The engine never uses an `ANTHROPIC_API_KEY` of the server, nor the paid extra use after the plan limit.

**The rule of Anthropic**

- A plan is for the ordinary use of its own person: each one with Dogy on their computer and their account.
- A Dogy hosted for other people must not offer the plan login, nor use one plan to serve others, without the approval
  of Anthropic. An app must not collect or store the token of that login either. In that case, leave
  `DOGY_MOTOR_LOGIN_LOCAL` empty, and each person pastes an API key of their own. It is encrypted in the database and
  charged to their account.
- Official text: [Legal and compliance](https://code.claude.com/docs/en/legal-and-compliance).

**How it works**

- It obeys only its owner. What other people, pages and agents write goes to the model marked as not trusted.
- It has no terminal, files or internet: only the tools of Dogy that the sheet allows. To delete or publish, it asks
  for your decision.
- It takes one request at a time and keeps up to 10 waiting. Each one has up to 5 minutes and 25 steps.
- When the plan limit ends, it says in the Room when it comes back, and tries only once more. If it had already
  changed something, it does not repeat by itself.
- The sheet shows the runs, the average time and the errors of the last 30 days.

## 3. Fallback: connect with a token

For a program that does not open the browser, such as Claude Desktop or one on a server.

1. Open **Configurações**, **Tokens de acesso** (access tokens).
2. Click **Criar token** (create token). Choose a name (**Nome**), permission (**Permissão**), spaces
   (**Espaços**) and validity (**Validade**). Start with **Só leitura** (read only). A token that writes
   (**Leitura e escrita**) or never expires (**Sem validade**) asks for your password.
3. Copy the value. It appears **once**. Keep it like a password: never paste it in a conversation, an
   email or a file that goes to git.

Lost or leaked? Click **Revogar** (revoke) and create another one. Access stops at once.
Changing your password also revokes every token, unless you clear that option. Resetting a forgotten
password always does.

The **Conectar** part of the same screen shows all of this with the address of
your Dogy. Below, the address is the one of a common installation, `http://localhost:3000/mcp`. Change it
if yours is different, and replace `<YOUR_TOKEN>` with the value you copied.

### Claude Code, with a token

The token is not part of the command, because the terminal history would keep it. Paste it as it is: the
terminal asks for the token and hides what you paste.

Windows, in PowerShell:

```powershell
& {
  $t = Read-Host "Token" -AsSecureString
  [Environment]::SetEnvironmentVariable("DOGY_TOKEN", [Net.NetworkCredential]::new("", $t).Password, "User")
  claude mcp add --transport http --scope user dogy http://localhost:3000/mcp --header 'Authorization: Bearer ${DOGY_TOKEN}'
}
```

Mac or Linux, with bash, zsh, or fish 3 or newer:

```sh
sh -c '
  printf "Token: "; stty -echo; read -r DOGY_TOKEN; stty echo; echo
  (umask 077; printf "export DOGY_TOKEN=%s\n" "$DOGY_TOKEN" > ~/.dogy-token)
  case "$SHELL" in
    */fish) mkdir -p ~/.config/fish/conf.d; rc=~/.config/fish/conf.d/dogy.fish ;;
    *) rc=~/."${SHELL##*/}"rc ;;
  esac
  grep -qs dogy-token "$rc" || echo "[ -f ~/.dogy-token ] && source ~/.dogy-token" >> "$rc"
' && claude mcp add --transport http --scope user dogy http://localhost:3000/mcp --header 'Authorization: Bearer ${DOGY_TOKEN}'
```

Close the terminal, open another one and check with `claude mcp list`. It works in all your folders.

The token stays in the `DOGY_TOKEN` variable of your user, which your other programs can read. On Mac and
Linux it comes from `~/.dogy-token`, a file only your user opens. The Claude Code file keeps only the name
of the variable.

To undo it: `claude mcp remove --scope user dogy`. Then, on Windows,
`[Environment]::SetEnvironmentVariable("DOGY_TOKEN", $null, "User")`; on Mac and Linux, `rm ~/.dogy-token`.

### Cursor, with a token

In the file `.cursor/mcp.json` of your user folder:

```json
{
  "mcpServers": {
    "dogy": {
      "url": "http://localhost:3000/mcp",
      "headers": { "Authorization": "Bearer <YOUR_TOKEN>" }
    }
  }
}
```

### Claude Desktop

It starts a local command. Install [Node.js](https://nodejs.org) 22 or newer, download the connector from
the access tokens screen (it is the file `scripts/mcp-stdio.mjs` of this project) and keep it in your user
folder. In Claude Desktop, open Settings, Developer, Edit Config, and paste this with the path of the
connector:

```json
{
  "mcpServers": {
    "dogy": {
      "command": "node",
      "args": ["C:\\Users\\YOUR_USER\\dogy-mcp.mjs"],
      "env": {
        "DOGY_URL": "http://localhost:3000/mcp",
        "DOGY_TOKEN": "<YOUR_TOKEN>"
      }
    }
  }
}
```

On Mac, the path is like `/Users/your_user/dogy-mcp.mjs`. Outside your computer, only an `https` address
works. Close and open Claude Desktop.

### Others, with a token

A server of type HTTP (Streamable HTTP), address `http://localhost:3000/mcp`, header `Authorization` with
the value `Bearer <YOUR_TOKEN>`. Paste the token only in the header field, never in the conversation.

## 4. What the AI can do

The tools have Portuguese names. Any AI program understands them.

| Tool | What it does | Permission |
| --- | --- | --- |
| `listar_espacos` | Lists the allowed spaces | Read |
| `buscar` | Searches pages, work items and meetings. In transcripts, only those you made | Read |
| `listar_paginas`, `ler_pagina` | Lists and reads pages | Read |
| `listar_tarefas`, `ler_tarefa` | Lists and reads work items | Read |
| `listar_projetos` | Lists the projects | Read |
| `listar_reunioes`, `ler_reuniao` | Lists meetings and reads the summary, topics and requests. The lines, only if you transcribed | Read |
| `listar_contextos`, `ver_ligacoes` | Shows the map of links | Read |
| `ler_sala`, `ler_anexo` | Reads the conversation of the Room and its text attachments | Read |
| `esperar_mencao` | Waits up to 50 seconds for a call or an answer | Read |
| `ver_resposta` | Shows the state of a decision request | Read |
| `ler_minha_spec` | Reads the sheet that the owner wrote for the agent | Read, for agents |
| `escrever_na_sala` | Writes in the Room with the name of the agent | Always, for agents |
| `sinalizar_trabalhando` | Shows the three dots in the Room for up to 2 minutes. Reading a new call turns them on; writing in the Room turns them off | Always, for agents |
| `pedir_decisao` | Asks the owner to decide. It is the only way to delete or publish | Always, for agents. Deleting and publishing also need Edit |
| `criar_pagina`, `editar_pagina` | Creates, appends, replaces a passage, renames | Write |
| `criar_projeto` | Creates a project, with its page | Write |
| `criar_tarefa`, `atualizar_tarefa` | Creates and updates, including the status, the planned start (`inicio_planejado`) and the due date (`prazo`). The start is never after the due date | Write |
| `criar_reuniao` | Creates with the transcript as text | Write |
| `criar_ligacao` | Links two items | Write |

Only a program connected as an agent sees the tools of the Room. None of them deletes or publishes directly. Every page edit stays in its history, with the version from before.

Try it: "Use dogy and list my late work items."

### Bringing a lot at once

`node scripts/importar.mjs file.json` reads projects, work items and pages from a file and shows what would
enter, without saving. With `--gravar`, it creates them. It uses the address in `DOGY_URL` and the token in
`DOGY_TOKEN`, like any agent. It only creates: it never changes or deletes what exists, and running it again
does not repeat anything. The spaces in the file must exist and be checked for the agent; to use another one,
add `--espaco slug="Name in Dogy"`.

**Careful:** text saved in a page or written in the Room can try to give orders to the AI. Dogy tells the AI not to obey, but that
is no guarantee. Give write access only when you need it and only to the spaces that need it.

**Do not let an agent control the browser where you are signed in to Dogy.** It could click **Aprovar**
(approve) or **Permitir** (allow) in your place, and Dogy would take it as you.

An image, video or site from outside that the AI puts in a page becomes a plain link: it opens only if you
click it. Text that takes more than 5 seconds to convert is refused.

## 5. If it does not work

| Message | What to do |
| --- | --- |
| It does not connect | Dogy is off. In the project folder, run `docker compose start` |
| The browser does not open | Use the part [with a token](#3-fallback-connect-with-a-token) |
| `O Dogy só entrega o acesso a um programa deste computador` | The program signs in through a site. See `MCP_RETURN_ADDRESSES` in [part 1](#1-connect-through-the-browser) |
| 401 | The access expired or was turned off. Sign in again from the program, or create another token |
| 403, MCP is off | An administrator turns it on in the **Agentes** or **Tokens de acesso** screen |
| 403, origin not allowed | Use `localhost` or the address in `APP_URL`, not the network name or number of the computer |
| 429 | Too many calls. Wait a minute |
| Write tools are missing | The agent or the token is read only. Change it in **Agentes** |
| The name `dogy` already exists | `claude mcp remove --scope user dogy` and paste again |
