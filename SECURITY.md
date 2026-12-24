# Security

**Português abaixo.**

Please do not open a public issue for a security problem. On GitHub, open the **Security** tab of this
repository and click **Report a vulnerability**. Say what happens, how to repeat it and which version you
use. Do not send real tokens, passwords or data. Only the latest version gets fixes.

What protects an installation:

- It answers only on `127.0.0.1`. Access from outside goes through HTTPS.
- The first account needs the installation code, shown only in the terminal.
- MCP starts off. An administrator turns it on, and turning it off cuts every token at once.
- The database keeps only a hash of each access token. A token opens only `/mcp`, never passes what its
  owner may do, and cannot delete.
- An AI agent deletes or publishes only after its owner approves the request in Dogy.
- Agents sign in only from a program on the person's computer, or from an address in `MCP_RETURN_ADDRESSES`.
- Do not let an agent control the browser where you are signed in: it could approve in your place.
- Text saved in a page can try to give orders to an AI. Give write access only when you need it. If it
  happens, an agent makes at most 20 edits a minute and 200 an hour, and a person can undo in the task what
  an agent changed.

## Português

Não abra uma issue pública para uma falha de segurança. No GitHub, abra a aba **Security** deste
repositório e clique em **Report a vulnerability**. Diga o que acontece, como repetir e qual versão você
usa. Não mande tokens, senhas nem dados reais. Só a versão mais nova recebe correções.

O que protege uma instalação:

- Ela responde só em `127.0.0.1`. O acesso de fora passa por HTTPS.
- A primeira conta pede o código de instalação, mostrado só no terminal.
- O MCP começa desligado. Um administrador liga, e desligar corta todos os tokens na hora.
- O banco guarda só um resumo (hash) de cada token. O token abre só `/mcp`, nunca passa do que o dono
  pode fazer e não apaga nada.
- Um agente de IA só apaga ou publica depois que o dono aprova o pedido no Dogy.
- O agente só entra por um programa do computador da pessoa, ou por um endereço em `MCP_RETURN_ADDRESSES`.
- Não dê a um agente o controle do navegador em que você está logado: ele poderia aprovar no seu lugar.
- Um texto guardado numa página pode tentar dar ordens à IA. Dê escrita só quando precisar. Se acontecer,
  cada agente faz até 20 edições por minuto e 200 por hora, e uma pessoa desfaz na tarefa o que ele mudou.
