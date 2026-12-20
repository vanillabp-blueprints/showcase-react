// The workspaces of this repository, in the order of the root `package.json`.
// That order is the order of the build, and so also the order of publishing.

import { existsSync } from 'node:fs';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const repositoryRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

export async function readJson(file) {
  return JSON.parse(await readFile(file, 'utf8'));
}

export async function writeJson(file, content) {
  await writeFile(file, `${JSON.stringify(content, null, 2)}\n`);
}

// A workspace entry is a folder or a folder pattern with one `*` at its end, such as
// `packages/bc-dev-shell-*`. A pattern that matches nothing yet adds no workspace.
async function foldersOfEntry(root, entry) {
  if (!entry.endsWith('*')) {
    return [entry];
  }
  const parent = dirname(entry);
  const prefix = entry.slice(parent.length + 1, -1);
  const children = await readdir(join(root, parent), { withFileTypes: true });
  return children
    .filter((child) => child.isDirectory() && child.name.startsWith(prefix))
    .map((child) => `${parent}/${child.name}`)
    .sort();
}

export async function workspacesInBuildOrder(root = repositoryRoot) {
  const { workspaces } = await readJson(join(root, 'package.json'));
  const foundWorkspaces = [];
  for (const entry of workspaces) {
    for (const folder of await foldersOfEntry(root, entry)) {
      const packageFile = join(root, folder, 'package.json');
      if (existsSync(packageFile)) {
        foundWorkspaces.push({ folder, packageFile, manifest: await readJson(packageFile) });
      }
    }
  }
  return foundWorkspaces;
}
