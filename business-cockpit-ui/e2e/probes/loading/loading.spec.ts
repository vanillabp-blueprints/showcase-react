// The measurement of the loading paths of "What loading costs" (module-loading.md of the skill), in
// the React cockpit instead of the neutral host. It is an experiment, not a test of the cockpit.
//
// The workflow module is a cockpit frontend blueprint of VanillaBP (React, Vue or Angular), served by
// nginx below /wm/loan-approval/. Each test is one framework on one line (local or the slow line of
// 10 Mbit/s and 40 ms round trip, emulated by Chromium) and one way of sending (with or without
// gzip), and runs ten times. Each run goes through two browser contexts with an empty cache:
//
//   A  the first form, opened directly by its address
//   B  the list with the column of the module; a task from the list, which this cockpit opens in a
//      tab of its own (`Q-OWN-WINDOW`); a task of the other kind from the list, again in a tab of
//      its own; then inside the first task tab: a form of the other kind and the same kind again by a
//      change of the route, a reload, and a new build of the module without a reload.
//
// Every time ends when the form shows the data it asked its own backend for, or when the list shows
// the value of the module's column. The results go to e2e/probes/results/probe-loading.json; summarize.mjs
// writes the tables of the medians.

import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { devices, expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { memoryAfterGarbageCollection } from '../../fixtures/lists.ts';
// @ts-expect-error A plain JavaScript module without types.
import { frameworks, portOf } from './nginx.mjs';

const runs = Number(process.env.PROBE_RUNS ?? 10);
const workFolder = resolve(import.meta.dirname, '..', '.work', 'loading');
// Outside test-results/, which Playwright empties at the start of every run.
const resultFile = resolve(import.meta.dirname, '..', 'results', 'probe-loading.json');
const probeInThePage = readFileSync(join(import.meta.dirname, 'probe-in-the-page.js'), 'utf8');
const slowLine = { offline: false, latency: 40, downloadThroughput: 10_000_000 / 8, uploadThroughput: 10_000_000 / 8 };

type Framework = 'react' | 'vue' | 'angular';
type Line = 'local' | 'slow';

interface Step {
  ms: number;
  /** From the request of the manifest to the form or the column, where the manifest was asked for. */
  moduleMs?: number;
  kilobytes: number;
  requests: number;
  elementName?: string;
}

interface Run {
  firstForm: Step & { heapOfTheModuleMb?: number };
  listColumns: Step;
  firstFormFromTheList: Step;
  otherKindFromTheList: Step;
  otherKindInTheTab: Step;
  sameKindInTheTab: Step;
  reload: Step;
  newBuildInTheTab: Step & { isTheNewBuild: boolean };
}

interface Appearance {
  kind: string;
  text: string;
  elementName: string;
  at: number;
}

// The user tasks of the run: three of "Assess risk" and two of "Check documents".
const tasks = {
  assess1: { id: 'probe-assess-1', taskDefinition: 'assessRisk', businessId: 'LR-1001' },
  assess2: { id: 'probe-assess-2', taskDefinition: 'assessRisk', businessId: 'LR-1002' },
  assess3: { id: 'probe-assess-3', taskDefinition: 'assessRisk', businessId: 'LR-1003' },
  check1: { id: 'probe-check-1', taskDefinition: 'checkDocuments', businessId: 'LR-2001' },
  check2: { id: 'probe-check-2', taskDefinition: 'checkDocuments', businessId: 'LR-2002' },
  // A task of a module without files, for the heap of the cockpit alone.
  withoutModule: { id: 'probe-without-module', taskDefinition: 'assessRisk', businessId: 'LR-9999' },
};

async function reportTheTasks(baseURL: string, request: import('@playwright/test').APIRequestContext) {
  expect((await request.delete(`${baseURL}/simulator-api/data`)).status()).toBe(204);
  const registration = await request.post(`${baseURL}/bpms/api/v1_1/workflow-module/loan-approval`, {
    data: { id: 'loan-approval', uri: 'http://loan-approval.test/wm/loan-approval', accessibleToGroups: ['RISK_ASSESSMENT'] },
  });
  expect(registration.status(), await registration.text()).toBe(200);
  for (const [name, task] of Object.entries(tasks)) {
    const answer = await request.post(`${baseURL}/bpms/api/v1_1/usertask/created`, {
      data: {
        id: `event-${task.id}`,
        userTaskId: task.id,
        timestamp: new Date().toISOString(),
        workflowModuleId: name === 'withoutModule' ? 'module-without-files' : 'loan-approval',
        bpmnProcessId: 'loan_approval',
        taskDefinition: task.taskDefinition,
        title: { en: task.taskDefinition === 'assessRisk' ? 'Assess risk' : 'Check documents' },
        businessId: task.businessId,
        uiUriPath: '/',
        uiUriType: 'ES_MODULES',
        candidateGroups: ['RISK_ASSESSMENT'],
        details: { riskAssessment: `Risk of ${task.businessId}` },
      },
    });
    expect(answer.status(), await answer.text()).toBe(200);
  }
}

function serveTheBuild(framework: Framework, build: 1 | 2) {
  const current = join(workFolder, 'modules', framework, 'current');
  rmSync(current, { force: true });
  symlinkSync(`build-${build}`, current);
}

function buildIdOf(framework: Framework, build: 1 | 2) {
  const manifest = JSON.parse(readFileSync(join(workFolder, 'modules', framework, `build-${build}`, 'bc-manifest.json'), 'utf8')) as { buildTimestamp: string };
  return new Date(manifest.buildTimestamp).getTime().toString(36);
}

async function newTab(context: BrowserContext, line: Line) {
  const page = await context.newPage();
  if (line === 'slow') {
    const devTools = await context.newCDPSession(page);
    await devTools.send('Network.enable');
    await devTools.send('Network.emulateNetworkConditions', slowLine);
  }
  return page;
}

async function newContext(browser: Browser, baseURL: string) {
  const context = await browser.newContext({ ...devices['Desktop Chrome'], baseURL });
  await context.addInitScript(probeInThePage);
  expect((await context.request.post('/dev-shell/user/jane')).status()).toBe(200);
  return context;
}

const now = (page: Page) => page.evaluate(() => performance.now());

const waitFor = (page: Page, kind: 'form' | 'column', text: string | undefined, since: number) =>
  page.evaluate(
    ([wantedKind, wantedText, from]) =>
      (window as unknown as { probeOfTheLoading: { waitFor: (kind: string, text: string | undefined, since: number) => Promise<Appearance> } }).probeOfTheLoading.waitFor(
        wantedKind as string,
        wantedText as string | undefined,
        from as number,
      ),
    [kind, text, since] as const,
  );

const filesSince = (page: Page, since: number) =>
  page.evaluate(
    (from) =>
      (window as unknown as { probeOfTheLoading: { filesOfTheModule: (since: number) => { requests: number; bytes: number; manifestAskedAt?: number } } }).probeOfTheLoading.filesOfTheModule(from),
    since,
  );

async function stepOf(page: Page, since: number, shown: Appearance): Promise<Step> {
  const files = await filesSince(page, since);
  return {
    ms: shown.at - since,
    moduleMs: files.manifestAskedAt !== undefined ? shown.at - files.manifestAskedAt : undefined,
    kilobytes: Math.round(files.bytes / 102.4) / 10,
    requests: files.requests,
    elementName: shown.elementName,
  };
}

/** A whole page load: from the start of the navigation of the page to the form. */
async function openByAddress(page: Page, task: { id: string; businessId: string }) {
  await page.goto(`/tasks/${task.id}`, { waitUntil: 'commit' });
  const shown = await waitFor(page, 'form', task.businessId, 0);
  return stepOf(page, 0, shown);
}

/** A change of the route inside the page, as a link of the single-page application does it. */
async function changeTheRoute(page: Page, task: { id: string; businessId: string }) {
  const since = await page.evaluate((path) => {
    const startedAt = performance.now();
    history.pushState(null, '', path);
    dispatchEvent(new PopStateEvent('popstate'));
    return startedAt;
  }, `/tasks/${task.id}`);
  const shown = await waitFor(page, 'form', task.businessId, since);
  return stepOf(page, since, shown);
}

async function oneRun(browser: Browser, baseURL: string, framework: Framework, line: Line): Promise<Run> {
  serveTheBuild(framework, 1);
  const newBuildId = buildIdOf(framework, 2);

  // A: the first form, opened by its address with an empty cache.
  const contextA = await newContext(browser, baseURL);
  const pageA = await newTab(contextA, line);
  const firstForm: Run['firstForm'] = await openByAddress(pageA, tasks.assess1);
  if (line === 'local') {
    // The heap the module adds, in one page: a task page without a form, then the form by a change
    // of the route. The files come from the HTTP cache by now, which does not change the heap.
    const page = await newTab(contextA, line);
    await page.goto(`/tasks/${tasks.withoutModule.id}`);
    await expect(page.getByRole('alert')).toBeVisible();
    await page.waitForTimeout(500);
    const withoutModule = (await memoryAfterGarbageCollection(page)).usedHeap;
    await changeTheRoute(page, tasks.assess1);
    const withTheModule = (await memoryAfterGarbageCollection(page)).usedHeap;
    firstForm.heapOfTheModuleMb = Math.round(((withTheModule - withoutModule) / 1024 / 1024) * 100) / 100;
  }
  await contextA.close();

  // B: the list, then tasks from it, then inside one task tab.
  const contextB = await newContext(browser, baseURL);
  const list = await newTab(contextB, line);
  await list.goto('/tasks', { waitUntil: 'commit' });
  const listColumns = await stepOf(list, 0, await waitFor(list, 'column', undefined, 0));

  // A plain click on the title opens the task in a tab of its own (window.open). The probe opens the
  // tab itself, so the slow line holds for it from its first request.
  const taskTab = await newTab(contextB, line);
  const firstFormFromTheList = await openByAddress(taskTab, tasks.assess2);
  const otherKindInTheTab = await changeTheRoute(taskTab, tasks.check1);
  const sameKindInTheTab = await changeTheRoute(taskTab, tasks.check2);
  // The next task from the list, again in a tab of its own. Its files are all in the HTTP cache now.
  const otherTab = await newTab(contextB, line);
  const otherKindFromTheList = await openByAddress(otherTab, tasks.check1);
  await otherTab.close();
  await taskTab.reload({ waitUntil: 'commit' });
  const reload = await stepOf(taskTab, 0, await waitFor(taskTab, 'form', tasks.check2.businessId, 0));

  // A new build while the tab stays open. The clock moves past MANIFEST_RECHECK_MS, so the next ask
  // reads the manifest again.
  serveTheBuild(framework, 2);
  await taskTab.evaluate(() => ((window as unknown as { dateShiftOfTheProbe: number }).dateShiftOfTheProbe = 61_000));
  const newBuild = await changeTheRoute(taskTab, tasks.assess3);
  const newBuildInTheTab = { ...newBuild, isTheNewBuild: newBuild.elementName?.includes(newBuildId) ?? false };
  await contextB.close();
  serveTheBuild(framework, 1);

  return { firstForm, listColumns, firstFormFromTheList, otherKindFromTheList, otherKindInTheTab, sameKindInTheTab, reload, newBuildInTheTab };
}

function writeTheRuns(key: string, measured: Run[]) {
  mkdirSync(join(resultFile, '..'), { recursive: true });
  const earlier = existsSync(resultFile) ? (JSON.parse(readFileSync(resultFile, 'utf8')) as Record<string, Run[]>) : {};
  writeFileSync(resultFile, JSON.stringify({ ...earlier, [key]: measured }, null, 2));
}

for (const framework of frameworks as Framework[]) {
  for (const line of ['local', 'slow'] as Line[]) {
    for (const withGzip of [false, true]) {
      const key = `${framework} ${line} ${withGzip ? 'gzip' : 'plain'}`;
      test(`loading paths: ${key}`, async ({ browser, playwright }) => {
        const baseURL = `http://127.0.0.1:${portOf(framework, withGzip)}`;
        const request = await playwright.request.newContext();
        await reportTheTasks(baseURL, request);
        await request.dispose();
        const measured: Run[] = [];
        for (let run = 0; run < runs; run++) {
          measured.push(await oneRun(browser, baseURL, framework, line));
        }
        console.log(key, JSON.stringify(measured[measured.length - 1]));
        writeTheRuns(key, measured);
      });
    }
  }
}
