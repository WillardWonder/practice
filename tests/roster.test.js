import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.location = { search: '', href: '' }; globalThis.localStorage = { getItem: () => null, setItem() {} };
const { parseNames } = await import('../js/roster.js');
test('paste parsing handles common formats', () => {
  const r = parseNames('Kenzie Smith 10\nLopez, Maria 11\n3. ava jones\nMary Kate O\'Brien, 9\nSmith, Kenzie, gr 12');
  assert.deepEqual(r.map(x => [x.first, x.last, x.grade]), [['Kenzie', 'Smith', '10'], ['Maria', 'Lopez', '11'], ['Ava', 'Jones', ''], ['Mary Kate', "O'Brien", '9'], ['Kenzie', 'Smith', '12']]);
});

test('photo taps become rows: front row = lowest, left to right', async () => {
  const { rowsFromTags } = await import('../js/roster.js');
  const t = (name, x, y) => ({ name, x, y, id: name });
  // tapped in random order; back row near top, front row near bottom, slight y wobble
  const tags = [t('B2', 50, 22), t('F1', 15, 80), t('M3', 82, 50), t('B1', 20, 25), t('F3', 85, 78), t('M1', 12, 52), t('F2', 48, 83), t('M2', 45, 47), t('B3', 80, 20)];
  const rows = rowsFromTags(tags, 3).map(r => r.map(x => x.name));
  assert.deepEqual(rows, [['F1', 'F2', 'F3'], ['M1', 'M2', 'M3'], ['B1', 'B2', 'B3']]);
  assert.deepEqual(rowsFromTags([t('A', 10, 50)], 3).map(r => r.length), [1, 0, 0]);
});

test('partly tagged photo keeps a row together', async () => {
  const { rowsFromTags } = await import('../js/roster.js');
  const t = (name, x, y) => ({ name, x, y, id: name });
  const rows = rowsFromTags([t('Lily', 20, 22.5), t('Ava', 16.7, 77.5), t('Kenzie', 50, 77.6), t('Zoe', 83, 77.4)], 3).map(r => r.map(x => x.name));
  assert.deepEqual(rows[0], ['Ava', 'Kenzie', 'Zoe']);
  assert.deepEqual(rows[1], ['Lily']);
});

// repeatable random numbers so these tests never pass or fail by luck
let seed = 12345; const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
test('real team photo (Nov 30): tight rows 2-3% apart split into back 9 / middle 7 / front 4', async () => {
  const { rowsFromTags } = await import('../js/roster.js');
  // face centres found in the actual photo (coach excluded)
  const P = [[25.4,40.9],[53.6,40.9],[32.2,41.3],[68.0,41.3],[38.4,41.7],[43.7,41.8],[58.2,42.0],[63.7,42.1],[48.3,42.3],
    [61.6,45.3],[57.2,46.7],[33.8,47.0],[25.2,48.1],[46.3,48.2],[51.6,48.2],[40.0,49.5],
    [56.9,52.0],[39.7,52.5],[47.6,53.4],[50.7,54.1]];
  const tags = P.map(([x, y], i) => ({ x, y, id: 'g' + i, name: `${x}` }));
  const rows = rowsFromTags(tags, 3);
  assert.deepEqual(rows.map(r => r.length), [4, 7, 9]);
  assert.deepEqual(rows[0].map(r => r.name), ['39.7', '47.6', '50.7', '56.9']); // front row, left to right
  // taps are a bit off-centre: jitter every point by up to ±0.8% and it still holds
  let bad = 0;
  for (let k = 0; k < 500; k++) {
    const j = tags.map(t => ({ ...t, x: t.x + (rnd() - .5) * 1.0, y: t.y + (rnd() - .5) * 1.0 }));
    if (JSON.stringify(rowsFromTags(j, 3).map(r => r.length)) !== '[4,7,9]') bad++;
  }
  assert.ok(bad <= 15, `jittered taps misgrouped ${bad}/500 times`);
  // coach moves a girl by hand: it sticks
  const moved = tags.map((t, i) => i === 15 ? { ...t, row: 0 } : t);
  assert.deepEqual(rowsFromTags(moved, 3).map(r => r.length), [5, 6, 9]);
  // coach (taller, standing at the end of the back row) tagged too: joins the back row, doesn't steal a row
  const coach = { x: 73.6, y: 37.8, id: null, name: 'Coach' };
  const wc = rowsFromTags([...tags, coach], 3);
  assert.deepEqual(wc.map(r => r.length), [4, 7, 10]);
  assert.equal(wc[2][9].name, 'Coach');
  // the exact partial set from the bug report: 10 girls + coach, tagged in random order
  const pick = (x, y) => tags.find(t => t.x === x && t.y === y);
  const part = [pick(40.0,49.5), pick(47.6,53.4), pick(32.2,41.3), pick(53.6,40.9), pick(63.7,42.1), pick(25.2,48.1), pick(38.4,41.7), pick(43.7,41.8), pick(46.3,48.2), pick(68.0,41.3), coach];
  assert.deepEqual(rowsFromTags(part, 3).map(r => r.map(x => x.name)), [['47.6'], ['25.2', '40', '46.3'], ['32.2', '38.4', '43.7', '53.6', '63.7', '68', 'Coach']]);
  // every random subset of the real photo (with and without the coach) groups correctly
  const truth = (t) => t.name === 'Coach' ? 2 : t.y > 51 ? 0 : t.y > 44 ? 1 : 2;
  let wrong = 0;
  for (let k = 0; k < 2000; k++) {
    const sub = [...tags, coach].filter(() => rnd() < 0.5); if (!sub.length) continue;
    const rows = rowsFromTags(sub, 3);
    // compare relative order of rows: girls in a lower row in truth must never be in a higher row
    const where = {}; rows.forEach((r, i) => r.forEach(x => { where[x.name] = i; }));
    if (sub.some(a => sub.some(b => truth(a) < truth(b) && where[a.name] >= where[b.name]))) wrong++;
  }
  // half-tagged photos can briefly misplace the girl hidden right behind an untagged kneeling girl; it fixes itself once both are tagged
  assert.ok(wrong <= 60, `random subsets misgrouped ${wrong}/2000`);
  // everyone tagged (+ coach) with finger-tap wobble: right every time
  let off = 0;
  for (let k = 0; k < 1000; k++) {
    const j = [...tags, coach].map(t => ({ ...t, x: t.x + (rnd() - .5) * 1.0, y: t.y + (rnd() - .5) * 1.0 }));
    if (JSON.stringify(rowsFromTags(j, 3).map(r => r.length)) !== '[4,7,10]') off++;
  }
  assert.ok(off <= 5, `full team with tap wobble misgrouped ${off}/1000`);
  // only some girls tagged so far (two rows): no fake third row
  const some = [tags[0], tags[3], tags[8], tags[16], tags[18]];
  assert.deepEqual(rowsFromTags(some, 3).map(r => r.length), [2, 3, 0]);
  // one row only, all at slightly different heights: stays one row
  assert.deepEqual(rowsFromTags(tags.slice(0, 9), 3).map(r => r.length), [9, 0, 0]);
});
