// The barrier of the cockpit over the page of a task. Claiming is hard (`Q-CLAIM`), so an open task
// waits under the barrier until the user claims it, and a suspended task waits until it is active
// again. The user still reads the form and scrolls each area, but nothing reaches the form.
import type { Page } from '@playwright/test';
import { isANormal404 } from './fixtures/console.ts';
import { expect, test } from './fixtures/login.ts';
import { forgetModule, moduleTester, reactModule, registerModule } from './fixtures/modules.ts';
import { forgetAllUserTasksAndCases, reportEndedUserTask, reportUserTask, suspendUserTask, type UserTaskReport } from './fixtures/reports.ts';

test.beforeEach(async ({ request, loginAs }) => {
  await forgetAllUserTasksAndCases(request);
  await registerModule(request, reactModule.id);
  await loginAs(moduleTester);
});

test.afterEach(async ({ request }) => {
  await forgetModule(request, reactModule.id);
});

/** Collects every console error and every uncaught error of the page, except the normal 404 of an unwritten setting. */
function errorsOf(page: Page) {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error' && !isANormal404(message)) errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}

const areas = ['body', 'information', 'actions'];

const taskOfTheReactModule = (more: UserTaskReport = {}): UserTaskReport => ({
  workflowModuleId: reactModule.id,
  candidateGroups: ['CUSTOMER_SERVICE'],
  title: { en: 'Assess the risk' },
  bpmnProcessId: reactModule.process,
  taskDefinition: reactModule.task,
  ...more,
});

async function openTheTask(page: Page, userTaskId: string) {
  await page.goto(`/tasks/${userTaskId}`);
  await expect(page.getByTestId('task-title')).toHaveText('Assess the risk');
}

const area = (page: Page, name: string) => page.locator(`[data-testid="task-form"] section[data-bc-area="${name}"]`);
/** The web component of the module in the area, the host element of its shadow root. */
const partIn = (page: Page, name: string) => area(page, name).locator(':scope > :not([data-bc-barrier])');
const barrierIn = (page: Page, name: string) => area(page, name).locator(':scope > [data-bc-barrier]');
const claimNote = (page: Page) => page.getByText('Claim the task in the header to work on it.');
const suspendedNote = (page: Page) => page.getByText('This task is suspended. It cannot be worked on until it is active again.');

/** Whether the barrier lies over every area: a layer in each area, and `inert` on each web component. */
async function isUnderTheBarrier(page: Page) {
  for (const name of areas) {
    if ((await barrierIn(page, name).count()) !== 1) return false;
    if (!(await partIn(page, name).evaluate((part) => (part as HTMLElement).inert))) return false;
  }
  return true;
}

async function hasNoBarrier(page: Page) {
  await expect(page.locator('[data-bc-barrier]')).toHaveCount(0);
  for (const name of areas) {
    expect(await partIn(page, name).evaluate((part) => (part as HTMLElement).inert)).toBe(false);
  }
}

/** Puts content of this height into the shadow root of the web component of the area. */
async function makeTheAreaLong(page: Page, name: string, height: number) {
  await partIn(page, name).evaluate((part, height) => {
    const tallBlock = document.createElement('div');
    tallBlock.style.height = `${height}px`;
    part.shadowRoot!.appendChild(tallBlock);
  }, height);
}

/** Clicks the middle of the "Complete" button of the form with the mouse, wherever it lies on the screen. */
async function clickOnComplete(page: Page) {
  const box = (await page.getByTestId('complete').boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

/**
 * Whether the focus is on a web component of the module or inside it. The area around it is the
 * cockpit's own scroll container: a browser may focus it to scroll it with the keyboard.
 */
const isTheFocusInTheForm = (page: Page) => page.evaluate(() => document.activeElement?.closest('[data-testid="task-form"] section[data-bc-area] > *') != null);

const scrollTopOf = (page: Page, name: string) => area(page, name).evaluate((element) => element.scrollTop);

/** Proves that the area scrolls with the mouse wheel, although the barrier lies over it. */
async function expectTheWheelToScroll(page: Page, name: string) {
  await area(page, name).evaluate((element) => element.scrollTo(0, 0));
  await area(page, name).hover();
  await page.mouse.wheel(0, 600);
  await expect.poll(() => scrollTopOf(page, name), `the mouse wheel scrolls ${name}`).toBeGreaterThan(0);
}

/** Proves that a finger scrolls the area, although the barrier lies over it. */
async function expectTouchToScroll(page: Page, name: string) {
  await area(page, name).evaluate((element) => element.scrollTo(0, 0));
  const box = (await area(page, name).boundingBox())!;
  const touch = await page.context().newCDPSession(page);
  await touch.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  // A finger moves up over the area, in small steps as a real finger does.
  const x = Math.round(box.x + box.width / 2);
  const fingerAt = [0.8, 0.65, 0.5, 0.35, 0.2].map((share) => Math.round(box.y + box.height * share));
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: fingerAt[0] }] });
  for (const y of fingerAt.slice(1)) {
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
  }
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect.poll(() => scrollTopOf(page, name), `touch scrolls ${name}`).toBeGreaterThan(0);
  await touch.detach();
}

