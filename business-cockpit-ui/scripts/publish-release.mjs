// Publishes every public package with the version of the root `package.json`, as it is.
// A release gets the dist-tag `latest`. A version with a pre-release part, such as
// 1.4.0-snapshot.7 for trying something out, gets `next`, so `latest` stays on the newest release.

import { join } from 'node:path';
import semver from 'semver';
import { runNpm } from './lib/npm.mjs';
import { readJson, repositoryRoot, workspacesInBuildOrder } from './lib/workspaces.mjs';

export function distTagFor(version) {
  return semver.prerelease(version) ? 'next' : 'latest';
}

export async function publishRelease({ root = repositoryRoot, npm = runNpm, log = console.log } = {}) {
  const { version } = await readJson(join(root, 'package.json'));
  if (version.endsWith('-SNAPSHOT')) {
    throw new Error(`The version ${version} is a snapshot. Publish it with "npm run publish:snapshot".`);
  }
  const distTag = distTagFor(version);
  const publicWorkspaces = (await workspacesInBuildOrder(root)).filter(({ manifest }) => !manifest.private);
  // npm itself refuses a version that the registry has already.
  for (const { folder, manifest } of publicWorkspaces) {
    await npm(['publish', '--workspace', folder, '--tag', distTag], { cwd: root });
    log(`${manifest.name}@${version} published with the dist-tag ${distTag}`);
  }
}

const startedAsProgram = process.argv[1] && import.meta.filename === process.argv[1];
if (startedAsProgram) {
  await publishRelease();
}
