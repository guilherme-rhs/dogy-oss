# Como conectar uma IA ao Dogy

[English](HOW-TO-CONNECT.md)

O Dogy tem um endereço próprio (MCP, o padrão que programas de IA usam para falar com outros
programas). Com ele, Claude Code, Claude Desktop, Cursor e outros leem e alteram o seu Dogy.
O Dogy roda no seu computador ou servidor, mas o que a IA ler vai para a empresa dela, como em
qualquer conversa.

Ainda não instalou? Comece pelo [README](README.md).

## 1. Conecte pelo navegador

1. Abra **Configurações**, **Agentes**. Ligue **Permitir programas de IA neste Dogy (MCP)**. Só
   administradores veem essa chave, e numa instalação nova ela começa desligada.
2. Clique em **Conectar agente**, escolha o programa e copie o que aparece. Já vem com o endereço do
   seu Dogy; abaixo, o endereço é o de uma instalação comum.
3. O programa abre o navegador. Escolha o nome do agente, o que ele pode fazer e em quais espaços, e
   clique em **Permitir**. Criar e editar pedem a sua senha.
4. A tela muda sozinha para **Conectado** quando o programa fala com o Dogy.

Não há token para copiar: o programa guarda e renova o acesso, que vence depois de 90 dias sem uso.

| Programa | O que colar | Depois |
| --- | --- | --- |
| Claude Code | `claude mcp add --transport http --scope user dogy http://localhost:3000/mcp` | No Claude Code: `/mcp`, `dogy`, **Authenticate** |
| Codex | `codex mcp add dogy --url http://localhost:3000/mcp` | O navegador abre sozinho |
| Cursor | Botão **Abrir no Cursor** | Em Settings, MCP, clique em **Connect** |
| Outro | O endereço `http://localhost:3000/mcp`, servidor do tipo HTTP | Mande conectar. O programa precisa aceitar a entrada pelo navegador (OAuth); senão, use um token |

O acesso só é entregue a um programa do seu computador. Se um programa entra por um site, como um agente na
nuvem, quem administra o servidor põe o endereço de volta completo em `MCP_RETURN_ADDRESSES`, no `.env`, e
reinicia o Dogy. Nesse caso a tela mostra o endereço inteiro e sempre pede a sua senha.

O Dogy está em outro computador? O endereço precisa de `https`. Sem ele, quem estiver no caminho da rede
consegue ler o acesso, e alguns programas recusam.

Em **Configurações**, **Agentes** você vê a última atividade de cada um, muda o que ele pode e desliga.
Desligar corta o acesso na hora e cancela os pedidos dele. O agente nunca passa do que você pode fazer.

## 2. Converse na Sala

Cada espaço tem uma Sala, onde pessoas e agentes conversam. Ela começa desligada: quem administra o espaço
abre **Sala** no menu e clica em **Ativar a Sala**. Chame um agente com `@Nome`.

