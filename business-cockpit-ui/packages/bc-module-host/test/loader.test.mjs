// The loader against a cockpit played by the test: a fetch that answers manifests and an import
// that counts what it loads.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createModuleHost } from '@acme/bc-module-host';

function aCockpit({ manifests, failingImports = new Set() }) {
  const fetched = [];
  const imported = [];
  const fetch = async (url) => {
    fetched.push(url);
    const moduleId = decodeURIComponent(new URL(url).pathname.split('/')[2]);
    const manifest = manifests[moduleId];
    return manifest ? new Response(JSON.stringify(manifest)) : new Response('', { status: 404 });
  };
  const importModule = async (url) => {
    imported.push(url);
    if (failingImports.has(url)) throw new Error(`cannot load ${url}`);
    return { url };
  };
  return { fetch, importModule, fetched, imported };
}

const modules = [
  { id: 'loans', uri: 'http://loans' },
  { id: 'no-manifest', uri: 'http://none' },
  { id: 'no-web-path', uri: '' },
];

test('PKG-049 every caller of an entry gets the one load, and the file is imported once', async () => {
  const cockpit = aCockpit({ manifests: { loans: { manifestVersion: 1, entries: { UserTaskList: 'list-1.js' } } } });
  const host = createModuleHost({ modules, fetch: cockpit.fetch, importModule: cockpit.importModule });
  const [first, second] = await Promise.all([host.loadEntry('loans', 'UserTaskList'), host.loadEntry('loans', 'UserTaskList')]);
  assert.equal(first, second);
  assert.deepEqual(cockpit.imported, ['http://localhost/wm/loans/list-1.js']);
  assert.equal(cockpit.fetched.length, 1);
});

test('PKG-049 an entry the manifest does not name, a module without manifest and one without web path load nothing', async () => {
  const cockpit = aCockpit({ manifests: { loans: { manifestVersion: 1, entries: {} } } });
  const host = createModuleHost({ modules, fetch: cockpit.fetch, importModule: cockpit.importModule });
  assert.equal(await host.loadEntry('loans', 'Header'), undefined);
  assert.equal(await host.loadEntry('no-manifest', 'Header'), undefined);
  assert.equal(await host.loadEntry('no-manifest', 'UserTaskList'), undefined);
  assert.equal(await host.loadEntry('no-web-path', 'Header'), undefined);
  assert.equal(cockpit.fetched.filter((url) => url.includes('no-manifest')).length, 1, 'a missing manifest is asked once');
  assert.deepEqual(cockpit.imported, []);
});

test('PKG-049 a failed load is tried again on the next ask', async () => {
  const url = 'http://localhost/wm/loans/list-1.js';
  const cockpit = aCockpit({ manifests: { loans: { manifestVersion: 1, entries: { UserTaskList: 'list-1.js' } } }, failingImports: new Set([url]) });
  const host = createModuleHost({ modules, fetch: cockpit.fetch, importModule: cockpit.importModule });
  await assert.rejects(host.loadEntry('loans', 'UserTaskList'));
  cockpit.imported.length = 0;
  await assert.rejects(host.loadEntry('loans', 'UserTaskList'));
  assert.deepEqual(cockpit.imported, [url]);
});

test('PKG-049 a new build drops what was loaded, and the next ask loads the new files', async () => {
  const manifests = { loans: { manifestVersion: 1, buildTimestamp: '1', entries: { UserTaskList: 'list-1.js' } } };
  const cockpit = aCockpit({ manifests });
  const newBuilds = [];
  const host = createModuleHost({
    modules,
    fetch: cockpit.fetch,
    importModule: cockpit.importModule,
    manifestRecheckMs: 0,
    onNewBuild: (moduleId) => newBuilds.push(moduleId),
  });
  await host.loadEntry('loans', 'UserTaskList');
  manifests.loans = { manifestVersion: 1, buildTimestamp: '2', entries: { UserTaskList: 'list-2.js' } };
  await host.loadEntry('loans', 'UserTaskList');
  assert.deepEqual(newBuilds, ['loans']);
  assert.deepEqual(cockpit.imported, ['http://localhost/wm/loans/list-1.js', 'http://localhost/wm/loans/list-2.js']);
});

test('PKG-049 a module that registered after the page loaded is asked for on its own', async () => {
  const cockpit = aCockpit({ manifests: { late: { manifestVersion: 1, entries: { Header: 'header.js' } } } });
  const asked = [];
  const host = createModuleHost({
    loadModules: () => [],
    loadModule: (moduleId) => (asked.push(moduleId), { id: moduleId, uri: 'http://late' }),
    fetch: cockpit.fetch,
    importModule: cockpit.importModule,
  });
  assert.ok(await host.loadEntry('late', 'Header'));
  assert.ok(await host.loadEntry('late', 'Header'));
  assert.deepEqual(asked, ['late']);
});
