# Audio Compilation Builder

A private, browser-only utility that combines audio recordings into **Combined
Shiurim.mp3**, with a spoken filename-derived announcement before each recording.
Built with vanilla JavaScript, Kokoro.js and the patched FFmpeg WASM runtime from
[Sync Audio Video](https://github.com/aribennett1/sync-audio-video).

## Run

Requires Node 22 and npm. Download static speech assets once, then build:

```sh
npm ci
npm run assets
npm run dev
```

Open the localhost URL printed by Vite. Use `npm run build` and `npm run preview`
to test the deployed bundle. The asset download is about 400 MiB for both model
backends, tokenizers and three review voices, plus about 32 MiB ONNX runtime and
31 MiB FFmpeg. Production includes no CDN scripts or external inference requests.
The browser downloads only the model precision it actually needs.

## Use

1. Add or drop MP3, WAV, M4A, AAC, OGG, FLAC or 3GP files directly into the queue.
2. Drag the handles to rearrange, or focus a handle and use Up/Down. Touch handles
   support dragging vertically. Playback and spoken announcement previews are
   available per row.
3. Select several recordings with the checkboxes, then use **New output** or **Move selected** to group them at once. You can also assign recordings using each row’s output selector. Within each output, recordings follow their visible queue order.
4. **Auto-group under 2 hours** packs recordings efficiently using a best-fit heuristic (not a mathematical guarantee of the fewest groups). Each output card shows source time and estimated total with a 30-second allowance per spoken title. Unknown durations and outputs at or above the budget block generation.
5. Click **Generate outputs**. For multiple outputs, choose a destination folder where supported; one output uses the save-file picker. Otherwise the service worker streams separate browser downloads (allow multiple downloads if prompted). All titles are synthesized sequentially and their actual durations checked before encoding. An output reaching two hours fails explicitly so you can adjust its group. Completed files remain saved if a later output is cancelled or fails; all queue assignments are preserved.

The source files stay untouched. Output is 44.1 kHz stereo MP3 at 128 kbps, with
one final lossy encoding pass and no trimming, volume changes or artificial gaps.
The queue and speech previews stay in memory for the current tab session. Closing
or reloading the page clears the queue; local audio files are never cached.

## Browser and disk requirements

Use a current desktop Chromium browser for the native streaming save picker.
OPFS and cross-origin isolation are required for export. The bundled service
worker enables isolation on GitHub Pages; the first visit may reload once.
Firefox and Safari behavior needs acceptance testing; this project does not
claim all browser versions support large exports. Browser playback may reject a
codec that FFmpeg can still export. An unavailable duration is displayed explicitly.

Use a regular browser window for large compilations. Private browsing can impose
smaller storage limits than the quota estimate suggests; actual write failures are
reported and temporary files are cleaned up.

Original recordings are mounted with WORKERFS. Lossless FLAC intermediates and
final MP3 go directly to OPFS. Storage preflight budgets up to 635 MB per hour
plus final output; FLAC usually needs less. Intermediate files are removed after
success, failure or cancellation. Browser-download output is removed when its
service-worker stream finishes or is cancelled. A crashed tab can leave orphaned OPFS data;
clear this site's browser storage if needed. Independent tabs use unique paths.
No multi-hour PCM arrays or large in-memory outputs are accumulated. FFmpeg
workers are recycled per recording to release allocations retained by repeated
native processing calls.

The small site shell caches on first visit. Speech/media runtimes and models
load lazily and cache on first use. After a successful online generation/export, repeat processing can work
offline unless the browser evicts required assets. GPU and WASM use different
weights; switching backend offline requires that backend to have been cached.

## Pronunciation

`src/filename-parser.js` separates parsing and formatting. `src/pronunciation.js`
contains a single-pass Unicode-aware dictionary, with longer phrases first and
optional phonetic fields. Add a correction there, update its regression tests,
and increment `PRONUNCIATION_VERSION` in `src/tts-config.js`.

Known Hebrew phrases are transliterated automatically. When an unfamiliar Hebrew
phrase is needed for a preview or export, the app asks how it should be spoken.
Type an English translation or transliteration, use **Play Sample** to hear Adam,
and choose **Remember and Continue**. Sampling does not save the entry. Editing
or closing the prompt stops the sample. Corrections are saved in this browser and
reused in other filenames; cancelling preserves the queue. If browser storage is
unavailable, the correction works only for the current tab session.

### Manually publish learned Hebrew mappings

There is no export button in the normal interface. After processing your files,
open the app with `?export`, for example:

https://aribennett1.github.io/audio-merge/?export

It downloads `hebrew-mappings.json` and removes the query flag so reloading does
not repeatedly download it. Use the same browser/site where you learned the
phrases. JSON contains the prompted Hebrew phrases and their English readings,
without audio or other file metadata. For example:

```json
{
  "אור החיים": "Ohr HaChaim",
  "תורה": "Torah"
}
```

From this checkout, run:

```sh
npm run import:hebrew -- ~/Downloads/hebrew-mappings.json
git diff -- src/hebrew-mappings.json
```

Or run `npm run import:hebrew` without an argument, drag the JSON file into the
terminal prompt, and press Enter. The importer validates and merges it into
`src/hebrew-mappings.json`, preserving unrelated entries and updating matching
keys. Invalid input leaves the dictionary unchanged. It accepts up to 1 MiB /
1,000 entries and writes atomically. Reimporting unchanged data makes no changes.
It uses JSON data only; it does not execute the file or access GitHub.

Review the diff, run `npm test`, then commit and push when ready. The existing
Pages workflow publishes those mappings for everyone. The script never commits
or pushes. Published entries take precedence over older local readings; exports
still include only phrases learned in that browser, using their current published
readings where applicable. Sharing the JSON in this public repository publishes
those phrases and readings. No GitHub credentials are needed in the web app.

Adam at speed 1 was selected by the user after listening review on November 28, 2026. Open `voice-review.html` to generate and
compare Michael, Adam and Heart against the supplied filename/terminology corpus.
Human listening must approve names, rhythm and Yeshivish pronunciation. Successful
synthesis alone is not acceptance. There is no voice picker in the main app.

## Tests

```sh
npm test
npm run build
npm run preview -- --port 4173
# In another terminal (local Chrome + native ffmpeg/ffprobe for test fixtures only):
npm run test:browser
```

The browser test exercises real model inference, playable WAV preview, mixed MP3
and M4A, reordered export, source-tone order in the decoded final MP3, output
properties, cancellation, offline export, network privacy and OPFS cleanup.
Native ffmpeg is only a QA fixture generator/analyzer, never an app dependency.
See [source review](docs/RESEARCH.md) and [validation](docs/VALIDATION.md).

## GitHub Pages

`.github/workflows/deploy.yml` installs pinned packages, tests, provisions the
fixed model revision, builds and deploys on pushes to main. Enable **Settings →
Pages → Source: GitHub Actions**. Asset paths are relative, including the workers,
so `/audio-merge/` works. Model binaries are downloaded during builds and excluded
from Git; total deployment is under the 1 GB Pages site limit. Do not commit model
weights. Their individual sizes exceed GitHub's ordinary file limits.

`npm run assets` uses revision `1939ad2a8e416c0acfeecc08a694d14ef25f2231`.
Kokoro.js 1.2.1 hardcodes an external voice URL; `vite.config.js` contains a guarded
transform that redirects it locally and fails builds if that assumption changes.

## Third-party notices

See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). FFmpeg contains GPL/LGPL
components; preserve attribution and corresponding source obligations when
redistributing. Kokoro model weights and package use Apache-2.0. The embedded
phonemizer includes eSpeak NG components under their own licenses. Textusound's
app code is CC0; no dependency license is superseded by that dedication.
