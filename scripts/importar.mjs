#!/usr/bin/env node
/**
 * Brings projects, tasks and pages of a JSON file into Dogy, through the
 * connection of an agent (/mcp). It only creates: it never changes or deletes.
 *
 * Without --gravar it only shows what would enter.
 *
 * DOGY_URL=http://localhost:3400/mcp DOGY_TOKEN=<SEU_TOKEN> \
 *   node scripts/importar.mjs arquivo.json [--gravar] [--espaco slug="Nome no Dogy"]
 *
 * What was created is noted in arquivo.json.registro.json, with ids only. With
 * it, an item that was renamed or deleted in Dogy does not enter again.
 */
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";

const STATUS = {
  "nao planejado": "a_fazer",
  planejado: "a_fazer",
  "em andamento": "fazendo",
  revisao: "revisao",
  finalizado: "feito",
};
const PRIORITY = {
  baixa: "baixa",
  media: "media",
  alta: "alta",
  urgente: "urgente",
};
const TYPE = {
  tarefa: "tarefa",
  historia: "historia",
  bug: "bug",
  ideia: "ideia",
  melhoria: "melhoria",
};
// The server takes 120 calls a minute from each token.
const PAUSE_MS = 550;

const stop = (text) => {
  console.error(text);
  process.exit(1);
};
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const plain = (text) =>
  String(text ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

let options;
try {
  options = parseArgs({
    allowPositionals: true,
    options: {
      gravar: { type: "boolean", default: false },
      espaco: { type: "string", multiple: true, default: [] },
    },
  });
} catch (err) {
  stop(`Não entendi o comando: ${err.message}`);
}
const { values, positionals } = options;
const [file] = positionals;
if (!file) stop("Diga qual arquivo importar.");

const token = process.env.DOGY_TOKEN;
const url = process.env.DOGY_URL ?? "http://localhost:3400/mcp";
if (!token) stop("Falta a variável DOGY_TOKEN.");
const { protocol, hostname, origin } = URL.canParse(url) ? new URL(url) : {};
const isLocal = ["localhost", "127.0.0.1", "[::1]"].includes(hostname);
if (protocol !== "https:" && !(protocol === "http:" && isLocal)) {
  stop("DOGY_URL precisa começar com https:// fora deste computador.");
}

// Reading the file

let data;
try {
  data = JSON.parse(readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
} catch (err) {
  stop(`Não consegui ler o arquivo: ${err.message}`);
}
if (data.versao !== 1) stop("Só conheço a versão 1 deste arquivo.");
const {
  espacos = [],
  projetos = [],
  tarefas = [],
  paginas = [],
} = data;

const problems = [];
const slugs = new Set(espacos.map(({ slug }) => slug));
const isDay = (day) =>
  /^\d{4}-\d{2}-\d{2}$/.test(day) &&
  new Date(`${day}T00:00:00Z`).toJSON()?.slice(0, 10) === day;
const once = (what, keys) => {
  const seen = new Set();
  for (const key of keys) {
    if (seen.has(key)) problems.push(`${what} repetido no arquivo: ${key}`);
    seen.add(key);
  }
};
const text = (what, value, max) => {
  if (typeof value !== "string" || !value.trim()) {
    problems.push(`${what} está sem texto`);
  } else if (value.length > max) {
    problems.push(`${what} passa de ${max} caracteres`);
  }
};

const projectByName = new Map(projetos.map((row) => [plain(row.nome), row]));
once("Projeto", projetos.map(({ nome }) => plain(nome)));
for (const row of projetos) {
  text(`Projeto "${row.nome}"`, row.nome, 200);
  if (!slugs.has(row.espaco)) {
    problems.push(`Projeto "${row.nome}": espaço desconhecido, ${row.espaco}`);
  }
}
once("Tarefa", tarefas.map(({ id }) => id));
for (const row of tarefas) {
  const name = `Tarefa ${row.id}`;
  if (!row.id) problems.push(`Tarefa "${row.titulo}" está sem id`);
  text(name, row.titulo, 300);
  if (!projectByName.has(plain(row.projeto))) {
    problems.push(`${name}: projeto desconhecido, ${row.projeto}`);
  }
  if (!STATUS[plain(row.situacao)]) {
    problems.push(`${name}: situação desconhecida, ${row.situacao}`);
  }
  if (!PRIORITY[plain(row.prioridade)]) {
    problems.push(`${name}: prioridade desconhecida, ${row.prioridade}`);
  }
  if ((row.responsavel ?? "").length > 80) {
    problems.push(`${name}: responsável passa de 80 caracteres`);
  }
  for (const day of [row.inicio_planejado, row.prazo]) {
    if (day && !isDay(day)) problems.push(`${name}: data inválida, ${day}`);
  }
  if (row.inicio_planejado && row.prazo && row.inicio_planejado > row.prazo) {
    problems.push(`${name}: o início fica depois do prazo`);
  }
  if (
    plain(row.situacao) === "planejado" &&
    !row.inicio_planejado &&
    !row.prazo
  ) {
    problems.push(`${name}: está em Planejado e não tem data`);
  }
}
once(
  "Página",
  paginas.map(({ espaco, titulo }) => `${espaco}/${plain(titulo)}`),
);
for (const row of paginas) {
  text(`Página "${row.titulo}"`, row.titulo, 300);
  text(`Página "${row.titulo}", conteúdo`, row.conteudo, 200_000);
  if (row.formato !== "markdown") {
    problems.push(`Página "${row.titulo}": só aceito markdown`);
  }
  if (!slugs.has(row.espaco)) {
    problems.push(`Página "${row.titulo}": espaço desconhecido, ${row.espaco}`);
  }
}
if (problems.length > 0) {
  stop(`O arquivo tem problemas. Nada foi gravado.\n- ${problems.join("\n- ")}`);
}

// The connection

let calls = 0;
async function call(name, args, isRetry = false) {
  let response, body;
  try {
    response = await fetch(url, {
      method: "POST",
      // Another address must not receive the token.
      redirect: "error",
      signal: AbortSignal.timeout(90_000),
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: ++calls,
        method: "tools/call",
        params: { name, arguments: args },
      }),
    });
    const answer = await response.text();
    body = JSON.parse(answer.match(/^data: ?(\{.*)$/m)?.[1] ?? answer);
  } catch (err) {
    // A page with an error, or no answer: what was asked may have been done.
    throw new Error(
      `O Dogy não respondeu direito (${response?.status ?? err.name}).`,
    );
  }
  if (response.status === 429 && !isRetry) {
    console.log("  O Dogy pediu para ir mais devagar. Espero 1 minuto.");
    await wait(61_000);
    return call(name, args, true);
  }
  const problem = body.error?.message;
  const reply = body.result?.content?.[0]?.text;
  if (problem || body.result?.isError) throw new Error(problem ?? reply);
  return JSON.parse(reply);
}

async function listAll(name, args) {
  const rows = [];
  let from = 0;
  do {
    const { itens, proximo } = await call(name, {
      ...args,
      inicio: from,
      limite: 100,
    });
    rows.push(...itens);
    from = proximo;
  } while (from);
  return rows;
}

// What was brought before

const recordFile = `${file}.registro.json`;
let record = {};
if (existsSync(recordFile)) {
  try {
    record = JSON.parse(readFileSync(recordFile, "utf8"));
  } catch {
    stop(`O registro ${recordFile} está estragado. Nada foi gravado.`);
  }
}
const known = (record[origin] ??= {});
const note = (key, id) => {
  known[key] = id;
  // Written apart and renamed, so a stop in the middle does not break it.
  writeFileSync(`${recordFile}.tmp`, JSON.stringify(record, null, 2));
  renameSync(`${recordFile}.tmp`, recordFile);
};

async function main() {
  const renamed = new Map();
  for (const pair of values.espaco) {
    const at = pair.indexOf("=");
    if (at < 1 || !slugs.has(pair.slice(0, at))) {
      stop(`--espaco precisa ser slug="Nome no Dogy". Recebi ${pair}`);
    }
    renamed.set(pair.slice(0, at), pair.slice(at + 1));
  }

  const { itens: reached } = await call("listar_espacos", {});
  const places = new Map();
  const missing = [];
  for (const { slug, nome } of espacos) {
    const name = renamed.get(slug) ?? nome;
    const found = reached.filter((row) => plain(row.nome) === plain(name));
    if (found.length > 1) stop(`Há mais de um espaço "${name}" no Dogy.`);
    if (found.length === 0) missing.push(name);
    else {
      const espaco = found[0].id;
      // One by one, to stay far from the limit of calls.
      places.set(slug, {
        id: espaco,
        projects: await listAll("listar_projetos", { espaco }),
        tasks: await listAll("listar_tarefas", { espaco }),
        pages: await listAll("listar_paginas", { espaco }),
      });
    }
  }

  /** What to do with one entry, and the item that it already is in Dogy. */
  const taken = new Set(Object.values(known));
  const decide = (key, rows, name, titleOf, prefers = () => false) => {
    const before = known[key];
    if (before) {
      const row = rows.find(({ id }) => id === before);
      return row ? { state: "existe", id: before } : { state: "apagado" };
    }
    const same = rows.filter(
      (row) => plain(titleOf(row)) === plain(name) && !taken.has(row.id),
    );
    const row = same.find(prefers) ?? same[0];
    if (!row) return { state: "novo" };
    taken.add(row.id);
    return { state: "existe", id: row.id };
  };

  const count = {};
  const show = (kind, state, label) => {
    const sums = (count[kind] ??= { novo: 0, existe: 0, apagado: 0, espera: 0 });
    sums[state] += 1;
    const words = {
      novo: values.gravar ? "criado " : "entraria",
      existe: "já existe, não mexo",
      apagado: "veio antes e foi apagado ou saiu do espaço, não recrio",
      espera: "entraria, mas falta o espaço",
    };
    console.log(`  ${kind} "${label}": ${words[state]}`);
  };

  if (missing.length > 0) {
    console.log(
      `Este agente não alcança: ${missing.map((name) => `"${name}"`).join(", ")}. Crie o espaço no Dogy e marque-o no agente, ou use --espaco.`,
    );
    if (values.gravar) stop("Nada foi gravado.");
  }
  console.log(
    values.gravar
      ? "Gravando."
      : "Só conferência: nada será gravado. Use --gravar para valer.",
  );

  /** Creates one entry, or only says that it would enter. */
  const bring = async (kind, key, label, place, found, create) => {
    if (!place) return void show(kind, "espera", label);
    let { id } = found;
    if (found.state === "novo" && values.gravar) {
      await wait(PAUSE_MS);
      ({ id } = await create());
    }
    if (id && values.gravar && known[key] !== id) note(key, id);
    show(kind, found.state, label);
    return id;
  };

  const projectIds = new Map();
  for (const row of projetos) {
    const place = places.get(row.espaco);
    const key = `projeto:${row.espaco}:${plain(row.nome)}`;
    const found =
      place && decide(key, place.projects, row.nome, ({ nome }) => nome);
    const resumo = [
      row.descricao,
      row.decisao_sugerida && `Decisão sugerida: ${row.decisao_sugerida}.`,
    ]
      .filter(Boolean)
      .join("\n\n");
    const id = await bring("Projeto", key, row.nome, place, found, () =>
      call("criar_projeto", {
        espaco: place.id,
        nome: row.nome,
        resumo: resumo.slice(0, 2_000),
      }),
    );
    projectIds.set(plain(row.nome), id);
  }

  for (const row of tarefas) {
    const project = projectByName.get(plain(row.projeto));
    const place = places.get(project.espaco);
    const projeto = projectIds.get(plain(row.projeto));
    const key = `tarefa:${row.id}`;
    const found =
      place &&
      decide(
        key,
        place.tasks,
        row.titulo,
        ({ titulo }) => titulo,
        ({ projeto_id }) => projeto_id === projeto,
      );
    const type = TYPE[plain(row.tipo)];
    const descricao = [
      row.descricao,
      !type && row.tipo && `Tipo: ${row.tipo}`,
      row.modulo && `Grupo: ${row.modulo}`,
    ]
      .filter(Boolean)
      .join("\n\n");
    await bring("Tarefa", key, row.titulo, place, found, () =>
      call("criar_tarefa", {
        espaco: place.id,
        titulo: row.titulo,
        // A project deleted in Dogy does not come back with its tasks.
        ...(projeto && { projeto }),
        ...(descricao && { descricao }),
        tipo: type ?? "tarefa",
        status: STATUS[plain(row.situacao)],
        prioridade: PRIORITY[plain(row.prioridade)],
        ...(row.responsavel && { responsavel: row.responsavel }),
        ...(row.inicio_planejado && { inicio_planejado: row.inicio_planejado }),
        ...(row.prazo && { prazo: row.prazo }),
        ...(plain(row.situacao) === "planejado" && {
          data_planejada: row.inicio_planejado ?? row.prazo,
        }),
      }),
    );
  }

  for (const row of paginas) {
    const place = places.get(row.espaco);
    const key = `pagina:${row.espaco}:${plain(row.titulo)}`;
    const found =
      place && decide(key, place.pages, row.titulo, ({ titulo }) => titulo);
    await bring("Página", key, row.titulo, place, found, () =>
      call("criar_pagina", {
        espaco: place.id,
        titulo: row.titulo,
        conteudo: row.conteudo,
      }),
    );
  }

  console.log("");
  for (const [kind, sums] of Object.entries(count)) {
    console.log(
      `${kind}: ${sums.novo} ${values.gravar ? "criados" : "entrariam"}, ${sums.existe} já existiam, ${sums.apagado} apagados depois, ${sums.espera} sem espaço`,
    );
  }
}

try {
  await main();
} catch (err) {
  stop(
    `Parei: ${err.message}\nRode de novo quando resolver: o que já entrou não se repete.`,
  );
}
