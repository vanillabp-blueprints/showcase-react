// Builds what the measurement of the loading paths needs, into e2e/probes/.work/loading:
//
// 1. The cockpit as the skill generated it: a production build of packages/ui, with its own
//    vite.config.ts and nothing of the probe.
// 2. The three cockpit frontend blueprints of VanillaBP (cockpit-user-task-frontend in React, Vue and
//    Angular), each built twice with the build of the blueprint, as build-1 and build-2. Each folder
//    holds what the nginx image of the blueprint serves below /loan-approval/. The blueprints come
//    from the clone that `sh e2e/running-cockpit/start-blueprints.sh build` makes in .blueprints/.
// 3. The configuration of nginx, see nginx.mjs.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { frameworks, nginxConfiguration } from './nginx.mjs';

const probeFolder = dirname(fileURLToPath(import.meta.url));
const uiRepository = resolve(probeFolder, '..', '..', '..');
const workFolder = join(uiRepository, 'e2e', 'probes', '.work', 'loading');
const blueprints = join(uiRepository, '.blueprints', 'blueprints', 'blueprints-cockpit', 'cockpit-user-task-frontend');

if (!existsSync(blueprints)) {
  throw new Error(`The blueprints are not there: ${blueprints}. Run \`sh e2e/running-cockpit/start-blueprints.sh build\` first.`);
}

rmSync(workFolder, { recursive: true, force: true });
mkdirSync(workFolder, { recursive: true });

const npm = (folder, ...args) => execFileSync('npm', args, { cwd: folder, stdio: ['ignore', 'ignore', 'inherit'] });

for (const framework of frameworks) {
  const project = join(blueprints, framework);
  if (!existsSync(join(project, 'node_modules'))) {
    npm(project, 'ci', '--no-audit', '--no-fund');
  }
  npm(project, 'run', 'fetch:openapi');
  npm(project, 'run', 'generate:client');
  for (const build of [1, 2]) {
    // Each build gets a build id of its own, as every real build does.
    npm(project, 'run', 'write:bc-build');
    npm(project, 'run', 'build:micro-frontends');
    const folder = join(workFolder, 'modules', framework, `build-${build}`);
    cpSync(join(project, 'dist', 'micro-frontends'), folder, { recursive: true });
    // nginx builds the ETag from the time of the last change, in seconds, and the size. The
    // manifests of the two builds have the same size, and the copies were made in the same second.
    // So build 2 gets a later time, as a deployment some minutes later would.
    const later = new Date(Date.now() + build * 120_000);
    for (const file of readdirSync(folder, { recursive: true })) utimesSync(join(folder, String(file)), later, later);
  }
  symlinkSync('build-1', join(workFolder, 'modules', framework, 'current'));
  console.log(`The blueprint in ${framework} is built twice.`);
}

execFileSync(process.execPath, [join(uiRepository, 'node_modules', 'vite', 'bin', 'vite.js'), 'build', '--outDir', join(workFolder, 'cockpit'), '--emptyOutDir'], {
  cwd: join(uiRepository, 'packages', 'ui'),
  stdio: ['ignore', 'ignore', 'inherit'],
});
console.log('The cockpit is built.');

writeFileSync(join(workFolder, 'nginx.conf'), nginxConfiguration());
