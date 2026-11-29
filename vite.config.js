import { defineConfig } from 'vite';
const localVoices = () => ({
  name: 'kokoro-local-voices',
  enforce: 'pre',
  transform(code, id) {
    if (!id.includes('kokoro-js/dist/kokoro')) return;
    const remote = 'https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/voices';
    if (!code.includes(remote)) throw new Error('Kokoro voice URL changed; review local asset patch.');
    if (!code.includes('`' + remote + '/')) throw new Error('Review Kokoro template literal patch.');
    return code.replaceAll(remote, '${globalThis.__kokoroVoiceBase}');
  },
});
export default defineConfig({
  plugins: [localVoices()],
  base: './',
  build: { target: 'esnext', rollupOptions: { input: { main: 'index.html', review: 'voice-review.html' } } },
  worker: { format: 'es', plugins: () => [localVoices()] },
  optimizeDeps: { exclude: ['kokoro-js', '@huggingface/transformers'] },
  server: { headers: { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' } },
  preview: { headers: { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' } },
});
