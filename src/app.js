import { groupSummary, packGroups, OUTPUT_LIMIT } from './groups.js';
import { supportedAudio, moveItem, queueSummary, formatDuration, probeDuration } from './queue.js';
import { announcementDetails } from './filename-parser.js';
import { sharedHebrewMappings, phoneticInput, rulesWithMappings } from './pronunciation.js';
import { SpeechClient } from './tts-client.js';
import { ExportPipeline } from './export-pipeline.js';
import { loadMappings, mergeMappings, serializeMappings, unresolvedPhrases, validateMappings, reconcilePublishedMappings } from './hebrew-mappings.js';
const $ = id => document.getElementById(id);
const queue = $('queue'), player = $('player'), speech = new SpeechClient(), pipeline = new ExportPipeline();
const empty = queue.firstElementChild.cloneNode(true);
const mappingKey = `audio-compilation:${new URL(import.meta.env.BASE_URL, document.baseURI).pathname}:hebrew-mappings:v1`;
let localMappings = Object.create(null), mappingStorageError = null, cancelCorrection = null;
try { localMappings = reconcilePublishedMappings(loadMappings(localStorage, mappingKey), sharedHebrewMappings); } catch (error) { mappingStorageError = error; }
let exportMappingsRequested = new URLSearchParams(location.search).has('export');
function exportSavedMappings() {
  if (!exportMappingsRequested || initializing) return;
  exportMappingsRequested = false;
  const url = new URL(location.href); url.searchParams.delete('export'); history.replaceState(null, '', url);
  const blobURL = URL.createObjectURL(new Blob([serializeMappings(localMappings)], { type: 'application/json' }));
  const a = document.createElement('a'); a.href = blobURL; a.download = 'hebrew-mappings.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(blobURL), 10000);
  notice(mappingStorageError ? 'Exported this tab’s corrections. Previously saved corrections could not be read; stored data has not been overwritten.' : 'Saved Hebrew mappings exported.');
}
function askForEnglish(phrase) {
  return new Promise((resolve, reject) => {
    const dialog = $('hebrew-dialog'), form = $('hebrew-form'), input = $('hebrew-english');
    const sample = $('hebrew-sample'), audio = $('hebrew-sample-audio'), status = $('hebrew-sample-status');
    let sampleVersion = 0, samplePending = false, sampleURL = null;
    const stopSample = () => {
      sampleVersion++;
      if (samplePending) speech.dispose();
      samplePending = false; audio.pause(); audio.removeAttribute('src'); audio.load();
      if (sampleURL) URL.revokeObjectURL(sampleURL);
      sampleURL = null; sample.disabled = false; sample.textContent = 'Play Sample'; status.textContent = '';
    };
    audio.onended = () => { sample.textContent = 'Play Sample'; };
    sample.onclick = async () => {
      if (!audio.paused) { stopSample(); return; }
      let english;
      try { english = validateMappings({ [phrase]: input.value })[phrase]; }
      catch (error) { input.setCustomValidity(error.message); input.reportValidity(); return; }
      stopSample(); const version = sampleVersion;
      samplePending = true; sample.disabled = true; status.textContent = 'Preparing sample';
      try {
        const wav = await speech.generate(phoneticInput(english, rulesWithMappings(localMappings)), message => { if (version === sampleVersion) status.textContent = message; });
        if (version !== sampleVersion) return;
        samplePending = false; sampleURL = URL.createObjectURL(wav); audio.src = sampleURL;
        await audio.play();
        if (version === sampleVersion) { sample.textContent = 'Stop Sample'; status.textContent = ''; }
      } catch (error) {
        if (version === sampleVersion && error?.name !== 'AbortError') status.textContent = `Could not play sample: ${error?.message || String(error)}`;
      } finally { if (version === sampleVersion) { samplePending = false; sample.disabled = false; } }
    };
    $('hebrew-phrase').textContent = phrase; input.value = ''; input.setCustomValidity('');
    const finish = (value, error) => {
      stopSample(); sample.onclick = audio.onended = null;
      form.onsubmit = dialog.oncancel = $('hebrew-cancel').onclick = input.oninput = null;
      cancelCorrection = null; dialog.close();
      if (error) reject(error); else resolve(value);
    };
    cancelCorrection = () => finish(null, new DOMException('Cancelled', 'AbortError'));
    dialog.oncancel = event => { event.preventDefault(); cancelCorrection?.(); };
    $('hebrew-cancel').onclick = () => cancelCorrection?.();
    input.oninput = () => { input.setCustomValidity(''); stopSample(); };
    form.onsubmit = event => {
      event.preventDefault();
      try { finish(validateMappings({ [phrase]: input.value })[phrase]); }
      catch (error) { input.setCustomValidity(error.message); input.reportValidity(); }
    };
    dialog.showModal(); input.focus();
  });
}
async function resolveHebrew(targets) {
  for (const item of targets) {
    item.details = announcementDetails(item.file.name, localMappings);
    while (item.details.unresolved) {
      if (cancelled) throw new DOMException('Cancelled', 'AbortError');
      const phrase = unresolvedPhrases(item.details.text)[0];
      const english = await askForEnglish(phrase);
      localMappings = mergeMappings(localMappings, { [phrase]: english });
      try {
        if (mappingStorageError) throw mappingStorageError;
        localStorage.setItem(mappingKey, serializeMappings(localMappings));
      } catch {
        notice('Correction remembered for this tab only. Browser storage is unavailable.', true);
      }
      for (const queued of items) queued.details = announcementDetails(queued.file.name, localMappings);
      item.details = announcementDetails(item.file.name, localMappings); render();
    }
  }
}

