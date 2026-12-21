// The module kit of this cockpit covers the VanillaBP kit: every export, with the same name and the
// same behaviour. So a blueprint built against the VanillaBP kit loads in this cockpit too. The
// VanillaBP kit is only compared here, in a test; the module kit neither depends on it nor bundles it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as ours from '@acme/bc-module-kit';
import * as oursCheck from '@acme/bc-module-kit/check';
import { theVanillabpKit } from './vanillabp-kit.mjs';

const { kit: vanillabp, check: vanillabpCheck } = await theVanillabpKit();

const theFourMinimumEntries = ['UserTaskList', 'WorkflowList', 'UserTaskForm', 'WorkflowPage'];
const listsThisCockpitExtends = new Set(['EXPORT_NAMES', 'DATA_ENTRIES']);
// The two internal names of React are found by their start, so the markers are compared by what
// findFrameworkCode finds, not as text.
const comparedByBehaviour = new Set(['FRAMEWORK_MARKERS']);

test('PKG-043 the module kit exports everything the VanillaBP kit exports, of the same kind', () => {
  for (const [name, value] of Object.entries(vanillabp)) {
    assert.ok(name in ours, `${name} is missing`);
    assert.equal(typeof ours[name], typeof value, `${name} is of another kind`);
  }
  for (const [name, value] of Object.entries(vanillabpCheck)) {
    assert.ok(name in oursCheck, `${name} of /check is missing`);
    assert.equal(typeof oursCheck[name], typeof value, `${name} of /check is of another kind`);
  }
});

test('PKG-043 the constants have the same values as in the VanillaBP kit', () => {
  for (const [name, value] of Object.entries(vanillabp)) {
    if (typeof value === 'function' || listsThisCockpitExtends.has(name)) continue;
    assert.deepEqual(ours[name], value, name);
  }
  for (const [name, value] of Object.entries(vanillabpCheck)) {
    if (typeof value === 'function' || comparedByBehaviour.has(name)) continue;
    assert.deepEqual(oursCheck[name], value, `${name} of /check`);
  }
});

test('PKG-041 PKG-043 the four minimum entries, their export names and AREA_ALL match, and DATA_ENTRIES is the keys of EXPORT_NAMES', () => {
  for (const entry of theFourMinimumEntries) {
    assert.equal(ours.EXPORT_NAMES[entry], vanillabp.EXPORT_NAMES[entry], entry);
  }
  assert.deepEqual([ours.USER_TASK_LIST, ours.WORKFLOW_LIST, ours.USER_TASK_FORM, ours.WORKFLOW_PAGE], theFourMinimumEntries);
  assert.equal(ours.AREA_ALL, vanillabp.AREA_ALL);
  assert.deepEqual([...ours.DATA_ENTRIES], Object.keys(ours.EXPORT_NAMES));
  assert.equal(ours.EXPORT_NAMES.Header, 'header');
});

test('PKG-043 the names of web components come out the same', () => {
  for (const id of ['taxi-ride', 'TaxiRide', 'loan_approval.2', '4711', 'ACME Loans', '--x--']) {
    assert.equal(ours.elementPrefix(id), vanillabp.elementPrefix(id), id);
  }
  const [oursNames, theirNames] = [ours, vanillabp].map((kit) => kit.createElementNames('TaxiRide', 'mvaro4w0'));
  assert.equal(oursNames.userTask('TaxiRide', 'assessRisk', 'form'), theirNames.userTask('TaxiRide', 'assessRisk', 'form'));
  assert.equal(oursNames.workflow('loan_approval', 'page'), theirNames.workflow('loan_approval', 'page'));
  assert.equal(oursNames.custom('price-chart'), theirNames.custom('price-chart'));
  for (const kit of [ours, vanillabp]) {
    const names = kit.createElementNames('TaxiRide', 'mvaro4w0');
    assert.throws(() => names.custom('price--chart'), TypeError);
    assert.throws(() => names.workflow('___', 'page'), TypeError);
  }
});

