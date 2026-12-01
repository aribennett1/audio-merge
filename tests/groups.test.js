import test from 'node:test';
import assert from 'node:assert/strict';
import { packGroups, groupSummary } from '../src/groups.js';
const item = (id, duration) => ({ id, duration, file: { name: `${id}.mp3` } });
test('packing includes every recording once, reserves titles and respects strict limit', () => {
  const items = Array.from({length:10}, (_,i) => item(String(i), 1700));
  const assignments = packGroups(items);
  assert.equal(assignments.size, 10);
  assert.equal(new Set(assignments.values()).size, 3);
  for (const group of new Set(assignments.values())) assert.ok(groupSummary(items.filter(i => assignments.get(i.id) === group)).estimated < 7200);
  assert.deepEqual(items.map(i => i.id), Array.from({length:10}, (_,i)=>String(i)));
});
test('unknown durations and oversized recordings fail explicitly', () => {
  assert.throws(() => packGroups([item('unknown', null)]), /durations/);
  assert.throws(() => packGroups([item('long', 7170)]), /too long/);
  assert.equal(groupSummary([item('a', 60), item('b', 120)]).estimated, 240);
});
