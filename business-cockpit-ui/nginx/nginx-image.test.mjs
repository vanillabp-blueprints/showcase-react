// PKG-025: behind the backend, the nginx image only serves the files of the user interface. It
// answers an unknown path with index.html and forwards nothing, not even a path of the GUI API.
// Build the image first: docker build -t acme/business-cockpit-ui:check -f nginx/Dockerfile .

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';

const image = process.env.BC_NGINX_IMAGE ?? 'acme/business-cockpit-ui:check';
const builtUserInterface = join(import.meta.dirname, '..', 'packages', 'ui', 'dist');
const shell = readFileSync(join(builtUserInterface, 'index.html'), 'utf8');

let container;
let address;

async function waitUntilItAnswers() {
  for (let attempt = 0; attempt < 60; attempt++) {
    const answered = await fetch(`${address}/`).then(() => true, () => false);
    if (answered) {
      return;
    }
    await new Promise((resume) => setTimeout(resume, 500));
  }
  throw new Error(`The nginx image does not answer at ${address}.`);
}

describe('PKG-025 the nginx image serves the user interface and forwards nothing', () => {
  before(async () => {
    // Port 0 lets Docker take a free port, so the test never clashes with another server.
    container = execFileSync('docker', ['run', '-d', '--rm', '-p', '127.0.0.1:0:80', image], { encoding: 'utf8' }).trim();
    const port = execFileSync('docker', ['port', container, '80/tcp'], { encoding: 'utf8' }).trim().split(':').pop();
    address = `http://127.0.0.1:${port}`;
    await waitUntilItAnswers();
  });

  after(() => {
    if (container) {
      execFileSync('docker', ['stop', container], { stdio: 'ignore' });
    }
  });

  it('answers the path of a screen with index.html, which is never cached', async () => {
    const answer = await fetch(`${address}/tasks/4711`);

    assert.equal(answer.status, 200);
    assert.equal(answer.headers.get('cache-control'), 'no-cache');
    assert.equal(await answer.text(), shell);
  });

  it('serves a file of the bundle, cached for good', async () => {
    const file = readdirSync(join(builtUserInterface, 'assets'))[0];
    const answer = await fetch(`${address}/assets/${file}`);

    assert.equal(answer.status, 200);
    assert.equal(answer.headers.get('cache-control'), 'public, max-age=31536000, immutable');
  });

  it('answers 404 for a file of the bundle that does not exist', async () => {
    const answer = await fetch(`${address}/assets/missing-1234.js`);

    assert.equal(answer.status, 404);
  });

  it('forwards no path of the backend, it answers index.html', async () => {
    const answer = await fetch(`${address}/gui/api/v1/app/info`);

    assert.equal(await answer.text(), shell);
  });

  it('logs no error', () => {
    const log = execFileSync('docker', ['logs', container], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    assert.doesNotMatch(log, /\[(emerg|alert|crit|error)\]/);
  });
});
