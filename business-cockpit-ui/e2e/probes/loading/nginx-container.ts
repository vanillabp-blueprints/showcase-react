// Starts nginx before the measurement and stops it afterwards: the official image with the
// configuration and the built modules mounted, on the network of the host, so it reaches the
// simulator and listens on its own ports. `docker build` is not needed.
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';

export const containerName = 'probe-loading-nginx';
const workFolder = resolve(import.meta.dirname, '..', '.work', 'loading');

export function startNginx() {
  stopNginx();
  execFileSync('docker', [
    'run', '-d', '--rm', '--name', containerName, '--network', 'host',
    '-v', `${join(workFolder, 'nginx.conf')}:/etc/nginx/conf.d/default.conf:ro`,
    '-v', `${join(workFolder, 'modules')}:/modules:ro`,
    'nginx:1.30.9-alpine',
  ], { stdio: 'ignore' });
}

export function stopNginx() {
  try {
    execFileSync('docker', ['rm', '-f', containerName], { stdio: 'ignore' });
  } catch {
    // It did not run.
  }
}
