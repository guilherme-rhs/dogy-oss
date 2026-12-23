<p align="center">
  <img src="apps/client/public/icons/app-icon-192x192.png" width="96" alt="Logo da Dogy">
</p>

<h1 align="center">Dogy</h1>

<p align="center">
  <strong>Documentos, tarefas, reuniões e o mapa que liga tudo, no seu computador. E a sua IA trabalha junto, pelo MCP.</strong>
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
  <a href="README.en.md">English</a> ·
  <a href="#instalar-no-seu-computador">Instalar</a> ·
  <a href="#ligar-o-mcp">MCP</a> ·
  <a href="#limites-conhecidos">Limites</a> ·
  <a href="#licença">Licença</a>
</p>

<p align="center">
  <img src="docs/img/gestao.png" alt="Gestão em kanban na Dogy, com dados de exemplo" width="900">
</p>

Documentos, gestão, reuniões e um mapa das ligações entre eles, organizados por espaço.
Roda no seu computador ou no seu servidor. Programas de IA, como Claude Code e Cursor, podem
ler e editar a sua Dogy por um endereço MCP (o padrão que esses programas usam para falar com outros).

> [!WARNING]
> O projeto é novo: faça cópias de segurança e não o use como único lugar de algo importante.
> Leia também os [limites conhecidos](#limites-conhecidos).

## O que ela faz

| Parte | O que você ganha |
| --- | --- |
| **Documentos** | Páginas e subpáginas por espaço, com o editor do Docmost, histórico de versões e versões Tech e Não tech de cada documento. Importa e exporta HTML e Markdown. Cada página tem uma cor (automática pelo tipo ou escolhida), que as subpáginas herdam. |
| **Início** | O que fazer agora em todos os seus espaços: tarefas atrasadas, de hoje ou paradas, sugestões de reunião para revisar, os próximos 7 dias, os projetos e as páginas recentes. |
| **Gestão** | Itens (história, tarefa, bug, ideia) em kanban, lista ou Gantt, com prioridade, prazo e responsável. |
| **Projetos** | Cada projeto com os seus módulos, o andamento e os documentos. O ícone pode ser um da lista ou uma imagem sua. |
| **Reuniões** | Grave a chamada ou anexe o áudio, transcreva ou importe a transcrição (txt, vtt, srt), revise as tarefas sugeridas e crie uma tarefa a partir de uma fala. |
| **Cérebro** | Um mapa das ligações entre documentos, tarefas, reuniões e contextos, por espaço ou de todos juntos. |
| **MCP** | Claude Code, Cursor, Claude Desktop e outros leem e editam a Dogy com um token seu, que nunca passa do que você pode fazer. |
| **Espaços** | Cada espaço mostra só o que é dele, com as permissões do núcleo: quem não é membro não vê, quem só lê não altera. |

<table>
  <tr>
    <td width="50%"><img src="docs/img/reuniao.png" alt="Reunião com transcrição, resumo e decisões"><br><sub>Reunião: áudio, transcrição, resumo, decisões e ligações.</sub></td>
    <td width="50%"><img src="docs/img/cerebro.png" alt="Cérebro: mapa de ligações"><br><sub>Cérebro: o que está ligado a quê.</sub></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/img/cores.png" alt="Páginas e pastas coloridas na barra lateral e na visão geral do espaço"><br><sub>Cores das páginas: pastas e subpáginas com a mesma cor, na barra lateral e nos cartões.</sub></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/img/mcp.png" alt="Tela de tokens de acesso e MCP"><br><sub>Tokens de acesso: liga o MCP e mostra o passo a passo para cada programa.</sub></td>
  </tr>
</table>

<sub>Prints da Dogy rodando com dados fictícios.</sub>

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
A Dogy liga sozinha junto com o Docker.

O instalador cria o arquivo `.env` com senhas aleatórias. Ele nunca troca um `.env` que já existe.
Guarde uma cópia desse arquivo e não o publique.

A porta 3000 já está em uso? Acrescente `-Port 3001` no Windows ou `--port 3001` no Mac e no Linux.

## Ligar o MCP

1. Na Dogy, abra **Configurações**, **Tokens de acesso**.
2. Ligue **Permitir programas de IA nesta Dogy (MCP)**. Numa instalação nova ele começa desligado.
3. Clique em **Criar token**. A tela mostra o passo a passo para Claude Code, Cursor, Claude Desktop
   e outros, já com o endereço da sua instalação.

Mais detalhes e solução de problemas: [COMO-CONECTAR.md](COMO-CONECTAR.md).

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
sai da sua máquina, e a **OpenAI**, paga, com a sua própria chave. A Dogy não troca o local pelo pago sozinha.

**Quem lê o quê.** Só quem transcreveu lê as falas e ouve o áudio, nem administradores leem pela Dogy.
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

- **Servidor na internet ainda é experimental.** A Dogy foi testada num computador, com poucas pessoas.
  Comece por aí, ou dê acesso só a quem você conhece.
- **Entrada na conta.** O limite é de 10 tentativas por minuto por endereço de rede. Não há trava por
  conta nem segundo fator. Use uma senha longa, que você não usa em outro lugar.
- **Idioma.** As telas próprias da Dogy (início, projetos, gestão, reuniões, cérebro, tokens de acesso e extensão) só existem em
  português. O MCP também responde em português.
- **Gravação.** Chamada em programa instalado só pode ser gravada pelo navegador no Windows, e a tela
  inteira grava todos os sons do computador. Fechar a janela da gravação perde o que não foi guardado.
- **Importar.** Cada arquivo HTML ou Markdown vai até 5 MB. Texto malformado ou aninhado demais é
  recusado, com aviso.
- **Páginas enormes.** Uma lista de dezenas de milhares de itens abre na tela, mas pode ser recusada
  para virar texto pelo MCP ou na exportação. Exportar um espaço muito grande
  pode levar minutos. Duplicar uma página com as subpáginas vai até 20 MB de texto por vez, e perto
  disso a Dogy responde devagar por alguns segundos.
- **Muitos pedidos grandes ao mesmo tempo** entram numa fila. Quem passa de um minuto esperando recebe
  um aviso para tentar de novo.

## Participar

[CONTRIBUTING.md](CONTRIBUTING.md) explica como rodar sem Docker e mandar mudanças. Achou uma falha de
segurança? Veja [SECURITY.md](SECURITY.md). Como o código se organiza: [DOGY.md](DOGY.md).

## Licença

Criado por [@guilherme-rhs](https://github.com/guilherme-rhs).

Dogy é software livre sob a [AGPL-3.0](LICENSE). É uma obra modificada, baseada no núcleo
de código aberto do [Docmost](https://github.com/docmost/docmost) 0.98.1, com mudanças desde
dezembro de 2026. Os direitos do código original são da Docmost, Inc. e de quem contribuiu
com ele. A Dogy é independente: não é feita, patrocinada nem apoiada por eles.

O código-fonte da versão em uso e os avisos das bibliotecas ficam na tela **Sobre e licenças** do
programa. Se você mudar a Dogy e deixar outras pessoas usarem pela rede, elas têm direito ao código
com as suas mudanças. Essa tela já o entrega.
