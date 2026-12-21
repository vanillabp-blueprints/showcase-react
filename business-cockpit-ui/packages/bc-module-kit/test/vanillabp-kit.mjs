// The VanillaBP kit, in the exact version the blueprints name, for the comparison test only. It is
// not installed into the workspaces: it ships a bin bc-check-entries as well, and npm would link
// the one or the other, so the test modules could run the wrong check. It is unpacked into a
// cache folder of node_modules instead.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const VANILLABP_KIT_VERSION = '1.0.0';

const cacheFolder = fileURLToPath(new URL(`../../../node_modules/.cache/vanillabp-bc-module-kit-${VANILLABP_KIT_VERSION}/`, import.meta.url));

export async function theVanillabpKit() {
  const unpacked = `${cacheFolder}package/`;
  if (!existsSync(`${unpacked}package.json`)) {
    mkdirSync(cacheFolder, { recursive: true });
    execFileSync('npm', ['pack', `@vanillabp/bc-module-kit@${VANILLABP_KIT_VERSION}`, '--silent'], { cwd: cacheFolder, stdio: 'pipe' });
    const tarball = readdirSync(cacheFolder).find((name) => name.endsWith('.tgz'));
    execFileSync('tar', ['xzf', tarball], { cwd: cacheFolder });
  }
  return {
    kit: await import(pathToFileURL(`${unpacked}src/index.js`).href),
    check: await import(pathToFileURL(`${unpacked}src/check.js`).href),
  };
}
