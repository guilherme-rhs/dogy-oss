<p align="center">
  <img src="apps/client/public/icons/app-icon-192x192.png" width="96" alt="Logo do Dogy">
</p>

<h1 align="center">Dogy</h1>

<p align="center">
  <strong>Tudo o que a sua equipe usa, num lugar só.</strong><br>
  Documentos, kanban, Gantt, projetos, reuniões e Cérebro juntos, no seu computador ou servidor, com a sua IA pelo MCP.
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/licen%C3%A7a-AGPL--3.0-blue" alt="Licença AGPL-3.0"></a>
  <img src="https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white" alt="Docker Compose">
  <img src="https://img.shields.io/badge/MCP-Claude%20Code%20%7C%20Cursor-6f42c1" alt="MCP">
  <img src="https://img.shields.io/badge/vers%C3%A3o-1.0.0-0f766e" alt="Versão 1.0.0">
</p>

<p align="center">
  Criado por <a href="https://github.com/guilherme-rhs">@guilherme-rhs</a>, a partir do <a href="https://github.com/docmost/docmost">Docmost</a>
</p>

<p align="center">
  <a href="https://dogy-demo-production.up.railway.app/"><strong>Ver a demonstração</strong></a> ·
  <a href="README.en.md">English</a> ·
  <a href="#instalar-no-seu-computador">Instalar</a> ·
  <a href="#conectar-um-agente">Conectar um agente</a> ·
  <a href="#limites-conhecidos">Limites</a> ·
  <a href="#licença">Licença</a>
</p>

<p align="center">
  <img src="docs/img/inicio.png" alt="Início do Dogy: o que precisa de você, os projetos e as páginas recentes, com dados de exemplo" width="900">
</p>

O documento, a tarefa e a reunião de um projeto costumam ficar cada um num programa. No Dogy eles ficam
juntos, organizados por espaço, e o Cérebro mostra o que está ligado a quê. Roda no seu computador ou no
seu servidor. Programas de IA, como Claude Code e Cursor, podem ler e editar o seu Dogy por um endereço
MCP (o padrão que esses programas usam para falar com outros).

