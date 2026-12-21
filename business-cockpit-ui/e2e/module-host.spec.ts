// A test of workflow modules without a running cockpit: the module host loads the built parts of
// the three test modules, one in React, one in Vue and one in Angular, the way the cockpit does,
// and draws them. A small server serves the host and the modules below /wm/<id>/.
import { expect, test, type Page } from '@playwright/test';
import { build } from 'esbuild';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, normalize } from 'node:path';
import { checkEntries } from '@acme/bc-module-kit/check';
import { EXPORT_NAMES } from '@acme/bc-module-kit';

const folderOfModule: Record<string, string> = {
  'react-test-module': 'e2e/modules/react-module',
  'vue-test-module': 'e2e/modules/vue-module',
  'angular-test-module': 'e2e/modules/angular-module',
};
const modules = Object.keys(folderOfModule).map((id) => ({ id, uri: `http://${id}.test` }));
const officer = { id: 'officer', display: 'Olivia Officer', groups: [{ id: 'LOAN_OFFICERS' }] };

const contentTypes: Record<string, string> = { '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.html': 'text/html' };

const testPage = `<!doctype html><html><body><main id="page"></main>
<script type="module">import * as moduleHost from '/host.js'; window.moduleHost = moduleHost; document.body.dataset.ready = 'yes';</script>
</body></html>`;

let server: Server;
let address: string;

