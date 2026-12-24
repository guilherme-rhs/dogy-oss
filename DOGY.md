# Dogy

O Dogy junta documentos, gestão, reuniões e um grafo de ligações. É um projeto independente,
feito em dezembro de 2026 a partir do núcleo de código aberto do
[Docmost](https://github.com/docmost/docmost) 0.98.1 (commit 79a75aa64). Não está pronto
para produção. A versão (`1.0.0`) é do Dogy e não acompanha a do Docmost.

## Como se organiza

O espaço é o centro. Cada espaço tem Visão geral, Gestão, Reuniões, Cérebro e Páginas,
e mostra só o que é dele. O Início responde "o que eu faço agora?" em todos os espaços
da pessoa: tarefas atrasadas, de hoje ou paradas, sugestões de reunião para revisar, os
próximos 7 dias, os projetos e as páginas recentes. O Cérebro geral (`/cerebro-geral`) mostra todos
os espaços da pessoa com as páginas de cada um; tarefas, reuniões e contextos entram
por filtro. Páginas sem título ganham um número só na tela.

- Todo item, reunião e contexto pertence a um espaço (`space_id` obrigatório).
- O servidor usa as permissões de espaço do núcleo: quem não é membro não lê nem
  altera nada, e quem só lê não altera.
- Uma tarefa criada de uma fala fica no espaço da reunião.
- Os endereços antigos (`/gestao`, `/reunioes`, `/cerebro`) levam ao último espaço aberto.

## O que foi acrescentado

- Gestão: itens com kanban e lista.
- Reuniões: áudio, transcrição importada (txt, vtt, srt) ou feita no Dogy, e tarefa criada de um trecho.
  - Só quem transcreveu lê as falas e ouve o áudio, nem administradores leem. Quem é do espaço vê
    resumo, assuntos, demandas e tarefas. A regra fica no servidor (`dogy.service.ts`).
  - Transcrição com Whisper local (pasta em `WHISPER_DIR`, com whisper.cpp, ffmpeg e modelos) ou
    com a OpenAI, usando chave própria guardada com criptografia. A escolha fica em Configurações,
    Transcrição de reuniões. O Dogy nunca troca o modo local pelo pago sozinho.
  - No modo local, o resumo é feito por regras em `local-digest.ts`, sem outro modelo.
- Cérebro: grafo das ligações entre documentos, tarefas, reuniões e contextos.
- Versões Tech e Não tech de cada documento.
- Cores das páginas: automática pelo tipo (página, pasta) ou escolhida no menu da página,
  herdada pelas subpáginas, na barra lateral, no título e nos cartões do espaço (coluna `pages.color`).

O código novo está em `apps/server/src/core/dogy`, `apps/client/src/features/dogy` e
`apps/client/src/pages/dogy`.

## Tokens de acesso e MCP

Uma IA lê e altera o Dogy pelo endereço `/mcp` (Streamable HTTP) com um token pessoal, criado
em Configurações, Tokens de acesso. O passo a passo está em [COMO-CONECTAR.md](COMO-CONECTAR.md).

- **Código próprio.** Tokens e MCP foram escritos do zero em `core/dogy/access-token`,
  `core/dogy/mcp` e `features/dogy`, com tabelas próprias (`dogy_access_tokens` e
  `dogy_access_token_uses`). Nada veio da chave de API nem do MCP pagos do Docmost: nem código,
  nem telas, nem textos, e nenhuma verificação de licença é contornada. Do núcleo AGPL usam só
  as permissões, as páginas, a busca e o histórico.
- A biblioteca do protocolo é a oficial, `@modelcontextprotocol/server` (Apache-2.0), versão fixa.
- O banco guarda só o resumo (SHA-256) do token. O valor aparece uma vez e não vai para o log.
- A cada chamada o servidor confere token, validade, dono ativo, espaços e papel, sem cache.
  O token de IA abre só `/mcp`: não entra em `/api`, não cria token e não mexe em pessoas.
  O da extensão abre só `/api/dogy/extension`, e um tipo não vale no lugar do outro.
- `/mcp` recusa `Host` e `Origin` que não sejam deste computador ou de `APP_URL`. Aceita 120
  chamadas por minuto por token e 20 tokens errados por minuto por endereço.
- O registro de uso guarda token, ferramenta, resultado e data, sem conteúdo. Some depois de 90 dias.
- Token que escreve ou que não vence pede a senha. Criar esse token, trocar a senha e trocar o e-mail
  somam os erros juntos: 5 travam por 15 minutos, só naquela sessão. Assim, quem usa uma sessão
  roubada não tranca o dono, que entra de novo.
- Redefinir a senha revoga todos os tokens da pessoa; trocar também, a não ser que ela desmarque.
- O endereço de quem acessa só é lido de `X-Forwarded-For` quando vem de `TRUSTED_PROXY`. Um valor
  inválido impede o servidor de ligar.
- Markdown e HTML viram página, e página vira texto, num processo à parte
  (`collaboration/document-conversion`), com até 768 MB e 5 segundos. Vale para MCP e API. Importar
  e exportar têm 30 segundos. Cada pessoa tem uma conversão por vez e uma fila própria com limite.
  Todo o trabalho de importar um arquivo, inclusive de um ZIP, roda nesse processo. Cada texto vai até
  5 MB, 100 mil elementos e 500 níveis.
- Pedido que carrega página grande pega uma vaga antes de carregar (`common/helpers/places.ts`): abrir,
  criar, editar, duplicar, versão antiga, importar, exportar, página pública e as ferramentas de página
  do MCP. Cada pessoa usa poucas vagas e as filas se revezam. Só recebe recusa quem passa de um minuto na
  fila (dois para arquivos). Fica de fora o editor aberto (WebSocket).
- O primeiro dono é criado sob uma trava do banco, para só existir um.
- O pacote de código-fonte leva só os arquivos de `scripts/source-files.txt`. Com git, a build atualiza
  essa lista; sem git, acrescente nela os arquivos que você criar.
- Pelo MCP, uma página vai até 50 mil blocos (uns 16 mil itens de lista), porque gravar ainda passa
  pelo servidor. Não vale para a tela nem muda página que já existe. Página grande demais para virar
  texto continua inteira e abre na tela.
- Pelo MCP, tudo o que carregaria um endereço externo sozinho (imagem, vídeo, áudio, incorporação,
  imagem dentro de diagrama) vira link comum. Pela tela, a pessoa continua podendo incorporar
  qualquer site `https`; por isso a política do navegador (CSP) libera `https` e barra o resto.
- Editar página passa pela colaboração do núcleo e guarda uma versão antes e outra depois.
  Pede a revisão lida. Trocar a página toda é recusado se ela estiver aberta ou tiver algo que
  o texto em markdown não representa.
- Não há ferramenta que apague ou publique direto: o agente pede a decisão do dono (parte seguinte).
- `scripts/mcp-stdio.mjs` serve a programas que só iniciam comandos locais. Fora de localhost exige
  HTTPS e não segue redirecionamento.
- A build também entrega esse arquivo em `/dogy-mcp.mjs`, para baixar pela tela.
- Sem `HOST`, o servidor escuta só em `127.0.0.1`.
- Um administrador liga e desliga o MCP em Tokens de acesso (`settings.mcp.enabled`). Instalação nova
  começa desligada. As que já existiam antes dessa opção não têm valor salvo e continuam ligadas.

## Agentes e Sala

O código está em `core/dogy/agents`, `core/dogy/room`, `features/dogy/agents` e `features/dogy/room`.

- **Entrada pelo navegador.** É o OAuth do MCP, com PKCE obrigatório. O identificador do programa é assinado
  e não ocupa o banco. O código vale 120 segundos e uma vez. O acesso só volta para este computador ou para
  o endereço exato do Cursor (`cursor://anysphere.cursor-mcp/oauth/callback`). Nenhum outro endereço que
  abre programa é aceito, nem `vscode:`. Outro endereço `https` precisa estar inteiro em
  `MCP_RETURN_ADDRESSES`, e a tela mostra o endereço e pede a senha.
- **O que o agente pode.** É conferido a cada chamada e nunca passa do dono. Dar mais permissão ou mais
  espaços pede a senha. Desligar o agente corta o acesso e cancela os pedidos dele.
- **Pedido de decisão.** Só o dono decide, com a sessão dele. O servidor guarda o pedido, confere se o item
  mudou e executa uma vez. Vence em 7 dias. Não alcança o que o agente faz fora do Dogy.
- **Sala.** Uma por espaço, desligada até quem administra ativar. O texto dela é dado não confiável para o
  agente, e as ferramentas dizem isso. Há limite de mensagens por agente e de conversa só entre agentes.
  Cada pessoa manda até 30 mensagens e 20 arquivos por minuto, e até 1 GB de arquivos por dia.
  A soma do dia é feita antes de gravar: vários envios ao mesmo tempo podem passar um pouco desse 1 GB.
- **Nomes.** Um agente não pode ter o nome de uma pessoa. Se os dois ficarem iguais, o @ chama a pessoa.
- **Se alguém enganar um agente.** Um texto escrito para isso ainda pode convencer um agente a mudar tarefas
  que ele tem permissão de mudar. Para o estrago ser pequeno, cada agente faz até 20 edições por minuto e
  200 por hora, e a tarefa mostra por 90 dias o que ele mudou, com um botão para desfazer. A página guarda
  as versões no histórico.
- **Acordar.** O complemento do Claude Code fica em `integrations/claude-code`. A chave dele só conta os
  chamados, e só sai do computador por `https`. A inspiração está em
  [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

## Gravar chamadas

Há três caminhos. Todos começam por um clique, mostram que estão gravando, pedem para confirmar
que os participantes foram avisados e guardam só o som, até 100 MB (umas 4 horas).

- **Na reunião, dentro do Dogy.** Não instala nada. Chrome ou Edge no computador.
- **Extensão** (`apps/extension`, sem etapa de compilação). Um botão no Meet, no Zoom e no Teams do
  navegador. As permissões estão explicadas em [LEIA-ME.md](apps/extension/LEIA-ME.md), para a TI.
  Depois de mudar a extensão, rode `node scripts/extension.mjs` antes de compilar o cliente: é ele
  que refaz `apps/client/public/dogy-extensao.zip`.
- **Python** (`apps/client/public/dogy-gravar.py`), para quem já usa Python no Windows. Um arquivo de
  texto que grava os sons do computador. Usa `soundcard` e `soundfile` (BSD de 3 cláusulas).

A aba traz o som dela, a janela traz o som daquele programa, e a tela inteira traz todos os sons do
computador. O som é pedido com `restrictOwnAudio`: sem isso, o Chrome não abre o som da tela em
aparelhos com muitos canais, como o Sonar da SteelSeries (8 canais), e responde `NotReadableError`.
Cada falha tem a sua mensagem, com o código do navegador. Mudou uma regra em `call-recorder.ts`, mude
também em `apps/extension/som.js`: o teste `call-recorder.test.ts` confere os dois.

A extensão e o Python usam o mesmo código, criado em Configurações, Extensão do navegador. É um token
do tipo `extensao`: sempre vence, pede a senha para ser criado, vale só nos espaços escolhidos e só
cria tarefa e guarda gravação (`core/dogy/extension`, 60 chamadas por minuto). Não lê nada além do
nome da pessoa e dos espaços onde ela pode criar.

Limites: chamada em programa instalado, pelo navegador, só no Windows e compartilhando a tela inteira
com o áudio do sistema, o que grava todos os sons do computador. Fechar a janela da gravação perde o
que não foi guardado. A extensão não está em loja: instalar pede o modo do desenvolvedor ou a TI.

## Instalação

- `install.sh` e `install.ps1` criam o `.env` só se ele não existir, sobem o `docker-compose.yml` e
  esperam o servidor responder. O perfil `https` do compose liga o Caddy.
- Criar a primeira conta pede um código, derivado do `APP_SECRET` (`core/auth/setup`). O servidor o
  escreve no terminal ao ligar, só enquanto não há conta. Na tela ele chega depois do `#` do
  endereço, que o navegador não manda ao servidor.

## Telas pequenas

As regras gerais ficam em `apps/client/src/theme/responsive.css`. Celular é até 47.99em,
toque é até 61.99em ou ponteiro grosso. Só o kanban rola de lado, dentro da própria área.
No celular as janelas ocupam a tela toda e o status muda pelo menu do cartão.

## Licença

- Todo o código segue a AGPL-3.0 (arquivo `LICENSE`). Quem usa o Dogy pela rede tem direito
  ao código-fonte: a tela `Sobre e licenças` entrega o código da versão em uso, o texto da
  licença, o crédito ao Docmost e os avisos das bibliotecas. `scripts/legal.mjs` gera esses
  arquivos no build do cliente, só com arquivos que estão no git.
- O código comercial do Docmost (pastas `ee`, `packages/ee`, `packages/base-formula` e o
  submódulo do servidor) foi removido e não pode voltar, nem copiado nem adaptado. Um recurso
  parecido precisa ser escrito do zero. O histórico antigo do git ainda contém esse código.
- O Dogy não chama servidor do Docmost: telemetria, aviso de versão, licença e cobrança saíram.

## Nomes antigos que ficam

Estes nomes internos ainda dizem `docmost` porque estão gravados em dados que já existem.
Trocar apagaria a ordem das colunas e notas ou deixaria segredos ilegíveis:

- `docmostFootnoteOrder`, `docmostColumnId`, `docmostTableColumns`, `docmostColumnBasis` e
  `docmost.tableColumnOrder`: formato salvo das páginas (e o patch do `y-tiptap`).
- `docmost:encryption:v1` e `v2`: derivação da chave que protege os segredos no banco.
- `docmost-metadata.json`: a importação ainda aceita arquivos exportados antes da troca.
- Migrações antigas do banco: não são renomeadas nem apagadas.

Páginas com blocos que não existem mais (por exemplo, bases) abrem com um aviso no lugar do
bloco, e o conteúdo dele continua guardado.