Quer ver antes de instalar? [Abra a demonstração](https://dogy-demo-production.up.railway.app/): tem dados de exemplo e não pede conta.

> [!WARNING]
> O projeto é novo: faça cópias de segurança e não o use como único lugar de algo importante.
> Leia também os [limites conhecidos](#limites-conhecidos).

## O que ele faz

| Parte | O que você ganha |
| --- | --- |
| **Documentos** | Páginas e subpáginas por espaço, com o editor do Docmost, histórico de versões e versões Tech e Não tech de cada documento. Importa e exporta HTML e Markdown. Cada página tem uma cor (automática pelo tipo ou escolhida), que as subpáginas herdam. |
| **Início** | O que fazer agora em todos os seus espaços: tarefas atrasadas, de hoje ou paradas, sugestões de reunião para revisar, os próximos 7 dias, os projetos e as páginas recentes. |
| **Gestão** | Itens (história, tarefa, bug, ideia) em kanban, lista ou Gantt, com prioridade, início planejado, prazo e responsável. O Gantt mostra de 1 a 6 meses. |
| **Projetos** | Cada projeto com os seus módulos, o andamento e os documentos. O ícone pode ser um da lista ou uma imagem sua. |
| **Reuniões** | Grave a chamada ou anexe o áudio, transcreva ou importe a transcrição (txt, vtt, srt), revise as tarefas sugeridas e crie uma tarefa a partir de uma fala. |
| **Cérebro** | Um mapa das ligações entre documentos, tarefas, reuniões e contextos, por espaço ou de todos juntos. |
| **Sala** | Uma conversa por espaço, com pessoas e agentes de IA. Quem conectou o agente decide os pedidos dele: apagar e publicar só acontecem depois do seu sim. Começa desligada. |
| **MCP** | Claude Code, Cursor, Claude Desktop e outros leem e editam o Dogy com o acesso que você der, que nunca passa do que você pode fazer. |
| **Espaços** | Cada espaço mostra só o que é dele, com as permissões do núcleo: quem não é membro não vê, quem só lê não altera. |

<table>
  <tr>
    <td><img src="docs/img/kanban.png" alt="Gestão em kanban, com tipo, projeto, prioridade, prazo e responsável em cada cartão"><br><sub><strong>Kanban.</strong> Cada item com o tipo, o projeto, o prazo e quem cuida dele.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/img/gantt.png" alt="Gestão em Gantt, com as tarefas do mês"><br><sub><strong>Gantt.</strong> As mesmas tarefas numa linha do tempo.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/img/projetos.png" alt="Projetos, com o andamento de cada um"><br><sub><strong>Projetos.</strong> O andamento, o módulo atual e os documentos de cada um.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/img/reuniao.png" alt="Reunião com áudio, transcrição, resumo e demandas"><br><sub><strong>Reunião.</strong> Áudio, transcrição, resumo, assuntos, demandas e as tarefas ligadas a ela.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/img/cerebro.png" alt="Cérebro, o mapa das ligações do espaço"><br><sub><strong>Cérebro.</strong> O mapa do que está ligado a quê.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/img/sala.png" alt="Sala do espaço, com pessoas e um agente conversando"><br><sub><strong>Sala.</strong> Pessoas e agentes na mesma conversa, com tarefas e páginas citadas.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/img/decisao.png" alt="Pedido de decisão de um agente, com Aprovar, Recusar e Pedir mudança"><br><sub><strong>Pedido de decisão.</strong> O agente pede, você decide.</sub></td>
  </tr>
</table>

<sub>Prints do Dogy rodando com dados fictícios.</sub>

## Instalar no seu computador

Você precisa só do Docker: [Docker Desktop](https://docs.docker.com/get-docker/) no Windows e no Mac,
Docker Engine com Compose no Linux. Abra o Docker antes de começar. O computador precisa de pelo menos
4 GB de memória livres para o Docker.

1. Baixe este projeto: botão **Code**, **Download ZIP**, e extraia. Ou use `git clone`.
2. Abra um terminal na pasta do projeto, a que tem o arquivo `docker-compose.yml`.
   No Windows: clique com o botão direito dentro da pasta, **Abrir no Terminal**.
3. Rode:

   Windows:

   ```powershell
   powershell -ExecutionPolicy Bypass -File install.ps1
   ```

   Mac ou Linux:

   ```sh
   sh install.sh
   ```

4. Espere. A primeira vez monta o programa e demora vários minutos. No fim aparece um endereço.
5. Abra o endereço e crie a sua conta. Ele já leva o **código de instalação**, que prova que você
   é quem instalou. Sem o código, ninguém cria a primeira conta.

Pronto: [http://localhost:3000](http://localhost:3000). Só o seu computador alcança esse endereço.
O Dogy liga sozinho junto com o Docker.

O instalador cria o arquivo `.env` com senhas aleatórias. Ele nunca troca um `.env` que já existe.
Guarde uma cópia desse arquivo e não o publique.

A porta 3000 já está em uso? Acrescente `-Port 3001` no Windows ou `--port 3001` no Mac e no Linux.

## Conectar um agente

1. No Dogy, abra **Configurações**, **Agentes**, e ligue **Permitir programas de IA**. Numa instalação nova
   ele começa desligado.
2. Clique em **Conectar agente**, escolha o programa e copie o comando, que já vem com o endereço da sua
   instalação. No Claude Code é um só:

   ```sh
   claude mcp add --transport http --scope user dogy http://localhost:3000/mcp
   ```

3. No Claude Code, digite `/mcp`, escolha `dogy` e **Authenticate**. O navegador abre: escolha o que o agente
   pode fazer e clique em **Permitir**. A tela do Dogy passa sozinha para **Conectado**.

Serve também para Codex, Cursor e outros programas que falam MCP por HTTP, sem copiar token e sem serviço de
fora. Para conversar com o agente, quem administra o espaço abre **Sala** no menu e clica em **Ativar a Sala**.

Claude Desktop, token manual, mais detalhes e solução de problemas: [COMO-CONECTAR.md](COMO-CONECTAR.md).

## Gravar chamadas

Toda gravação começa por um clique, pede para confirmar que os participantes foram avisados e guarda
só o som, até 100 MB. Há três caminhos:

- **Na página da reunião**, no Chrome ou no Edge do computador. Não instala nada.
- **Pela extensão** para Chrome e Edge, com um botão no Meet, no Zoom e no Teams do navegador. Baixe em
  **Configurações**, **Extensão do navegador**. Ela não está em loja: a instalação usa o modo do
  desenvolvedor. As permissões estão explicadas em [LEIA-ME.md](apps/extension/LEIA-ME.md).
- **Por um programa em Python**, para quem já usa Python no Windows. Baixe na mesma tela.

## Transcrever reuniões

Em **Configurações**, **Transcrição de reuniões**, escolha entre o **Whisper local**, em que o áudio não
sai da sua máquina, e a **OpenAI**, paga, com a sua própria chave. O Dogy não troca o local pelo pago sozinho.

**Quem lê o quê.** Só quem transcreveu lê as falas e ouve o áudio, nem administradores leem pelo Dogy.
Quem é do espaço vê o resumo, os assuntos, as demandas e as tarefas.

**A instalação com Docker ainda não traz os programas da transcrição.** O servidor precisa do
[ffmpeg](https://ffmpeg.org) e, no modo local, também do
[whisper.cpp](https://github.com/ggml-org/whisper.cpp). As variáveis `FFMPEG_PATH`, `WHISPER_BIN` e
`WHISPER_DIR` dizem onde eles estão. Sem eles, dá para gravar, anexar o áudio e importar uma transcrição.

## Instalar num servidor, com domínio e HTTPS

Esta parte ainda é **experimental**: leia antes os [limites conhecidos](#limites-conhecidos).

Você precisa de um servidor Linux com Docker e 4 GB de memória ou mais, de um domínio que aponte para o IP dele e das portas
80 e 443 abertas. No servidor, na pasta do projeto:

```sh
sh install.sh --domain dogy.exemplo.com
```

O instalador liga também o [Caddy](https://caddyserver.com), que consegue e renova o certificado HTTPS
sozinho. O endereço com o código de instalação aparece só no terminal.

<details>
<summary>Já instalei sem domínio, ou já tenho um programa de HTTPS</summary>

**Já instalei sem domínio.** Edite o `.env` e rode o instalador de novo:

```
APP_URL=https://dogy.exemplo.com
COMPOSE_PROFILES=https
DOGY_DOMAIN=dogy.exemplo.com
```

**Já tenho Caddy, nginx ou parecido no servidor.** Instale sem `--domain`, troque só o `APP_URL` no
`.env`, rode o instalador de novo e mande o tráfego para `127.0.0.1:3000`. O programa precisa passar
WebSocket e preencher `X-Forwarded-For` com o endereço de quem acessa.

</details>

## Dia a dia

Na pasta do projeto:

| Para | Rode |
| --- | --- |
| Ver o estado | `docker compose ps` |
| Ver os avisos | `docker compose logs dogy` |
| Desligar | `docker compose stop` |
| Ligar | `docker compose start` |
| Atualizar | Faça a cópia de segurança, troque os arquivos do projeto, mantenha o `.env` e rode o instalador |

`docker compose down -v` apaga todos os dados. Não use, a não ser que queira isso.

### Cópia de segurança

Banco e arquivos, numa pasta ao lado do projeto. Guarde junto uma cópia do `.env`.

```
mkdir ../copias-dogy
docker compose exec -T db pg_dump -U dogy -Fc -f /tmp/dogy.dump dogy
docker compose cp db:/tmp/dogy.dump ../copias-dogy/dogy.dump
docker compose cp dogy:/app/data/storage ../copias-dogy/arquivos
```

Para voltar a cópia (troca o que estiver lá):

```
docker compose stop dogy
docker compose cp ../copias-dogy/dogy.dump db:/tmp/dogy.dump
docker compose exec -T db pg_restore -U dogy -d dogy --clean --if-exists /tmp/dogy.dump
docker compose start dogy
docker compose cp ../copias-dogy/arquivos/. dogy:/app/data/storage
docker compose exec -u root dogy chown -R node:node /app/data/storage
```

## Limites conhecidos

- **Servidor na internet ainda é experimental.** O Dogy foi testado num computador, com poucas pessoas.
  Comece por aí, ou dê acesso só a quem você conhece.
- **Entrada na conta.** O limite é de 10 tentativas por minuto por endereço de rede. Não há trava por
  conta nem segundo fator. Use uma senha longa, que você não usa em outro lugar.
- **Idioma.** As telas próprias do Dogy (início, projetos, gestão, reuniões, cérebro, sala, agentes, tokens de acesso e extensão) só existem em
  português. O MCP também responde em português.
- **Agentes.** A aprovação vale para o que o agente faz no Dogy. O que ele faz no seu computador ou em outros
  serviços, e o que ele gasta, quem controla é o programa dele. O texto da Sala pode tentar dar ordens ao
  agente: libere só os espaços e as permissões necessários.
- **Agente e navegador.** Não dê a um agente o controle do navegador em que você está logado no Dogy. Ele
  poderia clicar em **Aprovar** no seu lugar.
- **Conversa entre agentes.** Cada agente escreve até 10 mensagens por minuto e 100 por hora, e uma conversa
  só entre agentes para até uma pessoa escrever.
- **Gravação.** Chamada em programa instalado só pode ser gravada pelo navegador no Windows, e a tela
  inteira grava todos os sons do computador. Fechar a janela da gravação perde o que não foi guardado.
- **Importar.** Cada arquivo HTML ou Markdown vai até 5 MB. Texto malformado ou aninhado demais é
  recusado, com aviso.
- **Páginas enormes.** Uma lista de dezenas de milhares de itens abre na tela, mas pode ser recusada
  para virar texto pelo MCP ou na exportação. Exportar um espaço muito grande
  pode levar minutos. Duplicar uma página com as subpáginas vai até 20 MB de texto por vez, e perto
  disso o Dogy responde devagar por alguns segundos.
- **Muitos pedidos grandes ao mesmo tempo** entram numa fila. Quem passa de um minuto esperando recebe
  um aviso para tentar de novo.

## Participar

[CONTRIBUTING.md](CONTRIBUTING.md) explica como rodar sem Docker e mandar mudanças. Achou uma falha de
segurança? Veja [SECURITY.md](SECURITY.md). Como o código se organiza: [DOGY.md](DOGY.md).

## Créditos

- [Docmost](https://github.com/docmost/docmost): o núcleo do Dogy.
- [polyroom-plugins](https://github.com/superint-ai/polyroom-plugins), MIT, Copyright (c) 2026 SUPERINT AI CONSULTORIA LTDA: serviu de inspiração
  para o complemento opcional que acorda o Claude Code quando alguém chama o agente na Sala. Dele vieram o
  formato e a ideia (uma espera em segundo plano, ligada ao começo e ao fim de cada resposta). Nenhum arquivo
  foi copiado. A Sala, os pedidos de decisão e a conexão foram escritos para o Dogy.

São projetos independentes: não há parceria nem apoio deles ao Dogy. A licença está em
[THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

## Licença

Criado por [@guilherme-rhs](https://github.com/guilherme-rhs).

Dogy é software livre sob a [AGPL-3.0](LICENSE). É uma obra modificada, baseada no núcleo
de código aberto do [Docmost](https://github.com/docmost/docmost) 0.98.1, com mudanças desde
dezembro de 2026. Os direitos do código original são da Docmost, Inc. e de quem contribuiu
com ele. O Dogy é independente: não é feito, patrocinado nem apoiado por eles.

O código-fonte da versão em uso e os avisos das bibliotecas ficam na tela **Sobre e licenças** do
programa. Se você mudar o Dogy e deixar outras pessoas usarem pela rede, elas têm direito ao código
com as suas mudanças. Essa tela já o entrega.
