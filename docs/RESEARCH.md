# Source review and implementation decisions

Existing repositories were inspected read-only for the implementation and validation.
No reference repository was modified.

| Reference | Reviewed | Reused or adapted |
| --- | --- | --- |
| Sync Audio Video, local `../sync-audio-video`, a54cf265 | README, index.html, FFmpeg assets, PATCHES.md, OPFS patch script, service worker | Exact patched FFmpeg 0.12.6 core and 0.12.10 wrapper; WORKERFS File mounting, sync OPFS output handles, streaming save, worker termination. |
| Advanced Media Player, local `../Video Player`, 2add6093 | README, app.js, queue-sessions.js, position-store.js, offline worker and tests | Native metadata probing and cleanup, authoritative insertion order, splice-based reordering, object URL ownership. Persistence inspected; this utility intentionally keeps a session queue, without adding the player's saved-session UI. |
| Video Cut Marker, local `../video-cut-marker`, cb9fdc88 | README, docs/IMPLEMENTATION.md, styles.css, app.js, core tests and browser integration test | Dark utility palette, green primary actions, compact responsive controls, native JS modules and Node test runner. No waveform or video editing code. |
| Agent Board, public `aribennett1/agent-board`, 083dbba8 | README, ui/src/sounds.ts, ui/test/sounds.test.tsx | Serial speech, centralized voice settings, explicit stop/cleanup. It uses browser speechSynthesis for alerts, unsuitable for export. Local `../action-board` is a different repository (`zedatrix/action-board`); requested source was cloned read-only to /tmp. No agent names or notification code included. |
| Textusound, `mmacy/textusound`, 20a6a5e6 | AGENTS.md, README, package, Vite config, worker, audio/save/chunk/storage modules | Dedicated module worker, WebGPU fp32 / WASM q8 fallback, transferable WAV, same-origin ORT WASM, relative base, save picker before first await. App code CC0; implementation here is adapted to short sequential filenames. |
| Official Kokoro.js | README, package version 1.2.1, src/kokoro.js, voices.js, phonemize.js, installed package declarations | Verified generate(), RawAudio.toBlob(), model.dispose(), precision recommendations and voice resolution. Package does not export setVoiceDataUrl; guarded Vite transform redirects its hardcoded voice URL to the pinned same-origin directory. |
| HeadTTS | README, dictionary and phonemizer implementation | English CMU/rule-based phonemization and other language dictionaries do not solve ambiguous unvocalized Hebrew. No extra runtime dependency justified. Known phrase dictionary plus explicit unresolved detection used. |

External references: [Kokoro.js](https://github.com/hexgrad/kokoro/tree/main/kokoro.js),
[Textusound](https://github.com/mmacy/textusound), [HeadTTS](https://github.com/met4citizen/HeadTTS).
StreamingKokoroJS was optional; existing sources provided the required examples.

## Disk-backed export

Each introduction and source is mounted individually using WORKERFS and normalized
to 44.1 kHz stereo 16-bit FLAC. The patched core writes each FLAC directly to OPFS.
The application remounts the resulting disk File snapshots, passes a generated
concat manifest to FFmpeg, and performs one final 128 kbps libmp3lame encoding pass
straight to OPFS. No full source arrayBuffers, decoded recordings, or large
MEMFS output. FFmpeg workers are recycled after each recording and again before
the final encode, bounding native allocations retained across repeated exec calls. JavaScript keeps only short introductions and file references.
The native save picker receives streamed chunks. Browser downloads use a
service-worker response backed by an OPFS file stream; the service worker deletes
that output only after the response has been consumed or cancelled. This avoids
invalidating a large download by deleting its backing file too early.

Temporary disk use can approach 635 MB per source hour plus final MP3 (FLAC
compression varies). Storage preflight uses the PCM upper bound. This trades
storage and normalization time for bounded memory and a single lossy pass.

This is more conservative than joining independently encoded MP3 segments, which
would introduce per-segment encoder padding. No trims, fades, artificial gaps,
normalization, or source modifications are applied.

## Assets and privacy

Model revision: `1939ad2a8e416c0acfeecc08a694d14ef25f2231`.
Both fp32 and q8 are provisioned by deployment, not committed (fp32 exceeds
GitHub's ordinary per-file limit). Voice assets and tokenizers share that revision.
Only requested backend weights load during use. Transformers remote model
resolution is disabled; Vite patches voice URL and CSP limits connection origins.
Service worker adds isolation headers on Pages and caches same-origin static
resources. The small production shell is precached; speech/media runtimes and models
load lazily and cache on first use. Browser eviction or insufficient quota can prevent offline operation.

## Pronunciation acceptance

`am_adam` at speed 1 was selected by the user after listening review on 2026-11-28. Semantic Ashkenazi substitutions and known
Hebrew phrases are deterministic. No guessed phonetic name overrides are shipped.
Open `voice-review.html` to generate the full corpus with Michael, Adam and Heart.
Human listening and selection are required before calling pronunciation accepted.
Unknown Hebrew is preserved and flagged. As requested on 2026-11-30, preview and
export now ask for an English reading of each unresolved phrase, with a local
Adam sample button. Readings are remembered in browser storage. The hidden
`?export` action downloads a plain JSON mapping; a Node utility validates and
merges it into the shared data dictionary, with manual commit/push only. No repo
credentials, backend or remote writes were added. Cancel stops the job and keeps
the queue. This is a deliberate exception to the original no-manual-title-entry
rule, limited to unresolved Hebrew phrases.
