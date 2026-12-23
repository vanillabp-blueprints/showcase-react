// Builds the entries with esbuild: one ES module per entry with the hash in its name, the framework
// in a chunk the visual entries share, and the manifest from esbuild's metafile.
import { rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { writeTheBuildId, writeTheManifest } from '../build-support.mjs';

const moduleFolder = dirname(fileURLToPath(import.meta.url));
const sourceOfEntry = {
  UserTaskList: 'src/data/user-task-list.js',
  WorkflowList: 'src/data/workflow-list.js',
  UserTaskForm: 'src/data/user-task-form.js',
  WorkflowPage: 'src/data/workflow-page.js',
  Header: 'src/data/header.js',
  AssessRiskForm: 'src/visual/assess-risk-form.jsx',
  LoanPage: 'src/visual/loan-page.jsx',
  HeaderButton: 'src/visual/header-button.jsx',
  SecondOpinionDialog: 'src/visual/second-opinion-dialog.jsx',
};

process.chdir(moduleFolder);
rmSync('dist', { recursive: true, force: true });
const builtAt = writeTheBuildId(moduleFolder, 'js');
const { metafile } = await build({
  entryPoints: sourceOfEntry,
  outdir: 'dist',
  bundle: true,
  splitting: true,
  format: 'esm',
  minify: true,
  jsx: 'automatic',
  entryNames: '[name]-[hash]',
  chunkNames: 'chunk-[hash]',
  define: { 'process.env.NODE_ENV': '"production"' },
  metafile: true,
  logLevel: 'warning',
});
writeFileSync('meta.json', JSON.stringify(metafile));
writeTheManifest({ moduleFolder, outputFolder: 'dist', metafile: 'meta.json', sourceOfEntry, builtAt, outputsAreRelativeTo: moduleFolder });