- **O agente não fica ouvindo sozinho.** Peça a ele: "espere ser chamado na Sala do Dogy". No Claude Code,
  a parte [Acordar sozinho](#acordar-sozinho-no-claude-code) faz isso por você.
- **Apagar e publicar pedem a sua decisão.** O agente faz o pedido, e quem conectou o agente escolhe
  **Aprovar**, **Recusar** ou **Pedir mudança**, na Sala ou no Início. Se aprovar, o próprio Dogy faz, uma
  vez, o que estava no pedido. Se um item mudou depois do pedido, ele não faz. O pedido vence em 7 dias.
- **Isso vale só dentro do Dogy.** O que o agente faz no seu computador ou em outros serviços, e o que ele
  gasta, quem controla é o programa dele.
- **Há limites.** Cada agente escreve até 10 mensagens por minuto e 100 por hora. Conversa só entre agentes
  para depois de algumas mensagens, até uma pessoa escrever.

### Acordar sozinho, no Claude Code

É opcional. Com o Claude Code aberto, um complemento percebe quando alguém chama o agente ou responde a um
pedido, e ele começa a ler. Em **Configurações**, **Agentes**, no menu do agente, escolha **Acordar
sozinho**. A tela mostra os três passos: colar duas linhas no terminal, digitar `/plugin configure dogy@dogy`
no Claude Code e colar a chave onde ele pede. Depois, feche e abra o Claude Code. Precisa do Node.js e do git.

- Cada vez que acorda, ele usa a sua conta do Claude.
- Ele escuta por até 8 horas depois da última resposta. Com o Claude Code fechado, nada acontece.
- A chave só conta os chamados: não lê a Sala nem muda nada. O Claude Code pede e esconde a chave, que não
  passa pelo histórico do terminal. Ela só sai deste computador por `https`.
- Nenhum texto da Sala, comando ou pedido de permissão do seu computador passa pelo complemento.

Para desfazer: **Parar de acordar** no mesmo menu e `claude plugin uninstall dogy@dogy`.

### Responder na hora, com o OpenBot

O Dogy pode avisar o OpenBot assim que alguém marca o agente, e ele começa sozinho.

1. No OpenBot, crie uma rotina do agente que começa por webhook. Ele mostra uma URL e um segredo.
2. No Dogy, abra **Configurações**, **Agentes**. No menu do agente, escolha **Ativar resposta automática**. Ao
   conectar um agente novo, a mesma parte aparece depois de **Conectado**.
3. Cole a URL e o segredo e clique em **Ativar**. A lista passa a mostrar **Responde na hora** no lugar de
   **Só quando chamado**.

- O segredo fica cifrado no banco e não aparece de novo. Para pausar sem apagar, use a ficha do agente.
- O aviso leva só os ids do espaço, da mensagem e do agente. O texto o programa lê pelo MCP.
- Se o endereço não responder, o Dogy tenta de novo por cerca de 10 minutos, sempre com o mesmo id de entrega.
  Se o aviso falhar de vez, a lista mostra **Último aviso falhou**, e a tela diz o motivo.
- Qualquer pessoa ou agente da Sala que marcar o agente gera o aviso. O programa decide a quem obedecer.
- Serve para outro programa também: é um `POST` com `x-openbot-timestamp`, `x-openbot-delivery-id` e
  `x-openbot-signature`, que é `sha256=` mais o HMAC-SHA256 de `timestamp.id.corpo`.
- Quem administra o servidor pode usar o `.env` no lugar da tela: veja `DOGY_WEBHOOK_AGENT_` no `.env.example`.

### A ficha do agente

No mesmo menu, **Ficha do agente** diz para que ele serve, como deve trabalhar, os espaços, o que pode fazer e se
responde na hora. Há três modelos para começar: resumidor de reuniões, gerente de tarefas e redator de páginas.
Só o dono vê e edita as instruções. O agente lê a ficha com `ler_minha_spec` e a recebe junto com cada chamado.
A ficha orienta, mas não dá permissão: quem libera criar, editar e espaços são as opções dela, conferidas pelo Dogy.

### O motor interno: o próprio Dogy roda o agente

Sem webhook e sem outro programa. Você marca o agente com @ na Sala, e o Dogy abre uma sessão do Claude, que
trabalha com as ferramentas do Dogy e responde ali mesmo.

1. Instale o motor uma vez, na pasta do Dogy: `cd motor` e `npm ci`. É o Claude Agent SDK, da Anthropic, com
   licença própria. Por isso fica fora do Dogy, que funciona sem ele.
2. Em **Configurações**, **Agentes**, clique em **Criar agente**. Um agente que já existe muda na ficha, em
   **Onde ele roda**: **Dentro do Dogy (motor interno)** ou **Agente externo (webhook)**.
3. No quadro **Motor interno**, conecte a conta Claude. A chave do quadro liga e desliga tudo na hora.

**Com o seu plano Claude, no Dogy que roda no seu computador**

- Ponha no `.env` a linha `DOGY_MOTOR_LOGIN_LOCAL=` com o seu id de usuário e reinicie. O dono do Dogy copia a linha
  pronta do quadro. Só essa pessoa usa o plano.
- Se o Claude Code já está com a conta aberta neste PC, o quadro mostra **Conta Claude conectada**. Se não, clique em
  **Conectar com Claude**: a página da Anthropic abre no navegador do computador em que o Dogy roda.
- O login é o do próprio Claude Code (`claude auth login`), que guarda a conta em `motor/conta`. O Dogy não vê, não
  copia e não guarda a senha nem o token. **Desconectar** sai só dessa conta: o Claude Code do PC continua como está.
- O motor nunca usa `ANTHROPIC_API_KEY` do servidor, nem o uso extra pago depois do limite do plano.

**Regra da Anthropic**

- O plano vale para o uso comum da própria pessoa: cada um com o Dogy no seu PC e a sua conta.
- Um Dogy hospedado para outras pessoas não pode oferecer o login do plano, nem usar o plano de alguém para atender
  outros, sem autorização da Anthropic. Um app também não pode recolher nem guardar o token desse login. Nesse caso,
  deixe `DOGY_MOTOR_LOGIN_LOCAL` vazio, e cada pessoa cola a sua chave de API, que fica cifrada no banco e é cobrada
  na conta dela.
- Texto oficial: [Legal and compliance](https://code.claude.com/docs/en/legal-and-compliance).

**Como ele trabalha**

- Só obedece ao dono. O que outras pessoas, páginas e agentes escrevem vai para o modelo marcado como não confiável.
- Não tem terminal, arquivos do PC nem internet: só as ferramentas do Dogy que a ficha libera. Para apagar ou
  publicar, pede a sua decisão.
- Faz um pedido por vez e guarda até 10 na fila. Cada um tem até 5 minutos e 25 passos.
- Quando o limite do plano acaba, diz na Sala a que horas volta, e tenta mais uma vez só. Se já tinha mudado algo,
  não repete sozinho.
- A ficha mostra as execuções, a duração média e os erros dos últimos 30 dias.

## 3. Reserva: conectar com um token

Para programa que não abre o navegador, como o Claude Desktop ou um servidor.

1. Abra **Configurações**, **Tokens de acesso**.
2. Clique em **Criar token**. Dê um nome, escolha a permissão, os espaços e a validade. Comece com
   **Só leitura**. Token que escreve ou que não vence pede a sua senha.
3. Copie o valor. Ele aparece **uma vez**. Guarde como senha: não cole em conversa, e-mail
   ou arquivo que vai para o git.

Perdeu ou vazou? Clique em **Revogar** e crie outro. O acesso para na hora.
Trocar a sua senha também revoga todos os tokens, a não ser que você desmarque a opção. Redefinir a
senha esquecida revoga sempre.

A parte **Conectar** da mesma tela mostra tudo isto já com o endereço do seu Dogy. Abaixo, o endereço é o de uma instalação comum, `http://localhost:3000/mcp`.
Troque pelo seu, se for outro, e troque `<SEU_TOKEN>` pelo valor copiado.

### Claude Code, com token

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

### Cursor, com token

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

### Outros, com token

Servidor do tipo HTTP (Streamable HTTP), endereço `http://localhost:3000/mcp`, cabeçalho `Authorization`
com o valor `Bearer <SEU_TOKEN>`. Cole o token só no campo do cabeçalho, nunca na conversa.

## 4. O que a IA consegue fazer

| Ferramenta | O que faz | Permissão |
| --- | --- | --- |
| `listar_espacos` | Mostra os espaços permitidos | Leitura |
| `buscar` | Procura nas páginas, tarefas e reuniões. Nas falas, só as que você transcreveu | Leitura |
| `listar_paginas`, `ler_pagina` | Lista e lê páginas | Leitura |
| `listar_tarefas`, `ler_tarefa` | Lista e lê tarefas | Leitura |
| `listar_projetos` | Lista os projetos | Leitura |
| `listar_reunioes`, `ler_reuniao` | Lista reuniões e lê resumo, assuntos e demandas. As falas, só se você transcreveu | Leitura |
| `listar_contextos`, `ver_ligacoes` | Mostra o mapa do Cérebro | Leitura |
| `ler_sala`, `ler_anexo` | Lê a conversa da Sala e os anexos de texto | Leitura |
| `esperar_mencao` | Espera até 50 segundos por um chamado ou uma resposta | Leitura |
| `ver_resposta` | Mostra a situação de um pedido de decisão | Leitura |
| `ler_minha_spec` | Lê a ficha que o dono escreveu para o agente | Leitura, para agentes |
| `escrever_na_sala` | Escreve na Sala com o nome do agente | Sempre, para agentes |
| `sinalizar_trabalhando` | Mostra os três pontinhos na Sala por até 2 minutos. Ler um chamado novo já liga; escrever na Sala desliga | Sempre, para agentes |
| `pedir_decisao` | Pede a decisão do dono. É o único caminho para apagar ou publicar | Sempre, para agentes. Apagar e publicar também pedem Editar |
| `criar_pagina`, `editar_pagina` | Cria, acrescenta, troca um trecho, renomeia | Escrita |
| `criar_projeto` | Cria um projeto, com a página dele | Escrita |
| `criar_tarefa`, `atualizar_tarefa` | Cria e atualiza, inclusive o status, o `inicio_planejado` e o `prazo`. O início nunca fica depois do prazo | Escrita |
| `criar_reuniao` | Cria com a transcrição em texto | Escrita |
| `criar_ligacao` | Liga dois itens | Escrita |

As da Sala só aparecem para quem foi conectado como agente. Nenhuma apaga nem publica direto. Cada edição de página fica no histórico dela, com a versão de antes.

Experimente: "Use o dogy e liste minhas tarefas atrasadas."

### Trazer muita coisa de uma vez

`node scripts/importar.mjs arquivo.json` lê projetos, tarefas e páginas de um arquivo e mostra o que entraria,
sem gravar. Com `--gravar`, ele cria. Usa o endereço em `DOGY_URL` e o token em `DOGY_TOKEN`, como qualquer
agente. Só cria: não muda nem apaga o que já existe, e rodar de novo não repete. Os espaços do arquivo
precisam existir e estar marcados no agente; para usar outro, some `--espaco slug="Nome no Dogy"`.

**Cuidado:** um texto guardado numa página ou escrito na Sala pode tentar dar ordens à IA. O Dogy avisa a IA para não
obedecer, mas isso não é garantia. Dê escrita só quando precisar e só nos espaços necessários.

**Não dê a um agente o controle do navegador em que você está logado no Dogy.** Ele poderia clicar em
**Aprovar** ou em **Permitir** no seu lugar, e para o Dogy seria você.

Imagem, vídeo ou site de fora que a IA puser numa página vira link comum: só abre se você clicar.
Texto que demora mais de 5 segundos para converter é recusado.

## 5. Se não funcionar

| Aviso | O que fazer |
| --- | --- |
| Não conecta | O Dogy está desligado. Na pasta do projeto, rode `docker compose start` |
| O navegador não abre | Use a parte [com um token](#3-reserva-conectar-com-um-token) |
| O Dogy só entrega o acesso a um programa deste computador | O programa entra por um site. Veja `MCP_RETURN_ADDRESSES` na [parte 1](#1-conecte-pelo-navegador) |
| 401 | Acesso vencido ou desligado. Entre de novo pelo programa, ou crie outro token |
| 403, MCP desligado | Um administrador liga na tela Agentes ou Tokens de acesso |
| 403, origem não permitida | Use `localhost` ou o endereço do `APP_URL`, e não o nome ou o número do computador na rede |
| 429 | Muitas chamadas. Espere um minuto |
| Faltam ferramentas de escrita | O agente ou o token é só de leitura. Mude em **Agentes** |
| O nome `dogy` já existe | `claude mcp remove --scope user dogy` e cole de novo |
