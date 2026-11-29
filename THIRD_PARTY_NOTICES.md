# Third-party notices and source references

This project does not relicense its dependencies. Preserve all upstream notices
when redistributing the application or its static runtime assets.

- **Kokoro.js 1.2.1 / Kokoro-82M weights** — Apache-2.0.
  https://github.com/hexgrad/kokoro and
  https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/tree/1939ad2a8e416c0acfeecc08a694d14ef25f2231
- **Transformers.js 3.5.1** — Apache-2.0.
  https://github.com/huggingface/transformers.js/tree/3.5.1
- **ONNX Runtime** — MIT; resolved version and distribution are in package-lock.json.
  https://github.com/microsoft/onnxruntime
- **phonemizer / embedded eSpeak NG** — retain the package's bundled copyright and
  licensing. Phonemizer is Apache-2.0; eSpeak NG is GPL-3.0-or-later.
  https://github.com/xenova/phonemizer.js and https://github.com/espeak-ng/espeak-ng
- **FFmpeg WASM wrapper 0.12.10** — MIT; **FFmpeg core 0.12.6** contains GPL/LGPL
  components, including libmp3lame. Core source and build recipes:
  https://github.com/ffmpegwasm/ffmpeg.wasm/tree/v0.12.6
  and https://github.com/ffmpegwasm/ffmpeg.wasm/tree/v0.12.10
  FFmpeg upstream: https://ffmpeg.org/legal.html
  The exact runtime binaries and OPFS patches were copied from
  https://github.com/aribennett1/sync-audio-video/tree/a54cf2659321ef5be3c84588b25924ebe9720e12/vendor/ffmpeg
  The patches are included as scripts/patch-ffmpeg-opfs.cjs and
  scripts/patch-ffmpeg-errors.cjs, with public/ffmpeg/PATCHES.md.
  Supply corresponding upstream source/build recipes and these modifications
  under the applicable licenses with redistributed GPL binaries.
- **Textusound** — application code CC0-1.0. Worker/backend/save architecture
  informed this implementation. https://github.com/mmacy/textusound/tree/20a6a5e688b235743b4097112790178928ded395
- **Sync Audio Video / Advanced Media Player** — upstream READMEs permit personal
  and commercial use/modification. Paths, revisions and reused code are recorded
  in docs/RESEARCH.md.
- **Vite** — MIT. **Playwright** — Apache-2.0. Development and testing only.

The full dependency graph with exact versions and integrity hashes is retained in
package-lock.json. Node-only sharp is overridden to a patched version; it is not
included in the browser bundle. Model weights are provisioned at build time.
