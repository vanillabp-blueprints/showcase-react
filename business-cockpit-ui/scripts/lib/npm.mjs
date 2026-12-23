// Runs npm and gives back what it printed. The publish scripts take this as a parameter, so a
// test can hand in a fake npm that answers without a registry.

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export async function runNpm(args, { cwd } = {}) {
  const { stdout } = await execFileAsync('npm', args, { cwd, maxBuffer: 16 * 1024 * 1024 });
  return stdout;
}

// npm says E404 when the registry does not know a package yet.
export function isUnknownPackage(error) {
  return /E404|404 Not Found/.test(`${error?.stdout ?? ''}${error?.stderr ?? ''}${error?.message ?? ''}`);
}
