import { readdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
async function walk(dir) {
 const names=[];
 for(const entry of await readdir(dir,{withFileTypes:true})) {
  const path=`${dir}/${entry.name}`;
  if(entry.isDirectory()) { if(entry.name!=='models') names.push(...await walk(path)); }
  else if(/\.(html|css|js|mjs|wasm|svg)$/.test(path) && entry.name!=='sw.js') names.push(path.replace(/^dist\//,''));
 }
 return names;
}
const names = await walk('dist');
const hash=createHash('sha256');
for(const file of names) hash.update(await readFile(`dist/${file}`));
const version=hash.digest('hex').slice(0,16);
// Cache the small UI shell now; inference/media runtimes cache on first use.
const precache=names.filter(n=>!n.startsWith('ffmpeg/')&&!n.startsWith('runtime/')&&!n.includes('tts-worker-')&&!n.endsWith('.wasm'));
let sw=await readFile('public/sw.js','utf8');
sw=sw.replace("'audio-compilation-v1'",`'audio-compilation-${version}'`)
 .replace('self.addEventListener(\'install\', event => { event.waitUntil(self.skipWaiting()); });',`self.addEventListener('install', event => { event.waitUntil((async () => { const cache = await caches.open(CACHE); await cache.addAll(${JSON.stringify(['./',...precache.map(n=>'./'+n)])}); await self.skipWaiting(); })()); });`);
await writeFile('dist/sw.js',sw);
console.log(`Offline shell: ${precache.length} shell assets, version ${version}`);
