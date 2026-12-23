// The cockpit checks the names of the web components a module hands over before it draws them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { problemOfTheName } from '../dist/elementNameCheck.js';

test('EXT-044 a name needs a hyphen, a small letter at the start and the prefix of its module', () => {
  assert.equal(problemOfTheName('taxi-ride.x_1-', 'taxi', []), undefined);
  assert.match(problemOfTheName('taxi', 'taxi', []), /no valid name/);
  assert.match(problemOfTheName('-taxi-x', 'taxi', []), /no valid name/);
  assert.match(problemOfTheName('font-face', 'font', []), /no valid name/);
  assert.match(problemOfTheName('loan-form', 'taxi', []), /does not start with 'taxi-'/);
});

test('EXT-044 a long hostile name does not keep the cockpit busy', () => {
  const start = performance.now();
  assert.match(problemOfTheName(`a-${'-'.repeat(100_000)}!`, 'a', []), /no valid name/);
  assert.ok(performance.now() - start < 1000, `took ${Math.round(performance.now() - start)} ms`);
});
