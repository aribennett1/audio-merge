# Validation record

This file distinguishes verified checks from acceptance work still pending.

## Automated checks

- Node regression suite: 15 tests passing, including all six PRD filename
  examples, semantic Torah corpus, Unicode phrase precedence/nonrecursive
  substitution, Hebrew unknown preservation, number/date cleanup, queue movement,
  source duration totals, cache keys and export ordering.
- Vite production build: passes, including guarded local voice URL transform and
  worker/ONNX WASM bundling. Model assets provisioned at a fixed revision.
- npm dependency audit after Vite, Playwright and sharp updates: zero findings.
- Desktop queue layout inspected from a real Chrome production-build screenshot.

The exact reported filename `R' Fischel Schachter - Parshas Vayishlach- Ohr HaChaim - White Friday - 11-26-26` is now tested both with and without an extension. A real browser check verifies that the worker receives `Rabbi Fischel Schachter. Parshas Vayishlach. Ohr HaChaim. White Friday.` with voice `am_adam`, and produces playable audio. Short years, slash/compact dates and written dates are covered
by regression tests, including leap-year validation and number preservation.

## Real production-build browser integration

Chrome 158.0.8127.37, macOS 15.6.1, arm64. Selected-voice result: results/browser-adam.json; earlier Michael baseline: results/browser-wasm.json.

- Actual local q8 WASM Kokoro synthesis produces playable WAV (2.825 seconds for
  the Adam preview). Preview audio is reused during export.
- Mixed MP3 and M4A inputs export as 44.1 kHz stereo 128 kbps MP3. Final duration
  10.345556 seconds for four seconds of source and both introductions.
- Decoded final output contains the reordered 880 Hz fixture at 2.6 seconds and
  440 Hz fixture at 8.1 seconds (half-second analysis windows). Both follow speech.
- Keyboard and real HTML drag reordering pass; unsupported drops are reported.
- Cancellation preserves both queue entries, retry succeeds, OPFS is cleaned.
- A second export completes offline; the production shell reopens offline.
- A corrupt MP3 fails explicitly, preserves its queue row and removes intermediates.
- Network trace: all same-origin GETs, zero external requests, zero page errors.
- A plain static-host test verifies cross-origin isolation is established before
  files can be added, with exactly one setup reload and no lost queue.
- An injected FFmpeg worker crash rejects outstanding work instead of hanging.
- Byte-exact 32 MiB service-worker streaming download passes and deletes OPFS output.
- Real advertised WebGPU stalled on this headless setup. The 90-second watchdog
  terminated its worker, then WASM completed synthesis/export with no external
  requests. Acceleration speed is not established. WASM selection is retained for
  later workers in that session to avoid repeated GPU stalls.

## Synthetic duration stress tests

The small 3-file / 30-minute repeated-speech test passed: 40.183 seconds total,
71,194,739 peak OPFS bytes (two-second sampling), final MP3 28,904,429 bytes and
1,806.450023 seconds. Main-page JS heap sample was about 4.1 MB; it excludes both
runtime workers and must not be described as total browser memory. See
results/synthetic-small.json. The run overlapped other browser QA, so its elapsed
time is not an isolated performance measurement. These results do not constitute
natural shiur or pronunciation acceptance. The 10-file / 5-hour synthetic speech test passed in 158.412 seconds on Apple M4,
16 GiB RAM, Chrome 158. Peak sampled OPFS: 752,091,847 bytes. Output:
288,346,323 bytes, 18,021.575057 seconds. Peak aggregate browser-process RSS was
1,428,766,720 bytes; shared pages can be counted more than once, and two-second
sampling can miss peaks. See results/synthetic-typical.json. Both this and the
small stress case have zero external requests and complete streamed downloads.

## Required acceptance matrix

| Workload | Recordings | Source duration | Status |
| --- | ---: | ---: | --- |
| Small | 3 | 30 minutes | Pending |
| Typical | 10 | 5 hours | Pending |
| Large | 25 | 15 hours | Pending |

Collect model download bytes, initialization and generation times, normalization
and final encoding times, total export time, JS/WASM memory where measurable,
OPFS high-water bytes and final output size. Include hardware, OS and browser.
These are targets, not supported-capacity claims. Test speech/music sources;
silence compresses too well to substantiate realistic storage and memory claims.

## Human listening

24 real WAV samples generated with WASM q8 across Michael, Adam and Heart are
stored in public/review-samples and ready for direct playback in voice-review.html.
The full supplied names/terminology corpus is represented. No human acceptance
has been inferred from successful generation.

User selected Adam after listening review on 2026-11-28. Detailed acceptance of
all four rabbinic names and the Torah terminology corpus remains open.
No unlistened phonetic respellings are labeled validated.

Native save branch verified with a local OPFS writable test double, including
transient user activation at picker invocation, output probing and cleanup. This
does not automate an OS-level save dialog.

## Other browser checks

Pending: WebGPU and deliberate WebGPU inference failure, Firefox/Safari OPFS behavior, OS save-picker cancellation,
quota exhaustion, GitHub Pages project-subpath behavior.
