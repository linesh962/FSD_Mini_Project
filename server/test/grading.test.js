import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseGrades } from '../grading.js';

test('parses fenced JSON and clamps scores', () => {
  const out = parseGrades('```json\n{"items":[{"score":140,"feedback":"Strong"},{"score":-5,"feedback":"Weak"}]}\n```', 2);
  assert.deepEqual(out, [{ score: 100, feedback: 'Strong' }, { score: 0, feedback: 'Weak' }]);
});

test('rejects malformed or wrong-length output', () => {
  assert.equal(parseGrades('not json', 1), null);
  assert.equal(parseGrades('{"items":[]}', 2), null);
  assert.equal(parseGrades(null, 1), null);
});
