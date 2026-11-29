# Reproduce benchmarks

Use Node 22, local Chrome and native ffmpeg/ffprobe. Build, then serve the production
bundle on localhost:4173. Native FFmpeg is used only for test fixture generation
and output analysis, never by the application.

```sh
npm run assets
npm run build
npm run preview -- --port 4173
node scripts/benchmark.mjs /absolute/source1.mp3 /absolute/source2.m4a
```

The harness uses a fresh isolated regular browser profile (not an incognito
context, which can have restricted or memory-backed temporary storage), exercises the actual UI and local
WASM synthesis, and measures observed stage transitions, peak temporary OPFS file
bytes, main-page JS heap, final duration and size, elapsed time, browser version,
and external requests. Main-page JS heap excludes model and FFmpeg worker heaps;
it must not be reported as total browser peak memory. Stages are sampled every
two seconds, so short steps can be missed.

`BENCHMARK_OUTPUT` changes the report/output directory. `BENCHMARK_URL` supports a
GitHub Pages URL for the same tests. `CHROME_PATH` selects another Chromium binary.
It uses a fresh profile and does not discover or upload any personal files.

Run the three PRD workloads with representative real speech recordings: 3 files /
30 minutes, 10 / 5 hours and 25 / 15 hours. Record hardware and OS alongside reports.

For **synthetic stress testing**, repeat an existing speech sample:

```sh
node scripts/create-benchmark-fixtures.mjs /absolute/speech.wav small /tmp/small
node scripts/benchmark.mjs /tmp/small/*.mp3
```

`typical` and `large` generate the other two workload sizes. The fixture creator
loops the same speech sample and duplicates its encoded content, so results must
be labeled synthetic repeated speech. They test decoder/encoder duration, storage,
download completeness and cleanup, and are not human pronunciation or natural
shiur acceptance tests. Avoid silence as a storage/memory validation fixture.

Private contexts hit an actual sync-handle QuotaExceededError during the 15-hour
stress case despite a sufficient reported estimate and hundreds of GiB of system
free disk. Treat quota estimates as a preflight hint, not a write guarantee.
[Chrome documents different private-session storage limits](https://developer.chrome.com/docs/workbox/understanding-storage-quota).