test('PKG-043 the manifest functions judge the same manifests the same way', () => {
  const manifests = [
    { manifestVersion: 1, entries: { UserTaskList: 'a-1.js', LoanForm: 'forms/b.js?v=2#x' } },
    { manifestVersion: 2, entries: {} },
    { manifestVersion: 1, entries: { A: 'https://elsewhere.example/a.js' } },
    { manifestVersion: 1, entries: { A: '//elsewhere.example/a.js' } },
    { manifestVersion: 1, entries: { A: '/a.js' } },
    { manifestVersion: 1, entries: { A: '../a.js' } },
    { manifestVersion: 1, entries: { A: 'x/../../a.js' } },
    { manifestVersion: 1, buildVersion: 3, entries: {} },
    { manifestVersion: 1 },
    'not a manifest',
  ];
  for (const manifest of manifests) {
    assert.equal(ours.checkManifest(manifest).length > 0, vanillabp.checkManifest(manifest).length > 0, JSON.stringify(manifest));
  }
  assert.throws(() => ours.readManifest('{"manifestVersion":2,"entries":{}}'), ours.BcManifestError);
  const created = { entries: { UserTaskList: 'a.js' }, buildVersion: '1.0.0', buildTimestamp: new Date('2026-10-16T09:30:00Z') };
  assert.deepEqual(ours.createManifest(created), vanillabp.createManifest(created));
  const manifest = ours.createManifest(created);
  for (const entry of ['UserTaskList', 'Missing']) {
    assert.equal(ours.entryUrl(manifest, entry, 'https://cockpit.example/wm/x/bc-manifest.json'), vanillabp.entryUrl(manifest, entry, 'https://cockpit.example/wm/x/bc-manifest.json'));
  }
});

test('PKG-043 the code behind bc-check-entries reads sizes, imports and frameworks the same way', () => {
  for (const limit of ['32kb', '0.5mb', '1000', 2048]) {
    assert.equal(oursCheck.parseLimit(limit), vanillabpCheck.parseLimit(limit), String(limit));
  }
  const sources = [
    "import{a as b}from\"./c.js\";import'./d.js';export{e}from'./f.js';const g=()=>import('./h.js');",
    'import React from "react"; /** @license React */',
    'const x={__v_isRef:true}; const y="__zone_symbol__";',
    'var a={__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE:{}};',
    'var a=b.__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED;',
    'var t="ɵɵdefineComponent"; /** @license Angular */ var l=window.litHtmlVersions; app.__vue_app__=1;',
    ...vanillabpCheck.FRAMEWORK_MARKERS.map(({ marker }) => `const marker = "${marker}";`),
  ];
  for (const source of sources) {
    assert.deepEqual(new Set(oursCheck.importsOf(source)), new Set(vanillabpCheck.importsOf(source)), source);
    assert.deepEqual(new Set(oursCheck.findFrameworkCode(source)), new Set(vanillabpCheck.findFrameworkCode(source)), source);
  }
});

test('PKG-043 PKG-048 the module kit neither depends on the VanillaBP kit nor bundles it, and ships no host', () => {
  const kitFolder = new URL('../', import.meta.url);
  const packageJson = JSON.parse(readFileSync(new URL('package.json', kitFolder), 'utf8'));
  assert.deepEqual(Object.keys(packageJson.dependencies), ['@acme/bc-types']);
  assert.equal(packageJson.peerDependencies, undefined);
  assert.ok(!JSON.stringify(packageJson).includes('@vanillabp/'));
  for (const file of readdirSync(new URL('dist/', kitFolder))) {
    assert.ok(!readFileSync(new URL(`dist/${file}`, kitFolder), 'utf8').includes('@vanillabp/'), `dist/${file} names the VanillaBP kit`);
  }
  assert.equal(ours.createModuleHost, undefined);
});

test('PKG-040 the builds of the test modules run the bc-check-entries of this kit', () => {
  const linkedBin = realpathSync(fileURLToPath(new URL('../../../node_modules/.bin/bc-check-entries', import.meta.url)));
  assert.equal(linkedBin, fileURLToPath(new URL('../bin/bc-check-entries.mjs', import.meta.url)));
});