test('TF-035 the barrier lies over an unclaimed task and sets inert', async ({ page }) => {
  const errors = errorsOf(page);
  const openTask = await reportUserTask(page.request, taskOfTheReactModule());
  const taskOfAColleague = await reportUserTask(page.request, taskOfTheReactModule({ assignee: 'jane' }));
  const endedTask = await reportEndedUserTask(page.request, taskOfTheReactModule(), 'completed');

  for (const userTaskId of [openTask, taskOfAColleague]) {
    await openTheTask(page, userTaskId);
    await expect.poll(() => isUnderTheBarrier(page)).toBe(true);
    await expect(claimNote(page)).toBeVisible();

    // A click lands on the layer and does not reach the form.
    await clickOnComplete(page);
    await expect(page.getByTestId('approve')).toBeDisabled();
    // Neither does the keyboard: the Tab key never brings the focus into the form.
    await page.getByRole('banner').getByRole('button', { name: 'Claim' }).focus();
    for (let press = 0; press < 20; press += 1) {
      await page.keyboard.press('Tab');
      expect(await isTheFocusInTheForm(page)).toBe(false);
    }
  }

  // Nobody can claim an ended task, so its page has no barrier.
  await openTheTask(page, endedTask);
  await expect(page.getByTestId('approve')).toBeVisible();
  await hasNoBarrier(page);
  await expect(claimNote(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('TF-030 under the barrier the content stays readable and scrollable', async ({ page }) => {
  const userTaskId = await reportUserTask(page.request, taskOfTheReactModule());
  await openTheTask(page, userTaskId);
  await expect.poll(() => isUnderTheBarrier(page)).toBe(true);

  // Readable: the form shows through the layer, which is only half transparent.
  await expect(page.getByTestId('task-title')).toBeVisible();
  const layer = await barrierIn(page, 'body').evaluate((element) => getComputedStyle(element).backgroundColor);
  const opacity = Number(layer.match(/rgba\(.*, ([\d.]+)\)/)?.[1] ?? 1);
  expect(opacity).toBeGreaterThan(0);
  expect(opacity).toBeLessThanOrEqual(0.5);

  // Each area scrolls with the mouse wheel and by touch, and the layer covers the whole content.
  const longAreas = [
    ['body', 3000],
    ['information', 2000],
    ['actions', 2000],
  ] as const;
  for (const [name, height] of longAreas) {
    await makeTheAreaLong(page, name, height);
    const [layerHeight, contentHeight] = await area(page, name).evaluate((element) => [element.querySelector('[data-bc-barrier]')!.getBoundingClientRect().height, element.scrollHeight]);
    // `scrollHeight` is a whole number of pixels, the height of the layer is not.
    expect(Math.abs(layerHeight - contentHeight)).toBeLessThan(1);
    await expectTheWheelToScroll(page, name);
  }
  // Touch comes last: the browser takes touch input only while it emulates a touch screen.
  for (const [name] of longAreas) {
    await expectTouchToScroll(page, name);
  }
});

test('TF-031 after the claim the barrier goes without a reload', async ({ page }) => {
  const errors = errorsOf(page);
  const userTaskId = await reportUserTask(page.request, taskOfTheReactModule());
  await openTheTask(page, userTaskId);
  await expect.poll(() => isUnderTheBarrier(page)).toBe(true);
  expect(await partIn(page, 'body').evaluate((part) => (part as unknown as { userTask: { assignee?: unknown } }).userTask.assignee)).toBeUndefined();
  // A mark on the page and on the web component shows that neither is drawn again.
  await page.evaluate(() => ((window as unknown as { notReloaded: boolean }).notReloaded = true));
  await partIn(page, 'body').evaluate((part) => (part.dataset.drawnOnce = 'yes'));

  await page.getByRole('banner').getByRole('button', { name: 'Claim' }).click();

  await expect.poll(() => page.locator('[data-bc-barrier]').count()).toBe(0);
  await hasNoBarrier(page);
  await expect(claimNote(page)).toHaveCount(0);
  for (const name of areas) {
    await expect.poll(() => partIn(page, name).evaluate((part) => (part as unknown as { userTask: { assignee?: { id: string } } }).userTask.assignee?.id)).toBe(moduleTester);
  }
  expect(await partIn(page, 'body').getAttribute('data-drawn-once')).toBe('yes');
  expect(await page.evaluate(() => (window as unknown as { notReloaded?: boolean }).notReloaded)).toBe(true);
  // The form works now.
  await page.getByTestId('complete').click();
  await expect(page.getByTestId('approve')).toBeEnabled();
  expect(errors).toEqual([]);
});

test('TF-038 the cockpit never disables the inputs of a form', async ({ page }) => {
  const userTaskId = await reportUserTask(page.request, taskOfTheReactModule());
  await openTheTask(page, userTaskId);
  await expect.poll(() => isUnderTheBarrier(page)).toBe(true);

  // Under the barrier the inputs of the form are as the form draws them: the cockpit adds no read-only
  // flag and disables nothing. The barrier is all it lays over the form.
  await expect(page.getByTestId('complete')).toBeEnabled();
  await expect(page.getByTestId('second-opinion')).toBeEnabled();
  for (const name of areas) {
    const part = partIn(page, name);
    for (const attribute of ['disabled', 'readonly', 'aria-disabled', 'aria-readonly']) {
      expect(await part.getAttribute(attribute), `${name} ${attribute}`).toBeNull();
    }
    expect(await part.evaluate((element) => ['readOnly', 'readonly', 'disabled'].filter((name) => name in element))).toEqual([]);
    // The only things below the area are the web component and the layer of the barrier.
    expect(await area(page, name).evaluate((element) => [...element.children].map((child) => (child.hasAttribute('data-bc-barrier') ? 'barrier' : 'part')))).toEqual(['part', 'barrier']);
  }

  // The form decides from `userTask` and `currentUser`: both are there for it.
  const given = await partIn(page, 'body').evaluate((part) => {
    const { userTask, currentUser } = part as unknown as { userTask: { id: string }; currentUser: { id: string } };
    return { userTask: userTask.id, currentUser: currentUser.id };
  });
  expect(given).toEqual({ userTask: userTaskId, currentUser: moduleTester });
});

test('TF-043 a suspended task gets the barrier with a note', async ({ page }) => {
  // The user holds the task, so only the suspension lays the barrier.
  const userTaskId = await reportUserTask(page.request, taskOfTheReactModule({ assignee: moduleTester }));
  await suspendUserTask(page.request, userTaskId);
  await openTheTask(page, userTaskId);

  await expect.poll(() => isUnderTheBarrier(page)).toBe(true);
  await expect(suspendedNote(page)).toBeVisible();
  await expect(claimNote(page)).toHaveCount(0);
  await expect(page.getByTestId('task-title')).toBeVisible();
  await makeTheAreaLong(page, 'body', 3000);
  await expectTheWheelToScroll(page, 'body');
  await clickOnComplete(page);
  await expect(page.getByTestId('approve')).toBeDisabled();
  await page.getByRole('banner').getByRole('textbox').first().focus();
  for (let press = 0; press < 20; press += 1) {
    await page.keyboard.press('Tab');
    expect(await isTheFocusInTheForm(page)).toBe(false);
  }
  await expectTouchToScroll(page, 'body');

  // A task that was cancelled while it was suspended has ended: no barrier.
  const cancelledTask = await reportUserTask(page.request, taskOfTheReactModule({ assignee: moduleTester }));
  await suspendUserTask(page.request, cancelledTask);
  const cancelled = await page.request.post(`/bpms/api/v1_1/usertask/${cancelledTask}/cancelled`, {
    data: { id: `event-${cancelledTask}`, userTaskId: cancelledTask, timestamp: new Date().toISOString(), ...taskOfTheReactModule({ assignee: moduleTester }), uiUriPath: '/', uiUriType: 'ES_MODULES' },
  });
  expect(cancelled.status()).toBe(200);
  await openTheTask(page, cancelledTask);
  await expect(page.getByTestId('approve')).toBeVisible();
  await hasNoBarrier(page);
  await expect(suspendedNote(page)).toHaveCount(0);
});

test('TF-044 an activated task loses the barrier of the suspension', async ({ page }) => {
  const errors = errorsOf(page);
  const heldTask = await reportUserTask(page.request, taskOfTheReactModule({ assignee: moduleTester }));
  await suspendUserTask(page.request, heldTask);
  await openTheTask(page, heldTask);
  await expect(suspendedNote(page)).toBeVisible();
  await page.evaluate(() => ((window as unknown as { notReloaded: boolean }).notReloaded = true));

  // The BPMS activates the task: the page reads it again and sets `userTask` without `suspendedAt`.
  await suspendUserTask(page.request, heldTask, false);
  await expect(suspendedNote(page)).toHaveCount(0);
  await hasNoBarrier(page);
  for (const name of areas) {
    await expect.poll(() => partIn(page, name).evaluate((part) => 'suspendedAt' in (part as unknown as { userTask: object }).userTask)).toBe(false);
  }
  expect(await page.evaluate(() => (window as unknown as { notReloaded?: boolean }).notReloaded)).toBe(true);

  // With hard claiming, a task the user has not claimed keeps the barrier of the claim.
  const openTask = await reportUserTask(page.request, taskOfTheReactModule());
  await suspendUserTask(page.request, openTask);
  await openTheTask(page, openTask);
  await expect(suspendedNote(page)).toBeVisible();
  await suspendUserTask(page.request, openTask, false);
  await expect(claimNote(page)).toBeVisible();
  await expect(suspendedNote(page)).toHaveCount(0);
  expect(await isUnderTheBarrier(page)).toBe(true);
  expect(errors).toEqual([]);
});
