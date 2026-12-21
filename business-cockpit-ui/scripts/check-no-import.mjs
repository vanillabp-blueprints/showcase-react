// Only the module host calls import() for a part of a module, so the rules of loading are written
// once. This check fails when other code of the user interface calls import() with an address it
// knows only at run time. import('./file') of the user interface's own code is allowed.
//   node scripts/check-no-import.mjs packages/ui/src
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const dynamicImport = /(?:^|[^\w$.])import\s*\(([^)]*)\)/g;
const ownCode = /^\s*(['"])\.{1,2}\/[^'"]*\1\s*$/;

function sourcesBelow(folder) {
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) return name === 'generated' ? [] : sourcesBelow(path);
    return /\.(ts|tsx|js|jsx|mjs)$/.test(name) ? [path] : [];
  });
}

export function importsOfModules(folder) {
  const found = [];
  for (const file of sourcesBelow(folder)) {
    // Comments may speak of import() too. They are blanked out, keeping their line breaks.
    const source = readFileSync(file, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, ' '))
      .replace(/(^|[^:])\/\/.*$/gm, '$1');
    for (const match of source.matchAll(dynamicImport)) {
      const argument = match[1];
      if (!ownCode.test(argument)) {
        const line = source.slice(0, match.index).split('\n').length;
        found.push(`${relative(process.cwd(), file)}:${line} calls import(${argument.trim()})`);
      }
    }
  }
  return found;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const folder = process.argv[2];
  if (!folder) {
    console.error('Usage: node scripts/check-no-import.mjs <folder of the sources>');
    process.exit(2);
  }
  const found = importsOfModules(folder);
  for (const place of found) console.error(`check-no-import: ${place}; load parts of modules with @acme/bc-module-host`);
  if (found.length > 0) process.exit(1);
  console.log(`check-no-import: no code in ${folder} calls import() for a module`);
}
