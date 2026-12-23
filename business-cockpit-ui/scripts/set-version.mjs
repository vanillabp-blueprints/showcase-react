// Writes one version into the root `package.json` and into every workspace, and the matching
// dependencies between the workspaces. Then `npm install` brings the lock file in line.
//
//   node scripts/set-version.mjs 1.4.0-SNAPSHOT   ranges ">=1.4.0-SNAPSHOT <1.4.1"
//   node scripts/set-version.mjs 1.4.0            the exact version "1.4.0"

import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import semver from 'semver';
import { readJson, repositoryRoot, workspacesInBuildOrder, writeJson } from './lib/workspaces.mjs';

const dependencyKinds = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'];

// While the version is a snapshot, a workspace takes every snapshot of the same X.Y.Z, and the
// release of it. In a release, it takes exactly the release.
export function rangeForWorkspaceDependencies(version) {
  if (!version.endsWith('-SNAPSHOT')) {
    return version;
  }
  const release = semver.coerce(version);
  return `>=${version} <${release.major}.${release.minor}.${release.patch + 1}`;
}

export async function setVersion(version, root = repositoryRoot) {
  if (!semver.valid(version)) {
    throw new Error(`"${version}" is no version. Give one like 1.4.0-SNAPSHOT or 1.4.0.`);
  }
  const workspaces = await workspacesInBuildOrder(root);
  const namesOfWorkspaces = new Set(workspaces.map(({ manifest }) => manifest.name));
  const range = rangeForWorkspaceDependencies(version);

  const rootFile = join(root, 'package.json');
  const rootManifest = await readJson(rootFile);
  rootManifest.version = version;
  await writeJson(rootFile, rootManifest);

  for (const { packageFile, manifest } of workspaces) {
    manifest.version = version;
    for (const kind of dependencyKinds) {
      for (const name of Object.keys(manifest[kind] ?? {})) {
        if (namesOfWorkspaces.has(name)) {
          manifest[kind][name] = range;
        }
      }
    }
    await writeJson(packageFile, manifest);
  }
}

const startedAsProgram = process.argv[1] && import.meta.filename === process.argv[1];
if (startedAsProgram) {
  const version = process.argv[2];
  await setVersion(version ?? '');
  execFileSync('npm', ['install'], { cwd: repositoryRoot, stdio: 'inherit' });
  console.log(`Every workspace has the version ${version} now.`);
}
