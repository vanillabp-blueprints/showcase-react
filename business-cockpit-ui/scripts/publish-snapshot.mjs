// Publishes every public package with the next snapshot counter and the dist-tag `snapshot`.
// `npm run publish:snapshot` builds first and then runs this script.
//
// The root `package.json` holds a version like 1.4.0-SNAPSHOT. The registry never takes a
// version twice, so each publish gets a counter: 1.4.0-SNAPSHOT.0, 1.4.0-SNAPSHOT.1 and so on.
// Afterwards every `package.json` and the lock file hold what they held before, so Git is clean.

import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import semver from 'semver';
import { isUnknownPackage, runNpm } from './lib/npm.mjs';
import { readJson, repositoryRoot, workspacesInBuildOrder } from './lib/workspaces.mjs';

async function publishedVersionsOf(packageName, npm) {
  try {
    const answer = (await npm(['view', packageName, 'versions', '--json'])).trim();
    if (answer === '') {
      return [];
    }
    const versions = JSON.parse(answer);
    // npm prints a single version as a string and not as a list.
    return Array.isArray(versions) ? versions : [versions];
  } catch (error) {
    if (isUnknownPackage(error)) {
      return [];
    }
    throw error;
  }
}

// The counter is the highest X.Y.Z-SNAPSHOT.N over all packages, plus one. Taking it over all
// packages keeps them on one version, also after a run that stopped half way. Release versions
// and snapshots of another X.Y.Z do not count.
export function nextSnapshotVersion(snapshotVersion, publishedVersions) {
  const prefix = `${snapshotVersion}.`;
  const counters = publishedVersions
    .filter((version) => semver.valid(version) && version.startsWith(prefix))
    .map((version) => semver.prerelease(version))
    .filter((parts) => parts.length === 2 && Number.isInteger(parts[1]))
    .map((parts) => parts[1]);
  const nextCounter = counters.length === 0 ? 0 : Math.max(...counters) + 1;
  return `${snapshotVersion}.${nextCounter}`;
}

export async function publishSnapshot({ root = repositoryRoot, npm = runNpm, log = console.log } = {}) {
  const { version } = await readJson(join(root, 'package.json'));
  if (!version.endsWith('-SNAPSHOT')) {
    throw new Error(`The version ${version} is no snapshot. Publish it with "npm run publish:release".`);
  }

  const publicWorkspaces = (await workspacesInBuildOrder(root)).filter(({ manifest }) => !manifest.private);
  const publishedVersions = [];
  for (const { manifest } of publicWorkspaces) {
    publishedVersions.push(...await publishedVersionsOf(manifest.name, npm));
  }
  const versionToPublish = nextSnapshotVersion(version, publishedVersions);

  // `npm version` changes the files of every workspace and the lock file. They are written back
  // in any case, also when a publish fails.
  const filesToKeep = [join(root, 'package.json'), join(root, 'package-lock.json'),
    ...(await workspacesInBuildOrder(root)).map(({ packageFile }) => packageFile)];
  const keptContents = await Promise.all(filesToKeep.map((file) => readFile(file, 'utf8').catch(() => null)));
  try {
    // The ranges between the workspaces stay as they are, because they match the new version.
    await npm(['version', versionToPublish, '--no-git-tag-version', '--workspaces', '--include-workspace-root'], { cwd: root });
    for (const { folder, manifest } of publicWorkspaces) {
      await npm(['publish', '--workspace', folder, '--tag', 'snapshot'], { cwd: root });
      log(`${manifest.name}@${versionToPublish} published with the dist-tag snapshot`);
    }
  } finally {
    await Promise.all(filesToKeep.map((file, index) =>
      keptContents[index] === null ? undefined : writeFile(file, keptContents[index])));
  }
  return versionToPublish;
}

const startedAsProgram = process.argv[1] && import.meta.filename === process.argv[1];
if (startedAsProgram) {
  await publishSnapshot();
}