let initializing = !crossOriginIsolated;
let groups = [1];
const selected = new Set();
let items = [], busy = false, cancelled = false, dragged = null, playbackURL = null, playing = null, probeJobs = [], probing = 0;
function notice(message, error = false) { $('notice').textContent = message; $('notice').classList.toggle('error', error); }
function progress(message, value) {
  $('status').textContent = message;
  if (Number.isFinite(value)) { $('progress').max = 1; $('progress').value = value; }
  else $('progress').removeAttribute('value');
}
function stopPlayback() {
  player.pause(); player.removeAttribute('src'); player.load(); player.hidden = true;
  if (playbackURL) URL.revokeObjectURL(playbackURL);
  playbackURL = null; playing = null;
}
function setBusy(value) {
  busy = value; $('processing').hidden = !value;
  $('cancel').disabled = false; render();
}
function button(label, text, action, cls = '') {
  const b = document.createElement('button'); b.type = 'button'; b.className = `icon-button ${cls}`; b.title = label; b.setAttribute('aria-label', label); b.textContent = text; b.disabled = busy; b.onclick = action; return b;
}
function reorder(id, target) { items = moveItem(items, items.findIndex(i => i.id === id), target); render(); }
function render() {
  const focus = document.activeElement?.dataset.focus;
  queue.replaceChildren();
  if (!items.length) queue.append(empty.cloneNode(true));
  items.forEach((item, index) => {
    const row = document.createElement('div'); row.className = 'row'; row.dataset.id = item.id;
    const handle = button(`Move ${item.file.name}. Use up or down arrow keys to reorder.`, '⠿', () => {} , 'handle');
    handle.dataset.focus = `${item.id}-move`; handle.draggable = !busy;
    handle.onkeydown = e => {
      if (busy || !['ArrowUp', 'ArrowDown'].includes(e.key)) return;
      e.preventDefault(); reorder(item.id, Math.max(0, Math.min(items.length - 1, index + (e.key === 'ArrowUp' ? -1 : 1))));
    };
    handle.ondragstart = e => { dragged = item.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', item.id); row.classList.add('dragging'); };
    handle.ondragend = () => { dragged = null; queue.querySelectorAll('.over,.dragging').forEach(el => el.classList.remove('over', 'dragging')); };
    // Touch devices can also move a row using its handle.
    let touchStart;
    handle.onpointerdown = e => { if (e.pointerType !== 'mouse' && !busy) { touchStart = { id: e.pointerId, y: e.clientY }; handle.setPointerCapture(e.pointerId); } };
    handle.onpointerup = e => {
      if (!touchStart || touchStart.id !== e.pointerId) return;
      if (Math.abs(e.clientY - touchStart.y) > 10) {
        const rows = [...queue.children]; const target = rows.findIndex(el => e.clientY < el.getBoundingClientRect().bottom);
        reorder(item.id, target < 0 ? items.length - 1 : target);
      }
      touchStart = null;
    };
    row.ondragover = e => { if (dragged && !busy) { e.preventDefault(); row.classList.add('over'); } };
    row.ondragleave = () => row.classList.remove('over');
    row.ondrop = e => { if (dragged && !busy && !e.dataTransfer.files.length) { e.preventDefault(); e.stopPropagation(); reorder(dragged, index); dragged = null; } };
    const info = document.createElement('div'); info.className = 'row-text';
    const name = document.createElement('div'); name.className = 'filename'; name.textContent = item.file.name;
    const announcement = document.createElement('p'); announcement.className = 'announcement'; announcement.textContent = item.details.text || 'No meaningful title could be extracted.';
    if (item.details.unresolved) { announcement.classList.add('warning'); announcement.textContent += ' · Hebrew pronunciation needs review'; }
    info.append(name, announcement);
    const duration = document.createElement('span'); duration.className = 'duration'; duration.textContent = item.pending ? 'Reading…' : formatDuration(item.duration);
    const play = button(playing === item.id && !player.paused ? 'Pause recording' : 'Play recording', playing === item.id && !player.paused ? 'Ⅱ' : '▷', () => playRecording(item));
    const preview = button('Preview spoken announcement', '♬', () => previewAnnouncement(item));
    preview.disabled ||= !item.details.text;
    const remove = button(`Remove ${item.file.name}`, '×', () => {
      if (playing === item.id) stopPlayback(); items = items.filter(i => i.id !== item.id); selected.delete(item.id); render();
    }, 'remove');
    const select = document.createElement('select'); select.className = 'group-select';
    select.setAttribute('aria-label', `Output for ${item.file.name}`); select.disabled = busy;
    for (const group of groups) { const option = document.createElement('option'); option.value = group; option.textContent = `Output ${group}`; select.append(option); }
    select.value = item.group; select.onchange = () => { item.group = Number(select.value); render(); };
    const check = document.createElement('input'); check.type = 'checkbox'; check.className = 'recording-select'; check.checked = selected.has(item.id); check.disabled = busy;
    check.setAttribute('aria-label', `Select ${item.file.name}`); check.dataset.focus = `${item.id}-select`;
    check.onchange = () => { if (check.checked) selected.add(item.id); else selected.delete(item.id); render(); };
    row.append(check, handle, info, duration, select, play, preview, remove); queue.append(row);
  });
  $('groups').replaceChildren();
  for (const group of groups) {
    const members = items.filter(i => i.group === group), total = groupSummary(members);
    const card = document.createElement('div'); card.className = 'group-card';
    const text = document.createElement('div');
    text.textContent = `Output ${group} · ${total.count} recordings · ${formatDuration(total.estimated)} estimated`;
    const detail = document.createElement('small');
    detail.textContent = total.unknown ? 'Duration pending or unavailable — cannot generate yet' : total.estimated >= OUTPUT_LIMIT ? 'Over the 2-hour budget — move recordings to another output' : `${formatDuration(total.duration)} recordings + title allowance`;
    if (total.unknown || total.estimated >= OUTPUT_LIMIT) card.classList.add('warning');
    text.append(detail); card.append(text);
    if (!members.length && groups.length > 1) card.append(button(`Remove empty output ${group}`, '×', () => { groups = groups.filter(g => g !== group); render(); }));
    $('groups').append(card);
  }
  $('auto-group').disabled = busy || initializing || !items.length || items.some(i => !Number.isFinite(i.duration));
  $('new-group').disabled = busy || initializing;
  $('new-group').textContent = selected.size ? `＋ New output with ${selected.size} selected` : '＋ New output';
  const selectedOutput = $('selected-output').value;
  $('selected-output').replaceChildren();
  for (const group of groups) { const option = document.createElement('option'); option.value = group; option.textContent = `Output ${group}`; $('selected-output').append(option); }
  if (groups.includes(Number(selectedOutput))) $('selected-output').value = selectedOutput;
  $('selected-output').disabled = busy || !selected.size;
  $('move-selected').disabled = busy || !selected.size;
  $('move-selected').textContent = selected.size ? `Move ${selected.size} selected` : 'Move selected';
  const summary = queueSummary(items);
  $('count').textContent = summary.count;
  $('summary').textContent = `${summary.count} recording${summary.count === 1 ? '' : 's'} · ${formatDuration(summary.duration)} total${summary.unknown ? ` · ${summary.unknown} duration${summary.unknown === 1 ? '' : 's'} pending or unavailable` : ''}`;
  $('add').disabled = busy || initializing; $('clear').disabled = busy || !items.length;
  $('merge').disabled = busy || initializing || !crossOriginIsolated || !items.length || items.some(i => i.pending || !Number.isFinite(i.duration)) || groups.some(g => groupSummary(items.filter(i => i.group === g)).estimated >= OUTPUT_LIMIT);
  exportSavedMappings();
  if (focus) [...queue.querySelectorAll('[data-focus]')].find(el => el.dataset.focus === focus)?.focus();
}
async function playRecording(item) {
  if (playing === item.id) {
    if (player.paused) await player.play().catch(e => notice((e?.message || String(e)), true)); else player.pause();
  } else {
    stopPlayback(); playing = item.id; playbackURL = URL.createObjectURL(item.file); player.src = playbackURL; player.hidden = false;
    await player.play().catch(() => notice('This recording cannot be previewed by your browser. Export will validate it with FFmpeg.', true));
  }
  render();
}
player.onpause = player.onplay = player.onended = () => render();
player.onerror = () => { if (player.getAttribute('src')) notice('This audio cannot be played by your browser.', true); };
function pumpMetadata() {
  while (probing < 3 && probeJobs.length) {
    const item = probeJobs.shift();
    if (!items.includes(item)) continue;
    probing++;
    probeDuration(item.file).then(duration => { item.duration = duration; item.pending = false; })
      .finally(() => { probing--; render(); pumpMetadata(); });
  }
}
function addFiles(files) {
  if (busy || initializing) return;
  let rejected = 0;
  for (const file of files) {
    if (!supportedAudio(file) || !file.size) { rejected++; continue; }
    const item = { id: crypto.randomUUID(), file, details: announcementDetails(file.name, localMappings), group: groups[groups.length - 1], duration: null, pending: true };
    items.push(item); probeJobs.push(item);
  }
  notice(rejected ? `${rejected} unsupported or empty file${rejected === 1 ? ' was' : 's were'} skipped.` : '');
  render(); pumpMetadata();
}
$('new-group').onclick = () => { const group = Math.max(...groups) + 1; groups.push(group); items.forEach(i => { if (selected.has(i.id)) i.group = group; }); selected.clear(); render(); };
$('move-selected').onclick = () => { const group = Number($('selected-output').value); items.forEach(i => { if (selected.has(i.id)) i.group = group; }); selected.clear(); render(); };
$('auto-group').onclick = () => {
  try { const assignments = packGroups(items); items.forEach(i => { i.group = assignments.get(i.id); }); groups = [...new Set(items.map(i => i.group))].sort((a,b) => a-b); notice('Grouped with a 30-second title allowance per recording. Review assignments before generating.'); render(); }
  catch (error) { notice(error.message, true); }
};
$('add').onclick = () => $('files').click();
$('files').onchange = e => { addFiles(e.target.files); e.target.value = ''; };
$('clear').onclick = () => { stopPlayback(); items = []; groups = [1]; selected.clear(); probeJobs = []; notice(''); render(); };
queue.ondragover = e => { e.preventDefault(); if (!busy && !dragged) queue.classList.add('dragover'); };
queue.ondragleave = e => { if (!queue.contains(e.relatedTarget)) queue.classList.remove('dragover'); };
queue.ondrop = e => { e.preventDefault(); queue.classList.remove('dragover'); if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files); };
// Prevent navigating away when a file misses the queue.
window.addEventListener('dragover', e => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); });
window.addEventListener('drop', e => { if (e.dataTransfer.files.length) e.preventDefault(); });
async function previewAnnouncement(item) {
  stopPlayback(); cancelled = false; setBusy(true); notice(''); progress('Preparing announcement');
  try {
    await resolveHebrew([item]);
    if (cancelled) throw new DOMException('Cancelled', 'AbortError');
    const wav = await speech.generate(item.details.spoken, progress);
    if (cancelled) return;
    playbackURL = URL.createObjectURL(wav); player.src = playbackURL; player.hidden = false;
    await player.play();
  } catch (e) { notice(e?.name === 'AbortError' ? 'Preview cancelled.' : (e?.message || String(e)), e?.name !== 'AbortError'); }
  finally { speech.dispose(); setBusy(false); }
}
$('cancel').onclick = () => { cancelled = true; $('cancel').disabled = true; progress('Cancelling and cleaning up'); cancelCorrection?.(); speech.dispose(); pipeline.cancel(); };
$('merge').onclick = async () => {
  if (busy || !items.length) return;
  const snapshot = items.map(i => ({ ...i }));
  const outputs = groups.map(group => ({ group, items: snapshot.filter(i => i.group === group) })).filter(o => o.items.length);
  let savePromise;
  // The save picker must be opened synchronously in the click handler.
  if (outputs.length > 1 && window.showDirectoryPicker) savePromise = window.showDirectoryPicker({ mode: 'readwrite' });
  else if (outputs.length === 1 && window.showSaveFilePicker) savePromise = window.showSaveFilePicker({ suggestedName: 'Combined Shiurim.mp3', types: [{ description: 'MP3 audio', accept: { 'audio/mpeg': ['.mp3'] } }] });
  stopPlayback(); cancelled = false; setBusy(true); notice(''); progress('Preparing compilation');
  try {
    const saveHandle = savePromise ? await savePromise : null;
    if (cancelled) throw new DOMException('Cancelled', 'AbortError');
    await resolveHebrew(snapshot);
    if (cancelled) throw new DOMException('Cancelled', 'AbortError');
    for (const item of snapshot) {
      if (!item.file.size) throw new Error(`Empty recording: ${item.file.name}`);
      if (!item.details.text) throw new Error(`No meaningful announcement can be derived from ${item.file.name}.`);

    }
    const intros = [];
    for (let i = 0; i < snapshot.length; i++) {
      progress(`Generating announcements — ${i + 1} of ${snapshot.length}`);
      intros.push(await speech.generate(snapshot[i].details.spoken, (message, value) => progress(message === 'Generating announcement' ? `Generating announcements — ${i + 1} of ${snapshot.length}` : message, value)));
      if (cancelled) throw new DOMException('Cancelled', 'AbortError');
    }
    speech.dispose();
    const introDurations = [];
    for (const intro of intros) {
      const duration = await probeDuration(intro);
      if (!Number.isFinite(duration)) throw new Error('Could not verify spoken introduction duration.');
      introDurations.push(duration);
      if (cancelled) throw new DOMException('Cancelled', 'AbortError');
    }
    for (const output of outputs) {
      const duration = output.items.reduce((sum, item) => sum + item.duration + introDurations[snapshot.indexOf(item)], 0);
      if (duration >= OUTPUT_LIMIT) throw new Error(`Output ${output.group} exceeds two hours with spoken titles. Move a recording to another output.`);
    }
    let completed = 0;
    for (const output of outputs) {
      if (cancelled) throw new DOMException('Cancelled', 'AbortError');
      const filename = outputs.length === 1 ? 'Combined Shiurim.mp3' : `Combined Shiurim ${output.group}.mp3`;
      const handle = saveHandle?.kind === 'directory' ? await saveHandle.getFileHandle(filename, { create: true }) : saveHandle;
      if (cancelled) throw new DOMException('Cancelled', 'AbortError');
      await pipeline.run(output.items, output.items.map(item => intros[snapshot.indexOf(item)]), handle,
        (message, value) => progress(`Output ${output.group} (${completed + 1}/${outputs.length}) · ${message}`, value), filename);
      completed++;
      notice(`${completed} of ${outputs.length} outputs ${saveHandle ? 'saved' : 'sent to browser downloads'}.`);
    }
  } catch (e) { notice(cancelled || e?.name === 'AbortError' ? 'Export cancelled. Your queue is ready to try again.' : `Export failed: ${(e?.message || String(e))}`, !(cancelled || e?.name === 'AbortError')); }
  finally { speech.dispose(); setBusy(false); }
};
window.addEventListener('pagehide', () => { cancelCorrection?.(); speech.dispose(); pipeline.cancel(); stopPlayback(); });
render();
if (mappingStorageError) notice('Saved Hebrew corrections could not be read. Stored data has not been overwritten.', true);
if (initializing) notice('Preparing local audio tools. The page may reload once before files can be added.');
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register(new URL('sw.js', new URL(import.meta.env.BASE_URL, document.baseURI))).then(registration => {
    if (!initializing) return;
    const reload = () => {
      if (!sessionStorage.getItem('isolation-reload')) {
        sessionStorage.setItem('isolation-reload', '1'); location.reload();
      } else {
        initializing = false;
        notice('Audio isolation could not be enabled. Reload the page or try a current desktop browser.', true); render();
      }
    };
    if (navigator.serviceWorker.controller) reload();
    else navigator.serviceWorker.addEventListener('controllerchange', reload, { once: true });
    const installing = registration.installing;
    installing?.addEventListener('statechange', () => {
      if (installing.state === 'redundant' && !navigator.serviceWorker.controller) {
        initializing = false; notice('Local audio tools could not be cached. Reload while online to try again.', true); render();
      }
    });
  }).catch(() => {
    initializing = false; notice('Offline caching is unavailable in this browser.', !crossOriginIsolated); render();
  });
} else {
  initializing = false;
  if (!crossOriginIsolated) notice('This browser cannot enable local audio processing. Try a current desktop browser.', true);
  render();
}
