# Audio Compilation Builder

Vanilla JavaScript + Vite; no UI framework. Read README.md and docs/RESEARCH.md.

- Keep audio, filenames and announcement text local. Only same-origin static GETs.
- Never replace export synthesis with browser speechSynthesis.
- Keep filename parsing, formatting and dictionary normalization separately testable.
- Never load full recordings into arrays or MEMFS. Use WORKERFS and patched OPFS.
- Snapshot visible queue order, complete sequential TTS, release its worker, then FFmpeg.
- Every recording must have an announcement. Fail explicitly; never silently skip.
- Keep source repositories read-only; provenance is in docs/RESEARCH.md.
- Request a save destination before the first await in a click handler.
- Cancellation must terminate workers, clean owned OPFS paths and preserve queue.
- Default voice remains provisional until human listening review is recorded.
- Tests: npm test, npm run build, served production browser QA when changing pipeline.
- Assets: npm run assets. Do not commit model weights, dist or node_modules.
