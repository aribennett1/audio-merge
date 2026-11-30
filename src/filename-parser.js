import { normalizePronunciation, containsHebrew, phoneticInput, rulesWithMappings } from './pronunciation.js';
import { stripRecordingDates } from './recording-dates.js';
export function parseFilename(filename) {
  let text = filename.normalize('NFC').replace(/\.(mp3|wav|m4a|aac|ogg|flac|3gp)$/i, '');
  text = text.replace(/^(?:download(?:ed)?[ _-]+|y2mate[._ -]+(?:com[ _-]+)?)/i, '')
    .replace(/(?:[ _-]+(?:download(?:ed)?|\d{2,3}kbps))$/i, '');
  text = stripRecordingDates(text)
    .replace(/\(\s*\)|\[\s*\]/g, '').replace(/_/g, ' ').replace(/\s+/g, ' ')
    .replace(/\s*[–—]\s*/g, ' - ').replace(/\s+-\s*|-\s+/g, ' - ').replace(/(?:\s+-){2,}\s+/g, ' - ').replace(/^[\s-]+|[\s-]+$/g, '').trim();
  const pieces = text.split(/\s+-\s+/).map(s => s.trim()).filter(Boolean);
  // A speaker prefix is recognized only at the start of a separated component.
  const index = pieces.findIndex(p => /^(?:Rabbi\s+|R['’]\s*)[\p{L}]/iu.test(p)
    || (pieces.length > 1 && /^(?:HaRav|Rav)\s+(?:[\p{Lu}][\p{L}'’.-]*\s*){1,3}$/u.test(p)));
  let speaker = null;
  if (index >= 0) speaker = pieces.splice(index, 1)[0].replace(/^(?:R['’]\s*|HaRav\s+|Rav\s+)/iu, 'Rabbi ');
  return { speaker, title: pieces.join('. ') };
}
const small = ['Zero','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Eleven','Twelve','Thirteen','Fourteen','Fifteen','Sixteen','Seventeen','Eighteen','Nineteen'];
function numberWords(n) {
  if (n < 20) return small[n];
  if (n < 100) return ['','','Twenty','Thirty','Forty','Fifty','Sixty','Seventy','Eighty','Ninety'][Math.floor(n / 10)] + (n % 10 ? ' ' + small[n % 10] : '');
  return String(n);
}
export function formatAnnouncement({ speaker, title }) {
  const sentence = s => s.replace(/[.\s]+$/g, '') + '.';
  return [speaker, title].filter(Boolean).map(sentence).join(' ')
    .replace(/\bPart\s+(\d{1,2})\b/gi, (_, n) => `Part ${numberWords(Number(n))}`);
}
export function filenameToAnnouncement(filename, mappings = {}) {
  return normalizePronunciation(formatAnnouncement(parseFilename(filename)), rulesWithMappings(mappings));
}
export function announcementDetails(filename, mappings = {}) {
  const text = filenameToAnnouncement(filename, mappings);
  return { text, spoken: phoneticInput(text, rulesWithMappings(mappings)), unresolved: containsHebrew(text) };
}
