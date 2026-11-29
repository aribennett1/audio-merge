import { KokoroTTS } from 'kokoro-js';
import { env } from '@huggingface/transformers';
import { MODEL_ID, MODEL_REVISION, VOICE, SPEED } from './tts-config.js';
let tts, backend, base;
// Defense in depth: dependency code cannot initiate an external asset fetch.
const localFetch = globalThis.fetch.bind(globalThis);
globalThis.fetch = (input, options) => {
  const url = new URL(input instanceof Request ? input.url : input, self.location.href);
  if (url.origin !== self.location.origin && url.protocol !== 'blob:') throw new Error('Blocked external speech asset request.');
  return localFetch(input, options);
};
function configure(url) {
  base = new URL(url);
  env.allowRemoteModels = false;
  env.allowLocalModels = true;
  env.localModelPath = new URL(`models/${MODEL_REVISION}/`, base).href;
  env.useBrowserCache = true;
  env.backends.onnx.wasm.wasmPaths = new URL('runtime/', base).href;
  env.backends.onnx.wasm.numThreads = 1;
  globalThis.__kokoroVoiceBase = new URL(`models/${MODEL_REVISION}/${MODEL_ID}/voices`, base).href;
}
async function load(device) {
  self.postMessage({ type: 'backend', device, stage: 'loading' });
  self.postMessage({ type: 'progress', message: `Loading speech model (${device})` });
  backend = device;
  tts = await KokoroTTS.from_pretrained(MODEL_ID, {
    device, dtype: device === 'webgpu' ? 'fp32' : 'q8',
    progress_callback: p => {
      if (p.status === 'progress' && p.total > 0) self.postMessage({ type: 'progress', message: p.file?.endsWith('.onnx') ? 'Downloading speech model' : 'Preparing speech files', progress: p.loaded / p.total });
    },
  });
  self.postMessage({ type: 'backend', device, stage: 'ready' });
}
async function ensure(forceDevice) {
  if (tts) return;
  if (forceDevice === 'wasm') { await load('wasm'); return; }
  let gpu = false;
  try { gpu = !!(await navigator.gpu?.requestAdapter()); } catch { /* WASM fallback */ }
  if (gpu) {
    try { await load('webgpu'); return; } catch { await tts?.model.dispose(); tts = null; }
  }
  await load('wasm');
}
self.onmessage = async ({ data }) => {
  const { id, text, url, voice = VOICE } = data;
  try {
    configure(url);
    await ensure(data.device);
    self.postMessage({ type: 'progress', message: 'Generating announcement' });
    let audio;
    try { audio = await tts.generate(text, { voice, speed: SPEED }); }
    catch (error) {
      if (backend !== 'webgpu') throw error;
      await tts.model.dispose(); tts = null;
      await load('wasm'); audio = await tts.generate(text, { voice, speed: SPEED });
    }
    const wav = await audio.toBlob().arrayBuffer();
    if (wav.byteLength < 44) throw new Error('Speech engine returned empty audio.');
    self.postMessage({ type: 'done', id, wav }, [wav]);
  } catch (e) { self.postMessage({ type: 'error', id, message: e.message }); }
};
