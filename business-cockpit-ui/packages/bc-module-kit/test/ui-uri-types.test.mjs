// The types jar is generated from ui-uri-types.json, and modules use the TypeScript constants. Both
// must name the same values, or the Java side and the user interface drift apart.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import * as kit from '@acme/bc-module-kit';

const require = createRequire(import.meta.url);
const uiUriTypes = JSON.parse(readFileSync(require.resolve('@acme/bc-types/ui-uri-types.json'), 'utf8'));

test('PKG-017 the types library carries ui-uri-types.json with a name and a description per value', () => {
  assert.ok(uiUriTypes.length > 0);
  for (const { name, description } of uiUriTypes) {
    assert.match(name, /^[A-Z][A-Z0-9_]*$/);
    assert.ok(description.length > 0, `${name} has no description`);
  }
});

test('PKG-017 there is one TypeScript constant for each value of ui-uri-types.json', () => {
  for (const { name } of uiUriTypes) {
    assert.equal(kit[`UI_URI_TYPE_${name}`], name);
  }
  assert.deepEqual([...kit.UI_URI_TYPES], uiUriTypes.map(({ name }) => name));
});
