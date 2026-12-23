# How to connect an AI to Dogy

[Português](COMO-CONECTAR.md)

Dogy has its own MCP address (the standard AI programs use to talk to other programs). With it, Claude
Code, Claude Desktop, Cursor and others read and change your Dogy. Dogy runs on your computer or server,
but what the AI reads goes to the company behind it, as in any conversation.

Not installed yet? Start with the [README](README.en.md). The access tokens screen is in Portuguese for
now, so the labels below keep their Portuguese names.

## 1. Turn on MCP and create the token

1. Open **Settings**, **Access tokens**.
2. Turn on **Permitir programas de IA nesta Dogy (MCP)** (allow AI programs). Only administrators see
   this switch, and a new installation starts with it off. Turning it off cuts every token at once.
3. Click **Criar token** (create token). Choose a name (**Nome**), permission (**Permissão**), spaces
   (**Espaços**) and validity (**Validade**). Start with **Só leitura** (read only). A token that writes
   (**Leitura e escrita**) or never expires (**Sem validade**) asks for your password.
4. Copy the value. It appears **once**. Keep it like a password: never paste it in a conversation, an
   email or a file that goes to git.

Lost or leaked? Click **Revogar** (revoke) and create another one. Access stops at once.
Changing your password also revokes every token, unless you clear that option. Resetting a forgotten
password always does.

## 2. Connect the program

**The easy way:** the **Conectar** part of the access tokens screen shows all of this with the address of
your Dogy. Below, the address is the one of a common installation, `http://localhost:3000/mcp`. Change it
if yours is different, and replace `<YOUR_TOKEN>` with the value you copied.

### Claude Code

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

### Cursor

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

### Others

A server of type HTTP (Streamable HTTP), address `http://localhost:3000/mcp`, header `Authorization` with
the value `Bearer <YOUR_TOKEN>`. Paste the token only in the header field, never in the conversation.

## 3. What the AI can do

The tools have Portuguese names. Any AI program understands them.

| Tool | What it does | Permission |
| --- | --- | --- |
| `listar_espacos` | Lists the allowed spaces | Read |
| `buscar` | Searches pages, work items and meetings. In transcripts, only those you made | Read |
| `listar_paginas`, `ler_pagina` | Lists and reads pages | Read |
| `listar_tarefas`, `ler_tarefa` | Lists and reads work items | Read |
| `listar_reunioes`, `ler_reuniao` | Lists meetings and reads the summary, topics and requests. The lines, only if you transcribed | Read |
| `listar_contextos`, `ver_ligacoes` | Shows the map of links | Read |
| `criar_pagina`, `editar_pagina` | Creates, appends, replaces a passage, renames | Write |
| `criar_tarefa`, `atualizar_tarefa` | Creates and updates, including the status | Write |
| `criar_reuniao` | Creates with the transcript as text | Write |
| `criar_ligacao` | Links two items | Write |

None of them deletes. Every page edit stays in its history, with the version from before.

Try it: "Use dogy and list my late work items."

**Careful:** text saved in a page can try to give orders to the AI. Dogy tells the AI not to obey, but that
is no guarantee. Give write access only when you need it and only to the spaces that need it.

An image, video or site from outside that the AI puts in a page becomes a plain link: it opens only if you
click it. Text that takes more than 5 seconds to convert is refused.

## 4. If it does not work

| Message | What to do |
| --- | --- |
| It does not connect | Dogy is off. In the project folder, run `docker compose start` |
| 401 | The token is wrong, expired or revoked. Create another one |
| 403, MCP is off | An administrator turns it on in the access tokens screen |
| 403, origin not allowed | Use `localhost` or the address in `APP_URL`, not the network name or number of the computer |
| 429 | Too many calls. Wait a minute |
| Write tools are missing | The token is read only |
| The name `dogy` already exists | `claude mcp remove --scope user dogy` and paste again |
