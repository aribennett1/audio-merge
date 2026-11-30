import { readFile, writeFile, rename, stat, unlink } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { mergeMappings, serializeMappings, validateMappings } from '../src/hebrew-mappings.js';

export async function importMappings(source, target = new URL('../src/hebrew-mappings.json', import.meta.url)) {
  if ((await stat(source)).size > 1024 * 1024) throw new Error('Mapping JSON must be no larger than 1 MiB.');
  const incoming = validateMappings(JSON.parse(await readFile(source, 'utf8')));
  const existing = validateMappings(JSON.parse(await readFile(target, 'utf8')));
  const merged = mergeMappings(existing, incoming);
  const keys = Object.keys(incoming);
  const added = keys.filter(key => !Object.hasOwn(existing, key)).length;
  const updated = keys.filter(key => Object.hasOwn(existing, key) && existing[key] !== incoming[key]).length;
  if (added || updated) {
    const filename = target instanceof URL ? fileURLToPath(target) : target;
    const temporary = `${filename}.${process.pid}.tmp`;
    try { await writeFile(temporary, serializeMappings(merged), { flag: 'wx' }); await rename(temporary, filename); }
    finally { await unlink(temporary).catch(() => {}); }
  }
  return { added, updated, unchanged: keys.length - added - updated };
}
async function main() {
  if (process.argv.length > 3) throw new Error('Usage: npm run import:hebrew -- /path/to/hebrew-mappings.json');
  let source = process.argv[2];
  if (!source) {
    if (!stdin.isTTY) throw new Error('Pass the JSON file path as an argument.');
    const terminal = createInterface({ input: stdin, output: stdout });
    try { source = (await terminal.question('Drop the JSON file here and press Enter: ')).trim(); }
    finally { terminal.close(); }
    if (/^(['"]).*\1$/s.test(source)) source = source.slice(1, -1);
    else source = source.replace(/\\(.)/g, '$1');
  }
  const result = await importMappings(source);
  console.log(`Hebrew mappings: ${result.added} added, ${result.updated} updated, ${result.unchanged} unchanged.`);
  console.log('Review git diff -- src/hebrew-mappings.json, then commit and push when ready.');
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch(error => { console.error(error.message); process.exitCode = 1; });
