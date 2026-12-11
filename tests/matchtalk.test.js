import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseMatchTalk as P } from '../js/matchtalk.js';
test('win by decision with opponent, school, meet', () => {
  assert.deepEqual(P('I beat Jane Doe from Wausau East 7-3 at the Merrill Invite.'), { result: 'W', method: 'Decision', score: '7-3', opponent: 'Jane Doe', oppSchool: 'Wausau East', event: 'Merrill Invite' });
});
test('pin with time', () => { const r = P('I pinned Ava Smith in 1:42'); assert.equal(r.result, 'W'); assert.equal(r.method, 'Pin'); assert.equal(r.score, '1:42'); assert.equal(r.opponent, 'Ava Smith'); });
test('loss', () => { const r = P('I lost to Kim Lee 4 to 2, she rode me the whole second period'); assert.equal(r.result, 'L'); assert.equal(r.score, '4-2'); assert.equal(r.opponent, 'Kim Lee'); });
test('getting pinned is a loss', () => { assert.equal(P('I got pinned in the second').result, 'L'); });
test('nothing made up', () => { assert.deepEqual(P('it was a hard match and I was tired'), {}); });
