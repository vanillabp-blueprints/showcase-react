// The conformance test of the VanillaBP kit `@vanillabp/bc-module-kit`. The kit's repository has
// conformance modules made for this test and a browser test, `cockpit.test.js`, which opens the page
// of a user task of each module and works with its form the way a user does. When it passes, a
// blueprint built against the kit loads in this cockpit too. A failure is fixed in the cockpit,
// never in the test of the kit.
//
// `node scripts/build-conformance.mjs` builds the modules and the test into dist/conformance.
// This test starts a second simulator which serves these modules in place of the test modules,
// so the shared simulator of the other tests keeps its own modules.

import { chromium } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { setUpTheConformanceModules, type ConformanceUser } from './conformance/setup.ts';

const conformanceFolder = resolve('dist', 'conformance');
const modulesFolder = join(conformanceFolder, 'wm');
const storageStateFile = resolve('test-results', 'conformance-user.json');
const conformancePort = 8078;
const conformanceSimulatorAddress = `http://127.0.0.1:${conformancePort}`;

// The modules a member of this group sees. The test user is also the assignee of every task.
const conformanceUser: ConformanceUser = { id: 'john', group: 'CUSTOMER_SERVICE' };

interface RunningProcess {
  process: ChildProcess;
  errorOutput: string[];
}

function startTheConformanceSimulator(): RunningProcess {
  const errorOutput: string[] = [];
  const simulator = spawn(process.execPath, ['e2e/simulator/server.ts'], {
    env: { ...process.env, BC_SIMULATOR_PORT: String(conformancePort), BC_SIMULATOR_MODULES: modulesFolder },
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  simulator.stderr?.on('data', (chunk: Buffer) => errorOutput.push(chunk.toString('utf8')));
  return { process: simulator, errorOutput };
}

async function waitUntilItAnswers(address: string) {
  await expect
    .poll(async () => fetch(address).then((answer) => answer.status).catch(() => 0), { timeout: 30_000, message: `${address} answers` })
    .toBe(200);
}

function runTheTestOfTheKit(pages: { moduleId: string; path: string }[]) {
  return new Promise<{ exitCode: number | null; output: string }>((done) => {
    const output: string[] = [];
    const kitTest = spawn(process.execPath, ['--test', 'cockpit.test.js'], {
      cwd: conformanceFolder,
      env: {
        ...process.env,
        BC_COCKPIT_URL: conformanceSimulatorAddress,
        BC_USER_TASK_PAGES: pages.map(({ moduleId, path }) => `${moduleId}=${path}`).join(' '),
        BC_STORAGE_STATE: storageStateFile,
        // The Chromium of this repository's Playwright, so the kit's Playwright needs no download.
        BC_CHROMIUM_PATH: chromium.executablePath(),
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    kitTest.stdout.on('data', (chunk: Buffer) => output.push(chunk.toString('utf8')));
    kitTest.stderr.on('data', (chunk: Buffer) => output.push(chunk.toString('utf8')));
    kitTest.on('close', (exitCode) => done({ exitCode, output: output.join('') }));
  });
}

test.describe('the conformance modules of the VanillaBP kit', () => {
  let simulator: RunningProcess | undefined;

  test.afterEach(() => {
    simulator?.process.kill();
  });

  test('EXT-040 a module built against the VanillaBP kit loads in the cockpit', async ({ playwright }) => {
    test.setTimeout(300_000);
    expect(existsSync(join(conformanceFolder, 'cockpit.test.js')), 'run node scripts/build-conformance.mjs first').toBe(true);
    // The release of the kit decides which modules it has. All of them get a page, so the test of
    // the kit runs every part it has, also the one with two Angular modules side by side.
    const moduleIds = readdirSync(modulesFolder, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name);
    expect(moduleIds).toEqual(expect.arrayContaining(['react-module', 'vue-module', 'angular-module']));

    simulator = startTheConformanceSimulator();
    await waitUntilItAnswers(`${conformanceSimulatorAddress}/gui/api/v1/app/info`);

    const request = await playwright.request.newContext({ baseURL: conformanceSimulatorAddress });
    const login = await request.post(`/dev-shell/user/${conformanceUser.id}`);
    expect(login.status(), `the simulator signs in ${conformanceUser.id}`).toBe(200);
    await request.storageState({ path: storageStateFile });
    const pages = await setUpTheConformanceModules(request, conformanceSimulatorAddress, moduleIds, conformanceUser);
    await request.dispose();

    const { exitCode, output } = await runTheTestOfTheKit(pages);
    await test.info().attach('output of cockpit.test.js', { body: output, contentType: 'text/plain' });
    expect(exitCode, output).toBe(0);
    expect(output).not.toMatch(/^# skipped [1-9]/m);
    expect(simulator.errorOutput.join(''), 'the simulator logs no error').toBe('');
  });
});
