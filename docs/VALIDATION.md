# Validation record

Validated November 28, 2026 on Apple M4 / 16 GiB RAM / macOS 15.6.1 / Chrome
158.0.8127.37. Model inference uses q8 WASM with one thread unless noted.

## Checks passed

- 17 Node tests: all six PRD filename fixtures, the exact reported Fischel
  Schachter filename, date/calendar validation, preservation of parts/daf/duration,
  Unicode/Hebrew handling, nonrecursive semantic/phonetic substitutions, queue
  order/totals, cache identity, export sequence and actionable quota errors.
- Production build, guarded same-origin voice URL transform and relative assets.
  The small UI shell is precached; both runtimes load lazily. Offline export and
  cold reopen pass after their first online use.
- Dependency audit: zero findings after pinned Vite, Playwright and sharp updates.
- Plain static-host first visit: service worker enables isolation before files
  can be added; exactly one setup reload, and no reload after queue insertion.
- Real Kokoro WAV generation and playback. The selected Adam preview is 2.825 s.
- Real MP3 + M4A export: stereo, 44.1 kHz, 128 kbps, 10.345556 s final duration.
  Analysis of decoded source tones confirms reordered 880 Hz then 440 Hz inputs
  at approximately 2.6 s and 8.1 s, each preceded by its own introduction.
- Actual HTML drag reordering, keyboard reordering and unsupported-drop reporting.
- Preview audio reused during export, cancellation preserves queue, retry succeeds,
  corrupt input fails explicitly and temporary OPFS data is removed.
- Real GitHub Pages project-path export, offline export and offline cold reopen.
  Network traces show only same-origin GETs, zero external requests/page errors.
- Byte-exact 32 MiB service-worker download and cleanup. The native-save branch
  also passes with a local OPFS writable test double and transient user activation.
- Injected FFmpeg worker crash rejects pending work instead of hanging.

The exact filename
`R' Fischel Schachter - Parshas Vayishlach- Ohr HaChaim - White Friday - 11-26-26`
is tested with and without an extension. A real browser verifies that Kokoro gets
`Rabbi Fischel Schachter. Parshas Vayishlach. Ohr HaChaim. White Friday.` with voice
`am_adam`, and produces playable audio. The date is absent from the speech input.

Reports: [Adam browser](results/browser-adam.json),
[GitHub Pages](results/github-pages.json). An earlier Michael baseline is retained
in results/browser-wasm.json.

## Duration and storage stress tests

Inputs are **synthetic repeated Kokoro speech**, encoded as stereo MP3 at 44.1 kHz.
These test long-duration processing, storage, memory, download completeness and
cleanup. They do not establish natural-shiur pronunciation or every-browser
capacity. Timings are observations on a local server with some concurrent QA;
they are not isolated performance or remote-download guarantees.

| Recordings / source duration | Export time | Peak temporary OPFS | MP3 bytes | Peak aggregate browser RSS |
| --- | ---: | ---: | ---: | ---: |
| 3 / 30 minutes | 31.293 s | 73,287,494 B | 28,898,995 B | 1,131,036,672 B |
| 10 / 5 hours | 176.526 s | 753,387,862 B | 288,327,515 B | 1,195,278,336 B |
| 25 / 15 hours | 453.985 s | 2,270,644,155 B | 864,861,666 B | 1,169,178,624 B |

The 15-hour run used a fresh **regular** browser profile with disk-backed storage.
The smaller runs used private test contexts. All three use Adam and recycle
FFmpeg workers per recording. Final durations are 1,806.125011 s, 18,020.400045 s,
and 54,053.775102 s, including introductions. All downloads completed, OPFS was
cleaned, and external request counts were zero.

RSS sums owned browser processes and can count shared pages more than once.
Two-second sampling may miss peaks. OPFS figures exclude static website/model
caches. Main-page heap samples exclude both runtime workers and are not total
browser memory. Full reports: [small](results/synthetic-small.json),
[typical](results/synthetic-typical.json), [large](results/synthetic-large.json).

Approximate large-run stages (two-second sampling): model download/initialization
8 s, announcements 96 s, lossless staging 96 s, final MP3 encode 252 s, save 2 s.
Model load includes local static fetches; it is not an isolated inference-session
initialization measurement. Pinned weight sizes are 92,361,116 B for q8 and
325,532,232 B for fp32. Adam's voice is 522,240 B; tokenizer/config files total
3,654 B. Speech and FFmpeg runtimes are additional static assets.

Private contexts hit a real `QuotaExceededError` during large stress runs despite
apparently sufficient estimated quota and 441 GiB system free disk. Actual writes
are checked and failures are surfaced with cleanup. A quota estimate is only a
preflight hint. Large compilations should use regular browsing windows.
[Chrome documents different private-session storage limits](https://developer.chrome.com/docs/workbox/understanding-storage-quota).

## Voice and remaining acceptance

The user selected **Adam** after listening review on November 28, 2026. Twenty-four
real WAV samples across Michael, Adam and Heart are available in
public/review-samples and at voice-review.html. No unlistened phonetic respellings
are labeled validated. Detailed acceptance of every name and Torah term remains
open to corrections.

Headless WebGPU stalled on this setup. The 90-second watchdog terminated its
worker and WASM completed real synthesis/export; WASM selection persists for
subsequent workers in that session. Acceleration speed is not established.

Remaining checks: representative natural shiur workloads, Firefox/Safari,
operational hardware WebGPU and deliberate GPU inference failure, physical MP3
player listening, and OS-level native save-dialog cancellation. The writable-handle
test double does not automate a native OS dialog. No claims are made for these
untested configurations.

## Hebrew corrections — November 30, 2026

The expanded Node suite has 23 passing tests. New coverage includes local phrase
resolution, Unicode boundaries, explicit readings without recursive substitutions,
shared-dictionary validation, storage round trips, invalid JSON/schema rejection,
atomic/idempotent terminal imports and published corrections superseding older
local readings. `npm run import:hebrew -- /path/file.json` accepts paths with spaces
and modifies only `src/hebrew-mappings.json`; it performs no Git or network writes.

The correction prompt uses Adam for phrase samples, retains the model between
attempts, and stops obsolete playback/inference on editing or closing. Samples
are not saved until Remember and Continue. The hidden `?export` action exports
locally learned phrases only and removes its own flag to avoid repeated downloads.
No permanent export button or credentials were added.

Real browser QA passed for the complete Hebrew workflow: invalid replacement
rejection, playable Adam samples without saving, editing/closing stops sample
playback, cancel preserves the queue, saved phrases are reused across recordings
and reloads, the resulting MP3 is playable, and `?export` downloads the expected
JSON offline without adding a normal export button or making external requests.
The terminal's drag-in path prompt was also exercised with an escaped-space path.

The offline regression additionally checks that JavaScript and styles have loaded
before calling a cold reopen successful. Static cache lookups ignore `Vary` for
public same-origin assets so `Vary: Origin` on static hosts cannot prevent reuse
between preload and module/style requests.
