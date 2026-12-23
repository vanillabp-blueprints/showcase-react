// Tests of the snapshot counter and of the order of publishing, with a fake npm.
// They need no registry: the fake answers `npm view` from a table and records every call.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { nextSnapshotVersion, publishSnapshot } from '../publish-snapshot.mjs';
import { publishRelease } from '../publish-release.mjs';

async function repositoryWithVersion(version) {
  const root = await mkdtemp(join(tmpdir(), 'publish-snapshot-'));
  const workspaces = [
    { folder: 'packages/bc-types', name: '@acme/bc-types' },
    { folder: 'packages/bc-module-kit', name: '@acme/bc-module-kit' },
    { folder: 'packages/ui', name: '@acme/business-cockpit-ui', private: true },
  ];
  await writeFile(join(root, 'package.json'), JSON.stringify({
    name: 'root', version, private: true, workspaces: workspaces.map(({ folder }) => folder),
  }));
  await writeFile(join(root, 'package-lock.json'), '{"lockfileVersion": 3}');
  for (const { folder, ...manifest } of workspaces) {
    await mkdir(join(root, folder), { recursive: true });
    await writeFile(join(root, folder, 'package.json'), JSON.stringify({ ...manifest, version }));
  }
  return root;
}

// Answers `npm view` from the table; a package the table does not know gets a 404 like npm's.
function fakeNpm(versionsInRegistry, { failOnPublishOf } = {}) {
  const calls = [];
  const npm = async (args) => {
    calls.push(args);
    if (args[0] === 'view') {
      const versions = versionsInRegistry[args[1]];
      if (!versions) {
        throw Object.assign(new Error('Command failed'), { stderr: 'npm error code E404' });
      }
      return JSON.stringify(versions);
    }
    if (args[0] === 'publish' && args[2] === failOnPublishOf) {
      throw new Error('npm error code E403');
    }
    return '';
  };
  return { npm, calls };
}

const silent = () => {};

test('the first snapshot of a version gets the counter 0', () => {
  assert.equal(nextSnapshotVersion('1.4.0-SNAPSHOT', []), '1.4.0-SNAPSHOT.0');
  assert.equal(nextSnapshotVersion('1.4.0-SNAPSHOT', ['1.3.0', '1.4.0']), '1.4.0-SNAPSHOT.0');
  assert.equal(nextSnapshotVersion('1.4.0-SNAPSHOT', ['1.3.0-SNAPSHOT.9']), '1.4.0-SNAPSHOT.0');
});

test('the counter is the highest one over all packages plus one', () => {
  const published = ['1.4.0-SNAPSHOT.0', '1.4.0-SNAPSHOT.7', '1.4.0-SNAPSHOT.10', '1.4.1-SNAPSHOT.20'];
  assert.equal(nextSnapshotVersion('1.4.0-SNAPSHOT', published), '1.4.0-SNAPSHOT.11');
});

test('a package the registry does not know counts as a package without versions', async () => {
  const root = await repositoryWithVersion('1.4.0-SNAPSHOT');
  const { npm } = fakeNpm({ '@acme/bc-module-kit': ['1.4.0-SNAPSHOT.2'] });
  assert.equal(await publishSnapshot({ root, npm, log: silent }), '1.4.0-SNAPSHOT.3');
  await rm(root, { recursive: true });
});

test('the public packages are published in the order of the build with the dist-tag snapshot', async () => {
  const root = await repositoryWithVersion('1.4.0-SNAPSHOT');
  const { npm, calls } = fakeNpm({});
  await publishSnapshot({ root, npm, log: silent });
  const publishCalls = calls.filter((args) => args[0] === 'publish');
  assert.deepEqual(publishCalls, [
    ['publish', '--workspace', 'packages/bc-types', '--tag', 'snapshot'],
    ['publish', '--workspace', 'packages/bc-module-kit', '--tag', 'snapshot'],
  ]);
  const versionCall = calls.find((args) => args[0] === 'version');
  assert.equal(versionCall[1], '1.4.0-SNAPSHOT.0');
  await rm(root, { recursive: true });
});

test('the files hold their old content again, also when a publish fails', async () => {
  const root = await repositoryWithVersion('1.4.0-SNAPSHOT');
  const packageFile = join(root, 'packages/bc-types/package.json');
  const contentBefore = await readFile(packageFile, 'utf8');
  const { npm } = fakeNpm({}, { failOnPublishOf: 'packages/bc-module-kit' });
  const npmThatChangesFiles = async (args, options) => {
    if (args[0] === 'version') {
      await writeFile(packageFile, '{"changed": true}');
    }
    return npm(args, options);
  };
  await assert.rejects(publishSnapshot({ root, npm: npmThatChangesFiles, log: silent }), /E403/);
  assert.equal(await readFile(packageFile, 'utf8'), contentBefore);
  await rm(root, { recursive: true });
});

test('a release version stops the snapshot script and names publish:release', async () => {
  const root = await repositoryWithVersion('1.4.0');
  const { npm, calls } = fakeNpm({});
  await assert.rejects(publishSnapshot({ root, npm, log: silent }), /npm run publish:release/);
  assert.deepEqual(calls, []);
  await rm(root, { recursive: true });
});

test('a release is published as it is, with latest, and a try-out version with next', async () => {
  for (const [version, distTag] of [['1.4.0', 'latest'], ['1.4.0-snapshot.7', 'next']]) {
    const root = await repositoryWithVersion(version);
    const { npm, calls } = fakeNpm({});
    await publishRelease({ root, npm, log: silent });
    assert.deepEqual(calls.map((args) => args.at(-1)), [distTag, distTag]);
    await rm(root, { recursive: true });
  }
});
