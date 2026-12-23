// Checks the built bundle of the user interface. The cockpit loads every part of a workflow module
// at run time with import(), from the address its manifest names. So the bundle holds no part of a
// module, and it needs no import map, no shim for one and no module federation.
//   node scripts/check-bundle.mjs packages/ui/dist
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const forbiddenContent = [
  { what: 'an import map', pattern: /<script[^>]+type\s*=\s*["']?importmap/i },
  { what: 'es-module-shims', pattern: /es-module-shims|importShim/ },
  { what: 'module federation', pattern: /__federation_|@module-federation|remoteEntry\.js|__webpack_share_scopes__|webpackChunk/ },
  // A part of a module is a web component which the module defines. The cockpit defines none.
  { what: 'the definition of a web component, which only a part of a module does', pattern: /customElements\.define\s*\(/ },
  { what: 'a manifest of a module', pattern: /"manifestVersion"\s*:/ },
];

const forbiddenFiles = [{ what: 'a manifest of a module', pattern: /(^|\/)bc-manifest\.json$/ }];

function filesBelow(folder) {
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    return statSync(path).isDirectory() ? filesBelow(path) : [path];
  });
}

const isText = (file) => /\.(html|js|mjs|css|json|map)$/.test(file);

export function problemsOfTheBundle(folder) {
  const problems = [];
  for (const file of filesBelow(folder)) {
    const name = relative(folder, file).split('\\').join('/');
    for (const { what, pattern } of forbiddenFiles) {
      if (pattern.test(name)) problems.push(`${name} is ${what}`);
    }
    if (!isText(file) || name.endsWith('.map')) continue;
    const content = readFileSync(file, 'utf8');
    for (const { what, pattern } of forbiddenContent) {
      if (pattern.test(content)) problems.push(`${name} contains ${what}`);
    }
  }
  return problems;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const folder = process.argv[2];
  if (!folder) {
    console.error('Usage: node scripts/check-bundle.mjs <folder of the built bundle>');
    process.exit(2);
  }
  const problems = problemsOfTheBundle(folder);
  for (const problem of problems) console.error(`check-bundle: ${problem}`);
  if (problems.length > 0) process.exit(1);
  console.log(`check-bundle: ${folder} holds no part of a module, no import map and no module federation`);
}
