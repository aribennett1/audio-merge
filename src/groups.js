import { queueSummary } from './queue.js';
export const OUTPUT_LIMIT = 7200;
export const ANNOUNCEMENT_ALLOWANCE = 30;
export function groupSummary(items) {
  const summary = queueSummary(items);
  return { ...summary, estimated: summary.duration + items.length * ANNOUNCEMENT_ALLOWANCE };
}
// Best-fit decreasing packs efficiently; playback within a group retains queue order.
export function packGroups(items) {
  if (items.some(i => !Number.isFinite(i.duration))) throw new Error('All durations must be available before auto-grouping.');
  const bins = [], assignments = new Map();
  for (const item of [...items].sort((a, b) => b.duration - a.duration)) {
    const size = item.duration + ANNOUNCEMENT_ALLOWANCE;
    if (size >= OUTPUT_LIMIT) throw new Error(`${item.file.name} is too long for an output under two hours, including its introduction.`);
    let best = -1;
    bins.forEach((used, i) => { if (used + size < OUTPUT_LIMIT && (best < 0 || used > bins[best])) best = i; });
    if (best < 0) { best = bins.length; bins.push(0); }
    bins[best] += size; assignments.set(item.id, best + 1);
  }
  return assignments;
}
