// Builds the entries with the Angular CLI, ahead of time and zoneless. The entry point imports each
// entry with import(), so the CLI writes one file per entry; its stats name the files, and the
// manifest is written from them.
import { execFileSync } from 'node:child_process';
import { renameSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeTheBuildId, writeTheManifest } from '../build-support.mjs';

const moduleFolder = dirname(fileURLToPath(import.meta.url));
const sourceOfEntry = {
  UserTaskList: 'src/data/user-task-list.ts',
  WorkflowList: 'src/data/workflow-list.ts',
  UserTaskForm: 'src/data/user-task-form.ts',
  WorkflowPage: 'src/data/workflow-page.ts',
  Header: 'src/data/header.ts',
  ConfirmRideForm: 'src/visual/confirm-ride-form.ts',
  RidePage: 'src/visual/ride-page.ts',
  HeaderButton: 'src/visual/header-button.ts',
  SecondOpinionDialog: 'src/visual/second-opinion-dialog.ts',
  InvoicePage: 'src/visual/invoice-page.ts',
};

process.chdir(moduleFolder);
rmSync('dist', { recursive: true, force: true });
const builtAt = writeTheBuildId(moduleFolder, 'ts');
const angularCli = createRequire(import.meta.url).resolve('@angular/cli/bin/ng.js');
// With more than three lazy files the CLI merges chunks and moves shared helpers into the entry
// point, which imports every entry. A data entry then imports all of Angular, so that pass is off.
execFileSync(process.execPath, [angularCli, 'build'], { stdio: 'inherit', env: { ...process.env, NG_CLI_ANALYTICS: 'false', NG_BUILD_OPTIMIZE_CHUNKS: 'false' } });
// The stats are the metafile of the CLI. They do not belong to what the cockpit serves.
renameSync(join('dist', 'browser-stats.json'), 'meta.json');
writeTheManifest({ moduleFolder, outputFolder: 'dist', metafile: 'meta.json', sourceOfEntry, builtAt, outputsAreRelativeTo: 'dist' });
