// Builds what the probe of the cells needs, into e2e/probes/.work/cells:
//
// 1. The cell entry of each test module twice, as build 1 and build 2. React and Vue are built with
//    esbuild and Angular with the Angular CLI, the way the test modules build their entries. Each
//    build writes cell-manifest.json, which names the file of the entry `Cell`.
// 2. The cockpit with the probe of the cells (cockpit/vite.config.ts), as a production build. The
//    cell builds are copied below /probe-cells/ of it, so `vite preview` serves both.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const probeFolder = dirname(fileURLToPath(import.meta.url));
const uiRepository = resolve(probeFolder, '..', '..', '..');
const workFolder = join(uiRepository, 'e2e', 'probes', '.work', 'cells');
const cellsFolder = join(workFolder, 'probe-cells');
const require = createRequire(import.meta.url);
const builds = [1, 2];

function writeTheManifest(outputFolder, entryFile, buildNumber) {
  writeFileSync(join(outputFolder, 'cell-manifest.json'), JSON.stringify({ buildVersion: `1.0.${buildNumber}`, entries: { Cell: entryFile } }, null, 2));
}

async function buildWithEsbuild(framework, entry, buildNumber) {
  const outputFolder = join(cellsFolder, framework, `build-${buildNumber}`);
  const { metafile } = await build({
    entryPoints: { cell: join(probeFolder, 'modules', framework, entry) },
    outdir: outputFolder,
    bundle: true,
    splitting: true,
    format: 'esm',
    minify: true,
    jsx: 'automatic',
    entryNames: '[name]-[hash]',
    chunkNames: 'chunk-[hash]',
    define: {
      __CELL_BUILD__: JSON.stringify(String(buildNumber)),
      'process.env.NODE_ENV': '"production"',
      __VUE_OPTIONS_API__: 'false',
      __VUE_PROD_DEVTOOLS__: 'false',
      __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false',
    },
    metafile: true,
    logLevel: 'warning',
  });
  const entryFile = Object.keys(metafile.outputs).find((file) => metafile.outputs[file].entryPoint);
  writeTheManifest(outputFolder, entryFile.split('/').pop(), buildNumber);
}

function buildWithTheAngularCli(buildNumber) {
  const projectFolder = join(probeFolder, 'modules', 'angular');
  const outputFolder = join(cellsFolder, 'angular', `build-${buildNumber}`);
  writeFileSync(join(projectFolder, 'src', 'build.ts'), `// Written by build.mjs for every build.\nexport const BUILD = '${buildNumber}';\n`);
  rmSync(join(projectFolder, 'dist'), { recursive: true, force: true });
  const angularCli = require.resolve('@angular/cli/bin/ng.js', { paths: [uiRepository] });
  execFileSync(process.execPath, [angularCli, 'build'], {
    cwd: projectFolder,
    stdio: ['ignore', 'ignore', 'inherit'],
    env: { ...process.env, NG_CLI_ANALYTICS: 'false', NG_BUILD_OPTIMIZE_CHUNKS: 'false' },
  });
  rmSync(join(projectFolder, 'dist', 'browser-stats.json'), { force: true });
  mkdirSync(dirname(outputFolder), { recursive: true });
  renameSync(join(projectFolder, 'dist'), outputFolder);
  const entryFile = readdirSync(outputFolder).find((file) => /^cell-.*\.js$/.test(file));
  if (!entryFile) throw new Error(`The Angular CLI wrote no file for the cell entry in ${outputFolder}.`);
  writeTheManifest(outputFolder, entryFile, buildNumber);
}

rmSync(workFolder, { recursive: true, force: true });
for (const buildNumber of builds) {
  await buildWithEsbuild('react', 'cell.jsx', buildNumber);
  await buildWithEsbuild('vue', 'cell.js', buildNumber);
  buildWithTheAngularCli(buildNumber);
}
console.log('The cell entries are built.');

const cockpitFolder = join(workFolder, 'cockpit');
execFileSync(process.execPath, [join(uiRepository, 'node_modules', 'vite', 'bin', 'vite.js'), 'build', '--config', join(probeFolder, 'cockpit', 'vite.config.ts'), '--outDir', cockpitFolder, '--emptyOutDir'], {
  cwd: join(uiRepository, 'packages', 'ui'),
  stdio: ['ignore', 'ignore', 'inherit'],
});
cpSync(cellsFolder, join(cockpitFolder, 'probe-cells'), { recursive: true });
console.log(`The cockpit with the probe of the cells is built into ${cockpitFolder}.`);