test.beforeAll(async () => {
  // The host is plain JavaScript with the module kit as its one import, bundled for this page only.
  const bundle = await build({ entryPoints: ['packages/bc-module-host/dist/index.js'], bundle: true, format: 'esm', write: false });
  const host = bundle.outputFiles[0].text;
  server = createServer((request, response) => {
    const path = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
    const [, wm, moduleId, ...rest] = path.split('/');
    let body: string | Buffer | undefined;
    let file = path;
    if (path === '/') body = testPage, file = 'index.html';
    else if (path === '/host.js') body = host;
    else if (wm === 'wm' && folderOfModule[moduleId]) {
      const distFolder = join(folderOfModule[moduleId], 'dist');
      const inDist = normalize(join(distFolder, ...rest));
      if (inDist.startsWith(distFolder) && existsSync(inDist)) body = readFileSync(inDist);
    }
    if (body === undefined) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { 'Content-Type': contentTypes[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' }).end(body);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  address = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

test.afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
});

/** Opens the test page and fails the test on any error in the console of the browser. */
async function openTheTestPage(page: Page) {
  const errors: string[] = [];
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(address);
  await expect(page.locator('body[data-ready="yes"]')).toBeAttached();
  return errors;
}

const aUserTask = (moduleId: string, bpmnProcessId: string, taskDefinition: string) => ({
  id: `${moduleId}-task`,
  workflowModuleId: moduleId,
  workflowId: `${moduleId}-case`,
  bpmnProcessId,
  taskDefinition,
  title: { en: `Task of ${moduleId}` },
});

const aCase = (moduleId: string, bpmnProcessId: string) => ({
  id: `${moduleId}-case`,
  workflowModuleId: moduleId,
  bpmnProcessId,
  title: { en: `Case of ${moduleId}` },
});

type Shown = 'userTask' | 'workflow';

/** Lets the host of the page show a user task or a case, and gives back the areas it drew. */
function showWithTheHost(page: Page, shown: Shown, moduleId: string, data: object) {
  return page.evaluate(
    async ({ shown, moduleId, data, modules, officer }) => {
      const { createModuleHost } = (window as unknown as { moduleHost: typeof import('../packages/bc-module-host/dist/index.js') }).moduleHost;
      const host = createModuleHost({ modules, properties: { language: 'en', currentUser: officer } });
      const container = document.getElementById('page')!;
      const drawn = shown === 'userTask' ? await host.showUserTask(moduleId, data as never, container) : await host.showWorkflow(moduleId, data as never, container);
      return [...(drawn?.elements.keys() ?? [])];
    },
    { shown, moduleId, data, modules, officer },
  );
}

const userTasks = [
  { moduleId: 'react-test-module', process: 'LoanApproval', task: 'assessRisk', areas: ['body', 'information', 'actions'] },
  { moduleId: 'vue-test-module', process: 'CarRental', task: 'checkLicence', areas: ['all'] },
  { moduleId: 'angular-test-module', process: 'TaxiRide', task: 'confirmRide', areas: ['all'] },
];

for (const { moduleId, process, task, areas } of userTasks) {
  test(`PKG-050 PKG-056 the host loads the form of a user task of ${moduleId} and draws the areas ${areas.join(', ')}`, async ({ page }) => {
    const errors = await openTheTestPage(page);
    expect(await showWithTheHost(page, 'userTask', moduleId, aUserTask(moduleId, process, task))).toEqual(areas);
    await expect(page.getByTestId('task-title')).toHaveText(`Task of ${moduleId}`);
    for (const area of areas) {
      await expect(page.locator(`section[data-bc-area="${area}"] [data-area="${area}"]`)).toBeVisible();
    }
    expect(errors).toEqual([]);
  });
}

const cases = [
  { moduleId: 'react-test-module', process: 'LoanApproval', areas: ['all'] },
  { moduleId: 'vue-test-module', process: 'CarRental', areas: ['body', 'information', 'actions'] },
  { moduleId: 'angular-test-module', process: 'TaxiRide', areas: ['all'] },
];

for (const { moduleId, process, areas } of cases) {
  test(`PKG-050 PKG-056 the host loads the page of a case of ${moduleId} and draws the areas ${areas.join(', ')}`, async ({ page }) => {
    const errors = await openTheTestPage(page);
    expect(await showWithTheHost(page, 'workflow', moduleId, aCase(moduleId, process))).toEqual(areas);
    await expect(page.getByTestId('case-page')).toContainText(`Case of ${moduleId}`);
    expect(errors).toEqual([]);
  });
}

test('PKG-050 the areas of one page talk to each other through the host', async ({ page }) => {
  const errors = await openTheTestPage(page);
  await showWithTheHost(page, 'userTask', 'react-test-module', aUserTask('react-test-module', 'LoanApproval', 'assessRisk'));
  await expect(page.getByTestId('approve')).toBeDisabled();
  await page.getByTestId('complete').click();
  await expect(page.getByTestId('approve')).toBeEnabled();
  expect(errors).toEqual([]);
});

test('PKG-050 PKG-056 the host asks every module for its buttons of the header and draws them', async ({ page }) => {
  const errors = await openTheTestPage(page);
  const count = await page.evaluate(async ({ modules, officer }) => {
    const { createModuleHost } = (window as unknown as { moduleHost: typeof import('../packages/bc-module-host/dist/index.js') }).moduleHost;
    const host = createModuleHost({ modules, properties: { language: 'en' } });
    return (await host.showHeader(officer as never, document.getElementById('page')!)).length;
  }, { modules, officer });
  expect(count).toBe(3);
  await expect(page.getByTestId('header-button')).toHaveText(['New loan', 'New rental', 'Order a taxi']);
  expect(errors).toEqual([]);
});

test('PKG-056 the three modules bring different columns', async ({ page }) => {
  await openTheTestPage(page);
  const pathsOfModule = await page.evaluate(async ({ userTasks, modules }) => {
    const { createModuleHost } = (window as unknown as { moduleHost: typeof import('../packages/bc-module-host/dist/index.js') }).moduleHost;
    const host = createModuleHost({ modules });
    const paths: Record<string, string[]> = {};
    for (const { moduleId, process, task } of userTasks) {
      const columns = (await host.ask(moduleId, 'UserTaskList', [{ bpmnProcessId: process, taskDefinition: task }])) as Array<{ path: string }>;
      paths[moduleId] = columns.map((column) => column.path);
    }
    return paths;
  }, { userTasks, modules });
  expect(pathsOfModule).toEqual({
    'react-test-module': ['details.amount', 'details.applicant'],
    'vue-test-module': ['details.car', 'details.pickUpAt'],
    'angular-test-module': ['details.fare', 'details.driver'],
  });
});

test('PKG-051 the host refuses a name without the prefix of its module, with the same elementPrefix as the kit', async ({ page }) => {
  await openTheTestPage(page);
  const problems = await page.evaluate(() => {
    const { problemOfTheName } = (window as unknown as { moduleHost: typeof import('../packages/bc-module-host/dist/index.js') }).moduleHost;
    return [
      problemOfTheName('taxi-ride-mvaro4w0-taxi-ride--page', 'TaxiRide', []),
      problemOfTheName('loan-approval-2-x--page', 'loan_approval.2', []),
      problemOfTheName('wm-4711-x--page', '4711', []),
      problemOfTheName('react-test-module-x--page', 'vue-test-module', []),
      problemOfTheName('taxi-ride-confirm', 'taxi', ['taxi-ride']),
    ];
  });
  expect(problems.slice(0, 3)).toEqual([undefined, undefined, undefined]);
  expect(problems[3]).toContain("does not start with 'vue-test-module-'");
  expect(problems[4]).toContain("starts with 'taxi-ride-', the prefix of another module");
});

test('PKG-040 bc-check-entries passes for the three test modules', () => {
  for (const folder of Object.values(folderOfModule)) {
    const { problems } = checkEntries(join(folder, 'dist', 'bc-manifest.json'), { metafile: join(folder, 'meta.json') });
    expect(problems, folder).toEqual([]);
  }
});

test('PKG-057 no code of the user interface or the host writes an export name itself', () => {
  const sourcesBelow = (folder: string): string[] =>
    readdirSync(folder, { withFileTypes: true, recursive: true })
      .filter((entry) => entry.isFile() && /\.(ts|tsx)$/.test(entry.name) && !entry.parentPath.includes('generated'))
      .map((entry) => join(entry.parentPath, entry.name));
  for (const file of [...sourcesBelow('packages/ui/src'), ...sourcesBelow('packages/bc-module-host/src')]) {
    // 'header' is also the name of an HTML element, which MUI's prop component may name.
    const source = readFileSync(file, 'utf8').replaceAll('component="header"', '');
    for (const exportName of Object.values(EXPORT_NAMES)) {
      expect(source, file).not.toMatch(new RegExp(`['"\`]${exportName}['"\`]`));
    }
  }
});

test('PKG-065 the Angular test module is built ahead of time with the Angular CLI', () => {
  const angularJson = JSON.parse(readFileSync('e2e/modules/angular-module/angular.json', 'utf8'));
  expect(angularJson.projects['angular-test-module'].architect.build.builder).toBe('@angular/build:application');
  const builtFiles = readdirSync('e2e/modules/angular-module/dist').filter((name) => name.endsWith('.js'));
  const code = builtFiles.map((name) => readFileSync(join('e2e/modules/angular-module/dist', name), 'utf8')).join('\n');
  // Compiled ahead of time: no template is left as text, no package is left half compiled, and the
  // compiler of Angular is not part of what the browser loads.
  expect(code).not.toContain('{{ props()');
  expect(code).not.toContain('ɵɵngDeclareComponent');
  const { outputs } = JSON.parse(readFileSync('e2e/modules/angular-module/meta.json', 'utf8'));
  const inputs = Object.values(outputs as Record<string, { inputs?: object }>).flatMap((output) => Object.keys(output.inputs ?? {}));
  expect(inputs.some((input) => input.includes('@angular/compiler/'))).toBe(false);
  expect(inputs.some((input) => input.includes('@angular/core/'))).toBe(true);
});

test('EXT-056 an area of the page of a case gets its properties', async ({ page }) => {
  const errors = await openTheTestPage(page);
  expect(await showWithTheHost(page, 'workflow', 'react-test-module', aCase('react-test-module', 'LoanApproval'))).toEqual(['all']);
  const all = page.locator('section[data-bc-area="all"] > :not([data-bc-barrier])');
  const hostProperties = await all.evaluate((part) =>
    ['userTask', 'workflow', 'area', 'language', 'currentUser', 'workflowModule', 'data'].filter((name) => (part as unknown as Record<string, unknown>)[name] !== undefined),
  );
  expect(hostProperties).toEqual(['workflow', 'area', 'language', 'currentUser']);
  // The web component of `all` gets `all` as its area, and every function of a part.
  expect(await all.evaluate((part) => (part as unknown as { area: string }).area)).toBe('all');
  expect(await all.evaluate((part) => (part as HTMLElement).dataset.props?.split(' '))).toEqual(
    ['area', 'closeDialog', 'currentUser', 'element', 'language', 'openDialog', 'receiveMessage', 'request', 'sendTo', 'showNotification', 'workflow'],
  );
  expect(errors).toEqual([]);
});
