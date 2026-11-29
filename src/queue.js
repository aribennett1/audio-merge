export const supportedAudio = file => /\.(mp3|wav|m4a|aac|ogg|flac|3gp)$/i.test(file.name);
export function moveItem(items, from, to) {
  const result = [...items];
  if (from < 0 || to < 0 || from >= result.length || to >= result.length) return result;
  result.splice(to, 0, result.splice(from, 1)[0]);
  return result;
}
export function queueSummary(items) {
  return { count: items.length, duration: items.reduce((s, i) => s + (Number.isFinite(i.duration) ? i.duration : 0), 0), unknown: items.filter(i => !Number.isFinite(i.duration)).length };
}
export function formatDuration(seconds) {
  if (!Number.isFinite(seconds)) return 'Unknown duration';
  const n = Math.floor(seconds), h = Math.floor(n / 3600), m = Math.floor(n / 60) % 60, s = n % 60;
  return (h ? `${h}:${String(m).padStart(2, '0')}` : String(m)) + ':' + String(s).padStart(2, '0');
}
export function probeDuration(file) {
  return new Promise(resolve => {
    const audio = document.createElement('audio'), url = URL.createObjectURL(file);
    const finish = value => {
      clearTimeout(timer); audio.onloadedmetadata = audio.onerror = null;
      audio.removeAttribute('src'); audio.load(); URL.revokeObjectURL(url); resolve(value);
    };
    const timer = setTimeout(() => finish(null), 15000);
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => finish(Number.isFinite(audio.duration) ? audio.duration : null);
    audio.onerror = () => finish(null);
    audio.src = url;
  });
}
