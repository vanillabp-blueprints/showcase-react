// Writes a small built module into a folder of its own: bc-manifest.json and the files of its
// entries. Each test describes only the files it needs.
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export function aBuiltModule({ entries, files }) {
  const folder = mkdtempSync(join(tmpdir(), 'bc-check-entries-'));
  const dist = join(folder, 'dist');
  mkdirSync(dist);
  writeFileSync(join(dist, 'bc-manifest.json'), JSON.stringify({ manifestVersion: 1, entries }));
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, file)), { recursive: true });
    writeFileSync(join(folder, file), content);
  }
  return { folder, manifest: join(dist, 'bc-manifest.json') };
}

const script = fileURLToPath(new URL('../bin/bc-check-entries.mjs', import.meta.url));

/** Runs the script as a module's build does and gives back its exit code and what it printed. */
export function runTheScript(args, cwd) {
  try {
    const output = execFileSync(process.execPath, [script, ...args], { cwd, encoding: 'utf8', stdio: 'pipe' });
    return { exitCode: 0, output };
  } catch (error) {
    return { exitCode: error.status, output: `${error.stdout}${error.stderr}` };
  }
}

export const columnsEntry = `import { title } from './shared/texts.js';
export const userTaskListColumns = () => [{ title, path: 'details.amount', priority: 1, width: '', show: true, sortable: true, filterable: false, resizeable: true }];
`;
