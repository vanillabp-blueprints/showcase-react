// The check must find an import() of a module part, or a passing check proves nothing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { importsOfModules } from '../check-no-import.mjs';

test('PKG-049 an import() with a run-time address is found, one of own code is allowed', () => {
  const folder = mkdtempSync(join(tmpdir(), 'check-no-import-'));
  writeFileSync(join(folder, 'own.ts'), "const screen = () => import('./screens/Settings');\n");
  writeFileSync(join(folder, 'part.tsx'), 'const part = await import(/* @vite-ignore */ entryUrl);\n');
  const found = importsOfModules(folder);
  assert.equal(found.length, 1);
  assert.match(found[0], /part.tsx:1 calls import\(entryUrl\)/);
});

test('PKG-049 the module host is the one place with such an import()', () => {
  const found = importsOfModules('packages/bc-module-host/src');
  assert.equal(found.length, 1);
  assert.match(found[0], /loader|index/);
});
