// Gera em apps/client/dist/legal o que a AGPL-3.0 e as bibliotecas usadas pedem:
// o código-fonte desta versão, o texto da licença e os avisos de terceiros.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'apps/client/dist/legal');
// Só entra no pacote o que está nesta lista. Um arquivo pessoal deixado na pasta fica de fora.
const LIST = 'scripts/source-files.txt';
const isSecret = (name) => /^\.env(?!\.example$)/.test(name);

function trackedFiles() {
  // Sem isto, a pasta baixada dentro de outro repositório usaria a lista dele.
  if (!fs.existsSync(path.join(root, '.git'))) return [];
  try {
    return execFileSync('git', ['ls-files', '-z'], {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .split('\0')
      .filter((file) => file && !isSecret(path.basename(file)));
  } catch {
    return [];
  }
}

function sourceFiles() {
  const listFile = path.join(root, LIST);
  const listed = fs.readFileSync(listFile, 'utf8').split(/\r?\n/).filter(Boolean);
  // O Docker monta sem o git, e vale a lista como está.
  const tracked = trackedFiles();
  if (tracked.length && tracked.join('\n') !== listed.join('\n')) {
    fs.writeFileSync(listFile, tracked.join('\n') + '\n');
    console.log(`legal: ${LIST} mudou, inclua no commit`);
  }
  return (tracked.length ? tracked : listed).filter(
    (file) => !isSecret(path.basename(file)) && fs.existsSync(path.join(root, file)),
  );
}

function writeSource() {
  const list = path.join(os.tmpdir(), `dogy-source-${process.pid}.txt`);
  fs.writeFileSync(list, sourceFiles().join('\n') + '\n');
  try {
    // nome relativo: o GNU tar lê "C:" como nome de outro computador
    const target = path.relative(root, path.join(out, 'dogy-source.tar.gz')).replaceAll('\\', '/');
    const listed = path.relative(root, list).replaceAll('\\', '/');
    execFileSync('tar', ['-czf', target, '-T', listed], { cwd: root, stdio: 'inherit' });
  } finally {
    fs.rmSync(list, { force: true });
  }
}

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

function findPackage(name, from) {
  for (let dir = from; ; dir = path.dirname(dir)) {
    const candidate = path.join(dir, 'node_modules', name);
    if (fs.existsSync(path.join(candidate, 'package.json'))) return fs.realpathSync(candidate);
    if (dir === path.dirname(dir)) return null;
  }
}

function licenseText(dir) {
  return fs
    .readdirSync(dir)
    .filter((name) => /^(licen[sc]e|copying|notice)/i.test(name))
    .filter((name) => fs.statSync(path.join(dir, name)).isFile())
    .sort()
    .map((name) => fs.readFileSync(path.join(dir, name), 'utf8').trim())
    .join('\n\n');
}

function writeThirdParty() {
  const own = ['.', 'apps/client', 'apps/server', 'packages/editor-ext'].map((dir) => path.join(root, dir));
  const queue = [...own];
  const seen = new Set(own.map((dir) => fs.realpathSync(dir)));
  const packages = new Map();

  while (queue.length) {
    const dir = queue.shift();
    const manifest = readJson(path.join(dir, 'package.json'));
    if (!own.includes(dir) && !manifest.name?.startsWith('@dogy/')) {
      const license =
        typeof manifest.license === 'string'
          ? manifest.license
          : (manifest.license?.type ??
            manifest.licenses?.map((item) => item.type ?? item).join(' OR ') ??
            'not declared');
      const author = typeof manifest.author === 'string' ? manifest.author : manifest.author?.name;
      packages.set(`${manifest.name}@${manifest.version}`, { license, author, text: licenseText(dir) });
    }
    for (const name of Object.keys({ ...manifest.dependencies, ...manifest.optionalDependencies })) {
      const found = findPackage(name, dir);
      if (found && !seen.has(found)) {
        seen.add(found);
        queue.push(found);
      }
    }
  }

  const texts = new Map();
  const lines = [...packages].sort(([a], [b]) => a.localeCompare(b)).map(([id, item]) => {
    if (item.text) texts.set(item.text, [...(texts.get(item.text) ?? []), id]);
    return `${id} | ${item.license}${item.author ? ` | ${item.author}` : ''}`;
  });
  const body = [...texts].map(([text, ids]) => `${'='.repeat(72)}\n${ids.join(', ')}\n\n${text}`);
  fs.writeFileSync(
    path.join(out, 'third-party.txt'),
    `Libraries used by Dogy and their licenses.\n\n${lines.join('\n')}\n\n${body.join('\n\n')}\n`,
  );
  return packages.size;
}

fs.mkdirSync(out, { recursive: true });
fs.copyFileSync(path.join(root, 'LICENSE'), path.join(out, 'LICENSE.txt'));
// o conector que a tela Tokens de acesso oferece para baixar
fs.copyFileSync(path.join(root, 'scripts/mcp-stdio.mjs'), path.join(out, '../dogy-mcp.mjs'));
writeSource();
console.log(`legal: ${writeThirdParty()} libraries listed`);
