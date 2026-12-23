# Contributing

**Português abaixo.**

## Run without Docker

You need Node.js 24 or newer, pnpm 12, PostgreSQL 18 and Redis 8.

1. Copy `.env.example` to `.env` and fill `APP_SECRET`, `DATABASE_URL` and `REDIS_URL`.
2. `pnpm install`
3. `pnpm build`
4. `pnpm start`, then open the address after `DOGY_SETUP_URL=` in the terminal.

`pnpm dev` runs the server and the screens with reload.

## Send a change

1. Open an issue first if the change is large.
2. Keep one subject per pull request, and add a test when you change behavior.
3. Before you send it: `pnpm build`, then `pnpm test` inside `apps/server` and `apps/client`.
   A few server tests inherited from Docmost fail because they do not set up their dependencies.

Without git (a downloaded folder), add the files you create to `scripts/source-files.txt`: it is the list
of what goes into the source package that Dogy offers. With git, `pnpm build` updates it; include it in
the commit.

Rules:

- Your code enters under the [AGPL-3.0](LICENSE).
- Never copy or adapt the commercial code of Docmost (its `ee` folders). Write similar features from
  scratch. Open source code of other projects needs a compatible license and its notice.
- No secrets and no real data in code, tests, screenshots or issues.
- Keep the notices of the original authors.

How the code is organized: [DOGY.md](DOGY.md) (in Portuguese).

## Português

**Rodar sem Docker.** Precisa de Node.js 24 ou mais novo, pnpm 12, PostgreSQL 18 e Redis 8.

1. Copie `.env.example` para `.env` e preencha `APP_SECRET`, `DATABASE_URL` e `REDIS_URL`.
2. `pnpm install`
3. `pnpm build`
4. `pnpm start`, e abra o endereço que aparece no terminal depois de `DOGY_SETUP_URL=`.

`pnpm dev` roda o servidor e as telas com recarga.

**Mandar uma mudança.** Abra uma issue antes, se for grande. Um assunto por pull request, com teste
quando o comportamento mudar. Antes de mandar, rode `pnpm build` e depois `pnpm test` dentro de
`apps/server` e de `apps/client`. Alguns testes do servidor herdados do Docmost falham porque não
montam as próprias dependências.

Sem git (pasta baixada), acrescente os arquivos que você criar em `scripts/source-files.txt`: é a lista
do que entra no pacote de código-fonte que o Dogy oferece. Com git, `pnpm build` atualiza a lista;
inclua-a no commit.

**Regras.**

- O seu código entra sob a [AGPL-3.0](LICENSE).
- Nunca copie nem adapte o código comercial do Docmost (pastas `ee`). Escreva recursos parecidos do zero.
  Código aberto de outros projetos precisa de licença compatível e do aviso dele.
- Nada de segredos nem dados reais em código, testes, prints ou issues.
- Mantenha os avisos dos autores originais.
