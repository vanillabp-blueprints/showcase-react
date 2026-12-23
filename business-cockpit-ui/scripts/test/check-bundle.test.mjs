// The bundle check must find what it looks for, or a passing check proves nothing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { problemsOfTheBundle } from '../check-bundle.mjs';

function aBundle(files) {
  const folder = mkdtempSync(join(tmpdir(), 'check-bundle-'));
  mkdirSync(join(folder, 'assets'));
  for (const [name, content] of Object.entries(files)) writeFileSync(join(folder, name), content);
  return folder;
}

test('PKG-009 PKG-020 a bundle that loads parts with import() only passes', () => {
  const folder = aBundle({ 'index.html': '<script type="module" src="/assets/index.js"></script>', 'assets/index.js': 'import(/* @vite-ignore */ url);' });
  assert.deepEqual(problemsOfTheBundle(folder), []);
});

test('PKG-020 an import map, es-module-shims and module federation are found', () => {
  const folder = aBundle({
    'index.html': '<script type="importmap">{}</script>',
    'assets/shim.js': 'window.importShim = 1;',
    'assets/federation.js': 'const __federation_method_getRemote = 1;',
  });
  const problems = problemsOfTheBundle(folder).join('\n');
  assert.match(problems, /index.html contains an import map/);
  assert.match(problems, /assets\/shim.js contains es-module-shims/);
  assert.match(problems, /assets\/federation.js contains module federation/);
});

test('PKG-009 a web component of a module and a manifest in the bundle are found', () => {
  const folder = aBundle({ 'assets/form.js': 'customElements.define("loan-form", F);', 'bc-manifest.json': '{"manifestVersion":1}' });
  const problems = problemsOfTheBundle(folder).join('\n');
  assert.match(problems, /assets\/form.js contains the definition of a web component/);
  assert.match(problems, /bc-manifest.json is a manifest of a module/);
});
