import { mkdir, stat, rename, copyFile, readdir, writeFile } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { MODEL_ID, MODEL_REVISION } from '../src/tts-config.js';
const root = new URL('../public/', import.meta.url);
const files = ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'onnx/model.onnx', 'onnx/model_quantized.onnx', ...['am_michael', 'am_adam', 'af_heart'].map(v => `voices/${v}.bin`)];
for (const file of files) {
  const target = new URL(`models/${MODEL_REVISION}/${MODEL_ID}/${file}`, root);
  await mkdir(new URL('.', target), { recursive: true });
  if (!(await stat(target).catch(() => null))?.size) {
    console.log(`Downloading ${file}`);
    const response = await fetch(`https://huggingface.co/${MODEL_ID}/resolve/${MODEL_REVISION}/${file}`);
    if (!response.ok) throw new Error(`${file}: ${response.status}`);
    const tmp = new URL(target.href + '.partial');
    await pipeline(response.body, createWriteStream(tmp));
    await rename(tmp, target);
  }
}
await mkdir(new URL('runtime/', root), { recursive: true });
const runtime = new URL('../node_modules/onnxruntime-web/dist/', import.meta.url);
for (const name of await readdir(runtime)) {
  if (/^ort-wasm.*\.(wasm|mjs)$/.test(name)) await copyFile(new URL(name, runtime), new URL(`runtime/${name}`, root));
}
await writeFile(new URL('assets-version.json', root), JSON.stringify({ model: MODEL_REVISION }));
console.log('Local speech and runtime assets ready.');
