# Como conectar uma IA à Dogy

[English](HOW-TO-CONNECT.md)

A Dogy tem um endereço próprio (MCP, o padrão que programas de IA usam para falar com outros
programas). Com ele, Claude Code, Claude Desktop, Cursor e outros leem e alteram a sua Dogy.
A Dogy roda no seu computador ou servidor, mas o que a IA ler vai para a empresa dela, como em
qualquer conversa.

Ainda não instalou? Comece pelo [README](README.md).

## 1. Ligue o MCP e crie o token

1. Abra **Configurações**, **Tokens de acesso**.
2. Ligue **Permitir programas de IA nesta Dogy (MCP)**. Só administradores veem essa chave, e numa
   instalação nova ela começa desligada. Desligar corta todos os tokens na hora.
3. Clique em **Criar token**. Dê um nome, escolha a permissão, os espaços e a validade. Comece com
   **Só leitura**. Token que escreve ou que não vence pede a sua senha.
4. Copie o valor. Ele aparece **uma vez**. Guarde como senha: não cole em conversa, e-mail
   ou arquivo que vai para o git.

Perdeu ou vazou? Clique em **Revogar** e crie outro. O acesso para na hora.
Trocar a sua senha também revoga todos os tokens, a não ser que você desmarque a opção. Redefinir a
senha esquecida revoga sempre.

## 2. Conecte o programa

**O jeito mais fácil:** a parte **Conectar** da tela Tokens de acesso mostra tudo isto já com o
endereço da sua Dogy. Abaixo, o endereço é o de uma instalação comum, `http://localhost:3000/mcp`.
Troque pelo seu, se for outro, e troque `<SEU_TOKEN>` pelo valor copiado.

### Claude Code

O token não entra no comando, porque ficaria no histórico do terminal. Cole do jeito que está:
o terminal pede o token e não mostra o que você cola.

Windows, no PowerShell:

```powershell
& {
  $t = Read-Host "Token" -AsSecureString
  [Environment]::SetEnvironmentVariable("DOGY_TOKEN", [Net.NetworkCredential]::new("", $t).Password, "User")
  claude mcp add --transport http --scope user dogy http://localhost:3000/mcp --header 'Authorization: Bearer ${DOGY_TOKEN}'
}
```

Mac ou Linux, com bash, zsh ou fish 3 ou mais novo:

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

Feche o terminal, abra outro e confira com `claude mcp list`. Vale para todas as suas pastas.

O token fica na variável `DOGY_TOKEN` do seu usuário, que os seus outros programas conseguem ler. No
Mac e no Linux ela vem do arquivo `~/.dogy-token`, que só o seu usuário abre. O arquivo do Claude Code
guarda só o nome da variável.

Para desfazer: `claude mcp remove --scope user dogy`. Depois, no Windows,
`[Environment]::SetEnvironmentVariable("DOGY_TOKEN", $null, "User")`; no Mac e no Linux, `rm ~/.dogy-token`.

### Cursor

No arquivo `.cursor/mcp.json` da sua pasta de usuário:

```json
{
  "mcpServers": {
    "dogy": {
      "url": "http://localhost:3000/mcp",
      "headers": { "Authorization": "Bearer <SEU_TOKEN>" }
    }
  }
}
```

### Claude Desktop

Ele inicia um comando local. Instale o [Node.js](https://nodejs.org) 22 ou mais novo, baixe o conector na
tela Tokens de acesso (é o arquivo `scripts/mcp-stdio.mjs` deste projeto) e guarde na sua pasta de usuário.
No Claude Desktop, abra Configurações, Desenvolvedor, Editar configuração, e cole com o caminho do
conector:

```json
{
  "mcpServers": {
    "dogy": {
      "command": "node",
      "args": ["C:\\Users\\SEU_USUARIO\\dogy-mcp.mjs"],
      "env": {
        "DOGY_URL": "http://localhost:3000/mcp",
        "DOGY_TOKEN": "<SEU_TOKEN>"
      }
    }
  }
}
```

No Mac, o caminho é como `/Users/seu_usuario/dogy-mcp.mjs`. Fora do seu computador, só vale endereço com
`https`. Feche e abra o Claude Desktop.

### Outros

Servidor do tipo HTTP (Streamable HTTP), endereço `http://localhost:3000/mcp`, cabeçalho `Authorization`
com o valor `Bearer <SEU_TOKEN>`. Cole o token só no campo do cabeçalho, nunca na conversa.

## 3. O que a IA consegue fazer

| Ferramenta | O que faz | Permissão |
| --- | --- | --- |
| `listar_espacos` | Mostra os espaços permitidos | Leitura |
| `buscar` | Procura nas páginas, tarefas e reuniões. Nas falas, só as que você transcreveu | Leitura |
| `listar_paginas`, `ler_pagina` | Lista e lê páginas | Leitura |
| `listar_tarefas`, `ler_tarefa` | Lista e lê tarefas | Leitura |
| `listar_reunioes`, `ler_reuniao` | Lista reuniões e lê resumo, assuntos e demandas. As falas, só se você transcreveu | Leitura |
| `listar_contextos`, `ver_ligacoes` | Mostra o mapa do Cérebro | Leitura |
| `criar_pagina`, `editar_pagina` | Cria, acrescenta, troca um trecho, renomeia | Escrita |
| `criar_tarefa`, `atualizar_tarefa` | Cria e atualiza, inclusive o status | Escrita |
| `criar_reuniao` | Cria com a transcrição em texto | Escrita |
| `criar_ligacao` | Liga dois itens | Escrita |

Nenhuma apaga. Cada edição de página fica no histórico dela, com a versão de antes.

Experimente: "Use a dogy e liste minhas tarefas atrasadas."

**Cuidado:** um texto guardado numa página pode tentar dar ordens à IA. A Dogy avisa a IA para não
obedecer, mas isso não é garantia. Dê escrita só quando precisar e só nos espaços necessários.

Imagem, vídeo ou site de fora que a IA puser numa página vira link comum: só abre se você clicar.
Texto que demora mais de 5 segundos para converter é recusado.

## 4. Se não funcionar

| Aviso | O que fazer |
| --- | --- |
| Não conecta | A Dogy está desligada. Na pasta do projeto, rode `docker compose start` |
| 401 | Token errado, vencido ou revogado. Crie outro |
| 403, MCP desligado | Um administrador liga na tela Tokens de acesso |
| 403, origem não permitida | Use `localhost` ou o endereço do `APP_URL`, e não o nome ou o número do computador na rede |
| 429 | Muitas chamadas. Espere um minuto |
| Faltam ferramentas de escrita | O token é só de leitura |
| O nome `dogy` já existe | `claude mcp remove --scope user dogy` e cole de novo |
