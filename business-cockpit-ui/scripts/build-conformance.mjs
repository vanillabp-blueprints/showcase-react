// Builds the conformance modules of the VanillaBP kit `@vanillabp/bc-module-kit` and their test.
// The kit's repository has four modules made for this test, one in React, one in Vue and two in
// Angular. They check exactly the minimum a cockpit keeps, so a blueprint built against the kit
// loads in this cockpit when they do.
//
// The script takes the kit at the version of the npm tag `latest`. Older pre-releases drew the
// title of a user task as an object, and their React module failed against a real cockpit.
// It clones the release tag, builds the examples and the conformance folder, and copies that folder
// to `dist/conformance`, which Git ignores. A second run of the same version builds nothing.

import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const kitPackage = '@vanillabp/bc-module-kit';
const addressOfTheKitRepository = 'https://github.com/vanillabp/business-cockpit-module-kit.git';

const rootFolder = join(dirname(fileURLToPath(import.meta.url)), '..');
const cloneFolder = join(rootFolder, '.conformance-kit');
const conformanceFolder = join(rootFolder, 'dist', 'conformance');
// Names the kit version the folder was built from, so the next run knows whether it is current.
const versionFile = join(conformanceFolder, '.kit-version');

function run(command, args, cwd) {
  console.log(`> ${command} ${args.join(' ')}`);
  execFileSync(command, args, { cwd, stdio: 'inherit' });
}

function latestKitVersion() {
  const distTags = JSON.parse(execFileSync('npm', ['view', kitPackage, 'dist-tags', '--json'], { encoding: 'utf8' }));
  if (!distTags.latest) {
    throw new Error(`${kitPackage} has no npm tag "latest". The conformance test needs a released kit.`);
  }
  return distTags.latest;
}

function builtVersion() {
  return existsSync(versionFile) ? readFileSync(versionFile, 'utf8').trim() : undefined;
}

const version = latestKitVersion();
if (builtVersion() === version && existsSync(join(conformanceFolder, 'cockpit.test.js'))) {
  console.log(`The conformance modules of ${kitPackage} ${version} are built already.`);
  process.exit(0);
}

// Each release of the kit has a tag which is the version itself, without a "v".
rmSync(cloneFolder, { recursive: true, force: true });
run('git', ['clone', '--quiet', '--depth', '1', '--branch', version, addressOfTheKitRepository, cloneFolder], rootFolder);
run('npm', ['ci', '--no-audit', '--no-fund'], cloneFolder);
run('npm', ['run', 'build:examples'], cloneFolder);
run('npm', ['run', 'build:conformance'], cloneFolder);

rmSync(conformanceFolder, { recursive: true, force: true });
mkdirSync(dirname(conformanceFolder), { recursive: true });
cpSync(join(cloneFolder, 'dist', 'conformance'), conformanceFolder, { recursive: true });
// The test needs its one dependency, playwright, next to it.
run('npm', ['install', '--no-audit', '--no-fund', '--no-package-lock'], conformanceFolder);
writeFileSync(versionFile, `${version}\n`);
console.log(`The conformance modules of ${kitPackage} ${version} are in ${conformanceFolder}.`);
