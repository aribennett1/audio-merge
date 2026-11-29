import { announcementCacheKey, VOICE } from './tts-config.js';
export class SpeechClient {
  cache = new Map();
  worker = null;
  pending = null;
  id = 0;
  watchdog = null;
  device = null;
  async generate(text, progress = () => {}, voice = VOICE) {
    const key = announcementCacheKey(text, voice);
    if (this.cache.has(key)) return this.cache.get(key);
    if (this.pending) throw new Error('Speech generation is already running.');
    const id = ++this.id;
    const result = await new Promise((resolve, reject) => {
      this.pending = { reject };
      const start = device => {
        if (!this.worker) this.worker = new Worker(new URL('./tts-worker.js', import.meta.url), { type: 'module' });
        const worker = this.worker;
        worker.onmessage = ({ data }) => {
          if (worker !== this.worker) return;
          if (data.type === 'backend') {
            if (data.stage === 'ready' && data.device === 'wasm') this.device = 'wasm';
            clearTimeout(this.watchdog);
            if (data.stage === 'loading' && data.device === 'webgpu') {
              this.watchdog = setTimeout(() => {
                worker.terminate(); this.worker = null; this.device = 'wasm';
                progress('GPU initialization timed out. Loading speech model on WASM'); start('wasm');
              }, 90000);
            }
            return;
          }
          if (data.type === 'progress') { progress(data.message, data.progress); return; }
          if (data.id !== id) return;
          clearTimeout(this.watchdog); this.pending = null;
          if (data.type === 'done') resolve(new Blob([data.wav], { type: 'audio/wav' }));
          else reject(new Error(data.message));
        };
        worker.onerror = e => { clearTimeout(this.watchdog); this.pending = null; reject(new Error(e.message || 'Speech worker failed.')); this.dispose(); };
        worker.postMessage({ id, text, voice, device, url: new URL(import.meta.env.BASE_URL, document.baseURI).href });
      };
      start(this.device);
    });
    this.cache.set(key, result);
    return result;
  }
  dispose() {
    clearTimeout(this.watchdog);
    this.worker?.terminate(); this.worker = null;
    this.pending?.reject(new DOMException('Cancelled', 'AbortError')); this.pending = null;
  }
}
