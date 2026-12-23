// Empacota apps/extension em apps/client/public/dogy-extensao.zip. Uso: node scripts/extension.mjs
// Sem compressão e com data fixa: o mesmo código gera sempre o mesmo arquivo.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32 } from 'node:zlib';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.join(root, 'apps/extension');
const target = path.join(root, 'apps/client/public/dogy-extensao.zip');
const DATE = ((2026 - 1980) << 9) | (1 << 5) | 1;
const TEXT = /\.(js|json|html|css|md)$/;

const names = fs
  .readdirSync(source, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => path.relative(source, path.join(entry.parentPath, entry.name)).replaceAll('\\', '/'))
  .sort();

const files = [];
const index = [];
let offset = 0;
for (const file of names) {
  let data = fs.readFileSync(path.join(source, file));
  if (TEXT.test(file)) data = Buffer.from(data.toString('utf8').replaceAll('\r\n', '\n'));
  const name = Buffer.from(`dogy-extensao/${file}`);
  // versão, nomes em UTF-8, sem compressão, hora, data, soma, tamanhos, nome
  const common = Buffer.alloc(26);
  common.writeUInt16LE(20, 0);
  common.writeUInt16LE(0x0800, 2);
  common.writeUInt16LE(DATE, 8);
  common.writeUInt32LE(crc32(data), 10);
  common.writeUInt32LE(data.length, 14);
  common.writeUInt32LE(data.length, 18);
  common.writeUInt16LE(name.length, 22);
  files.push(Buffer.from('PK\x03\x04', 'latin1'), common, name, data);
  const rest = Buffer.alloc(14);
  rest.writeUInt32LE(offset, 10);
  index.push(Buffer.from('PK\x01\x02\x14\x00', 'latin1'), common, rest, name);
  offset += 30 + name.length + data.length;
}
const list = Buffer.concat(index);
const end = Buffer.alloc(22);
end.write('PK\x05\x06', 0, 'latin1');
end.writeUInt16LE(names.length, 8);
end.writeUInt16LE(names.length, 10);
end.writeUInt32LE(list.length, 12);
end.writeUInt32LE(offset, 16);
fs.writeFileSync(target, Buffer.concat([...files, list, end]));
console.log(`${names.length} arquivos em ${path.relative(root, target)}`);
