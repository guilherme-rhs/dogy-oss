# Extensão do Dogy para Chrome e Edge

Grava chamadas e cria tarefas no Dogy da sua equipe. O código é aberto (AGPL-3.0), sem partes
compactadas e sem nada carregado da internet: dá para ler tudo antes de liberar.

## Instalar

1. Descompacte o arquivo em uma pasta que você não vai apagar.
2. Abra `chrome://extensions` (ou `edge://extensions`) e ligue o Modo do desenvolvedor.
3. Clique em Carregar sem compactação e escolha a pasta `dogy-extensao`.
4. No Dogy, abra Configurações, Extensão do navegador, crie um código e cole na extensão.

Se a empresa bloqueia extensões, peça a liberação à TI. Não há atalho, e nem deve haver. A TI pode
publicar esta pasta como extensão interna, pela política do navegador.

## Atualizar

1. Baixe de novo em Configurações, Extensão do navegador, e descompacte por cima da pasta antiga.
2. Em `chrome://extensions` (ou `edge://extensions`), clique em Recarregar no cartão do Dogy.

A conexão com o Dogy continua a mesma. Confira a versão no cartão.

## Se a gravação não começar

A mensagem diz o que fazer e traz um código curto, como `NotReadableError`. Informe esse código se
pedir ajuda.

## Para a TI

| Permissão | Para quê |
|---|---|
| `storage` | Guardar o endereço do Dogy, o token e a opção de silenciar, só neste navegador |
| Acesso ao endereço do Dogy | Pedido na hora de conectar, só para o endereço informado |
| Páginas do Meet, Zoom e Teams | Mostrar o botão flutuante. A extensão não lê o conteúdo da página |

- **Não pede** histórico, abas, cookies, todos os sites, captura automática nem programas instalados.
- **Gravação:** só começa pelo clique da pessoa, depois de marcar que avisou os participantes. Quem
  escolhe o que compartilhar é a janela do próprio navegador, e a gravação fica visível o tempo todo.
- **Token:** só cria tarefa e guarda gravação nos espaços escolhidos. Não lê páginas, reuniões, falas
  nem áudios, sempre vence, e é revogado na hora em Configurações. O Dogy registra cada uso.
- **Destino dos dados:** só o servidor do Dogy informado. Não há telemetria.

## Limites

- Chamada em programa (e não no navegador): compartilhe a janela do programa, com o áudio ligado, no
  Chrome ou Edge do Windows. A tela inteira também serve, mas grava todos os sons do computador.
- Se a janela da gravação for fechada antes de guardar, a gravação se perde.
- Cada gravação vai até 100 MB, umas quatro horas.
- A extensão não está na loja do Chrome nem na do Edge.
