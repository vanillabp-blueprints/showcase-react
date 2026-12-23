// PKG-032: Renovate groups the updates of each framework and of the design library across all
// workspaces, and leaves the dependencies between the workspaces alone. Otherwise the user
// interface and a dev shell of the same framework would use two versions for a while.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { readJson, repositoryRoot, workspacesInBuildOrder } from '../lib/workspaces.mjs';

const renovate = JSON.parse(readFileSync(join(repositoryRoot, 'renovate.json'), 'utf8'));

// The packages of a framework or a design library, which must move together.
const packagesThatMoveTogether = {
  react: /^(react|react-dom|@types\/react|@types\/react-dom)$/,
  vue: /^vue$/,
  angular: /^@angular\//,
  mui: /^(@mui\/|@emotion\/)/,
  vuetify: /^vuetify$/,
};

function matchesGlob(glob, name) {
  const pattern = glob.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*\*/g, '.*');
  return new RegExp(`^${pattern}$`).test(name);
}

function ruleOf(name) {
  return renovate.packageRules.filter((rule) => rule.matchPackageNames?.some((glob) => matchesGlob(glob, name)));
}

async function dependenciesOfAllWorkspaces() {
  const manifests = [await readJson(join(repositoryRoot, 'package.json')), ...(await workspacesInBuildOrder()).map(({ manifest }) => manifest)];
  return new Set(manifests.flatMap((manifest) => Object.keys({ ...manifest.dependencies, ...manifest.devDependencies, ...manifest.peerDependencies })));
}

describe('PKG-032 the Renovate configuration', () => {
  it('puts every package of a framework or of a design library into the group of it', async () => {
    for (const name of await dependenciesOfAllWorkspaces()) {
      const group = Object.entries(packagesThatMoveTogether).find(([, pattern]) => pattern.test(name))?.[0];
      if (group) {
        assert.deepEqual(ruleOf(name).map((rule) => rule.groupName).filter(Boolean), [group], `${name} is in the group ${group}`);
      }
    }
  });

  it('leaves the dependencies between the workspaces alone', async () => {
    assert.equal(renovate.updateInternalDeps, false);
    const workspaceNames = (await workspacesInBuildOrder()).map(({ manifest }) => manifest.name);
    for (const name of workspaceNames) {
      assert.ok(ruleOf(name).some((rule) => rule.enabled === false), `Renovate leaves ${name} alone`);
    }
  });
});
