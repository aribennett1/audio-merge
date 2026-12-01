export function buildExportSequence(items, introductions) {
  if (items.length !== introductions.length) throw new Error('Every recording requires an announcement.');
  return items.flatMap((item, i) => [{ kind: 'announcement', file: introductions[i] }, { kind: 'recording', file: item.file }]);
}
export function processingError(error) {
  const message = error?.message || String(error);
  if (error?.name === 'QuotaExceededError' || /QuotaExceededError|No space available|quota.*exceeded/i.test(message)) {
    return new Error('Browser storage filled up. Free storage or use a smaller queue. For large compilations, use a regular browser window rather than private browsing.');
  }
  return error instanceof Error ? error : new Error(message);
}
function loadScript(url) {
  if (globalThis.FFmpegWASM) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement('script'); script.src = url;
    script.onload = resolve; script.onerror = () => { script.remove(); reject(new Error('Unable to load the local FFmpeg runtime.')); };
    document.head.append(script);
  });
}
export class ExportPipeline {
  ff = null;
  controller = null;
  done = Promise.resolve();
  cancel() { this.controller?.abort(); this.ff?.terminate(); this.ff = null; }
  async run(items, introductions, saveHandle, progress, filename = 'Combined Shiurim.mp3') {
    this.controller = new AbortController();
    const signal = this.controller.signal;
    const check = () => signal.throwIfAborted();
    const name = `compilation-${crypto.randomUUID()}`;
    const staged = [];
    let root, writable, downloadOwned = null;
    let release;
    this.done = new Promise(resolve => { release = resolve; });
    try {
      if (!navigator.storage?.getDirectory) throw new Error('This browser needs OPFS storage support to export. Try a current desktop Chrome, Edge, or Firefox.');
      if (!crossOriginIsolated) throw new Error('Audio processing needs cross-origin isolation. Reload the page once and try again.');
      if (!saveHandle && !navigator.serviceWorker?.controller) throw new Error('Streaming download needs the offline worker. Reload the page once and try again.');
      root = await navigator.storage.getDirectory(); check();
      const estimate = await navigator.storage.estimate();
      const duration = items.reduce((s, i) => s + (i.duration || 0), 0);
      const needed = duration * 44100 * 4 + duration * 16000 + 64 * 1024 * 1024;
      if (estimate.quota && estimate.quota - estimate.usage < needed) throw new Error('Not enough browser disk storage. Free storage or use a smaller queue.');
      progress('Loading audio processor');
      const base = new URL(import.meta.env.BASE_URL, document.baseURI);
      await loadScript(new URL('ffmpeg/ffmpeg.js', base).href); check();
      let lastLogs = [];
      const loadProcessor = async () => {
        check();
        const instance = this.ff = new globalThis.FFmpegWASM.FFmpeg();
        lastLogs = [];
        instance.on('log', ({ message }) => { lastLogs.push(message); if (lastLogs.length > 8) lastLogs.shift(); });
        await instance.load({ coreURL: new URL('ffmpeg/ffmpeg-core.js', base).href, wasmURL: new URL('ffmpeg/ffmpeg-core.wasm', base).href });
        check(); return instance;
      };
      let ff = await loadProcessor();
      const exec = async args => {
        check();
        let code;
        try { code = await ff.exec(args); }
        catch (error) { throw new Error(`Audio processing failed: ${error?.message || String(error)}. ${lastLogs.slice(-3).join(' ')}`); }
        check();
        if (code !== 0) throw new Error(`Audio processing failed (${code}). ${lastLogs.slice(-3).join(' ')}`);
      };
      // FLAC keeps each normalization lossless. Only one input is mounted at a time.
      // Each intermediate is written to OPFS by the reused patched core.
      const sequence = buildExportSequence(items, introductions);
      for (let i = 0; i < sequence.length; i++) {
        check();
        // FFmpeg retains native allocations across exec() calls. Recycle its
        // worker per recording so a long queue cannot grow the WASM heap forever.
        if (i > 0 && i % 2 === 0) { ff.terminate(); ff = await loadProcessor(); }
        const segment = sequence[i];
        progress(`Processing recordings — ${Math.floor(i / 2) + 1} of ${items.length} (${segment.kind})`);
        await ff.createDir('/input');
        const ext = segment.kind === 'announcement' ? 'wav' : segment.file.name.split('.').pop().toLowerCase();
        const input = new File([segment.file], `source.${ext}`);
        const output = `${name}-${i}.flac`; staged.push(output);
        await ff.mount('WORKERFS', { files: [input] }, '/input');
        await exec(['-y', '-xerror', '-i', `/input/${input.name}`, '-map', '0:a:0', '-vn', '-ar', '44100', '-ac', '2', '-c:a', 'flac', '-sample_fmt', 's16', `__opfs__/${output}`]);
        await ff.unmount('/input'); await ff.deleteDir('/input'); await ff.deleteFile(output);
      }
      check(); ff.terminate(); ff = await loadProcessor();
      progress('Encoding combined MP3');
      const files = [];
      for (const filename of staged) files.push(await (await root.getFileHandle(filename)).getFile());
      await ff.createDir('/segments');
      await ff.mount('WORKERFS', { files }, '/segments');
      await ff.writeFile('concat.txt', new TextEncoder().encode(staged.map(n => `file '/segments/${n}'`).join('\n')));
      const output = `${name}.mp3`; staged.push(output);
      await exec(['-y', '-xerror', '-f', 'concat', '-safe', '0', '-i', 'concat.txt', '-map', '0:a:0', '-ar', '44100', '-ac', '2', '-c:a', 'libmp3lame', '-b:a', '128k', '-write_xing', '1', `__opfs__/${output}`]);
      this.ff = null; ff.terminate(); check();
      progress('Saving file');
      const file = await (await root.getFileHandle(output)).getFile();
      if (!file.size) throw new Error('The audio processor produced an empty file.');
      if (saveHandle) {
        writable = await saveHandle.createWritable(); check();
        const reader = file.stream().getReader();
        try {
          while (true) { check(); const { value, done } = await reader.read(); if (done) break; await writable.write(value); }
        } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
        check(); await writable.close(); writable = null;
      } else {
        check();
        // The service worker streams the disk file and deletes it only after
        // the browser has consumed the response, including cancelled downloads.
        const a = document.createElement('a');
        a.href = new URL(`__download__/${output}?filename=${encodeURIComponent(filename)}`, base).href;
        // Content-Disposition in the worker response initiates the download.
        // Setting anchor.download would bypass service-worker interception.
        a.click();
        downloadOwned = output;
      }
      return { bytes: file.size, saved: !!saveHandle };
    } catch (error) {
      throw processingError(error);
    } finally {
      this.ff?.terminate(); this.ff = null;
      if (writable) await writable.abort().catch(() => {});
      if (root) for (const filename of staged) {
        if (filename === downloadOwned) continue;
        for (let attempt = 0; attempt < 8; attempt++) {
          try { await root.removeEntry(filename); break; } catch (error) {
            if (error.name === 'NotFoundError') break;
            await new Promise(resolve => setTimeout(resolve, 40));
          }
        }
      }
      this.controller = null; release();
    }
  }
}
