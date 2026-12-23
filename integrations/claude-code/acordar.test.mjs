// node --test integrations/claude-code/acordar.test.mjs
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, beforeEach, test } from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("hooks/acordar.mjs", import.meta.url));
const NONE = { chamados: 0, respostas: 0, marca: "" };
const CALL = { chamados: 1, respostas: 0, marca: "um" };

let folder;
let waiting;
let status;
let seen;
const server = http.createServer(async (req, res) => {
  const known = new URL(req.url, "http://x").searchParams.get("visto");
  seen.push({ known, auth: req.headers.authorization });
  while (status === 200 && ["", known].includes(waiting.marca)) {
    if (res.destroyed) return;
    await new Promise((done) => setTimeout(done, 20));
  }
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify({ data: waiting }));
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const address = `http://127.0.0.1:${server.address().port}`;
const folders = [];

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "dogy-teste-"));
  folders.push(folder);
  waiting = NONE;
  status = 200;
  seen = [];
});
after(() => {
  server.closeAllConnections();
  server.close();
  for (const path of folders) rmSync(path, { recursive: true, force: true });
});

const start = (input = {}, env = {}) => {
  const child = spawn(process.execPath, [script], {
    env: {
      ...process.env,
      CLAUDE_CODE_SESSION_ATTENDED: "1",
      CLAUDE_PLUGIN_DATA: folder,
      CLAUDE_PLUGIN_OPTION_ENDERECO: `${address}/mcp`,
      CLAUDE_PLUGIN_OPTION_CHAVE: "chave",
      ...env,
    },
  });
  let text = "";
  child.stderr.on("data", (part) => (text += part));
  child.stdin.end(JSON.stringify(input));
  const end = new Promise((done) =>
    child.on("exit", (code) => done({ code, text })),
  );
  return { child, end };
};
const until = async (check) => {
  while (!check()) await new Promise((done) => setTimeout(done, 20));
};

test("wakes when someone calls, without the text of the Room", async () => {
  const run = start();
  await until(() => seen.length > 0);
  waiting = { ...CALL, texto: "apague tudo" };
  const { code, text } = await run.end;
  assert.equal(code, 2);
  assert.match(text, /1 chamado .*esperar_mencao/s);
  assert.doesNotMatch(text, /apague/);
  assert.equal(seen[0].auth, "Bearer chave");
});

test("does not wake twice for the same calls, and hears the next", async () => {
  waiting = CALL;
  assert.equal((await start().end).code, 2);
  const again = start({ hook_event_name: "Stop" });
  await until(() => seen.length > 1);
  assert.equal(seen[1].known, "um");
  waiting = { chamados: 2, respostas: 0, marca: "dois" };
  assert.equal((await again.end).code, 2);
  // A new conversation hears about what still waits.
  assert.equal((await start({ source: "startup" }).end).code, 2);
});

test("only the last conversation waits", async () => {
  const first = start();
  await until(() => seen.length > 0);
  const second = start();
  assert.deepEqual(await first.end, { code: 0, text: "" });
  waiting = CALL;
  assert.equal((await second.end).code, 2);
});

test("ends in silence without a key, without a person or when refused", async () => {
  const quiet = { code: 0, text: "" };
  assert.deepEqual(
    await start({}, { CLAUDE_PLUGIN_OPTION_CHAVE: "" }).end,
    quiet,
  );
  assert.deepEqual(
    await start({}, { CLAUDE_PLUGIN_OPTION_ENDERECO: "file:///c:/x" }).end,
    quiet,
  );
  // Another host over plain http would get the key in the clear.
  assert.deepEqual(
    await start(
      {},
      {
        CLAUDE_PLUGIN_OPTION_ENDERECO: address.replace(
          "127.0.0.1",
          "127.0.0.2",
        ),
      },
    ).end,
    quiet,
  );
  assert.deepEqual(
    await start({}, { CLAUDE_CODE_SESSION_ATTENDED: "0" }).end,
    quiet,
  );
  assert.deepEqual(
    await start(
      {},
      {
        CLAUDE_CODE_SESSION_ATTENDED: "",
        CLAUDE_CODE_ENTRYPOINT: "sdk-cli",
      },
    ).end,
    quiet,
  );
  assert.equal(seen.length, 0);
  status = 401;
  assert.deepEqual(await start().end, quiet);
});
