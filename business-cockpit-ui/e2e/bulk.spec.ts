import type { Page, Request } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { expect, test } from './fixtures/login.ts';
import { scrollToTheRow, waitUntilEveryRowHasItsData } from './fixtures/lists.ts';
import { forgetAllUserTasksAndCases, reportBulkData, reportUserTask, suspendUserTask } from './fixtures/reports.ts';

const bpmsApiBasePath = '/bpms/api/v1_1';

function newBusinessId() {
  return `B-${randomUUID().slice(0, 8)}`;
}

// Found by its label, not by its role: while the details of a tool are open, the rest of the page
// is hidden from the accessibility tree.
function listOf(page: Page, name = 'All tasks') {
  return page.locator(`table[aria-label="${name}"]`);
}

function rowOf(page: Page, businessId: string, listName?: string) {
  return listOf(page, listName).locator('tbody tr').filter({ hasText: businessId });
}

function selectionCheckboxOf(page: Page, businessId: string, listName?: string) {
  return rowOf(page, businessId, listName).locator('td[data-column="id"]').getByRole('checkbox');
}

function toolbarOf(page: Page) {
  return page.getByRole('toolbar', { name: 'Tools' });
}

// The task as the server keeps it, read by the logged-in user of the page.
async function taskOnTheServer(page: Page, userTaskId: string) {
  const answer = await page.request.get(`/gui/api/v1/usertask/${userTaskId}`);
  expect(answer.status()).toBe(200);
  return answer.json() as Promise<{
    assignee?: { id: string };
    candidateUsers?: Array<{ id: string }>;
    note?: string;
    read?: string;
    followUpDate?: string;
  }>;
}

// The details of the tool, with the person chosen.
async function proposeToMary(page: Page) {
  const details = page.getByRole('dialog', { name: 'Propose to' });
  await details.getByLabel('Person').fill('mary');
  await page.getByRole('option', { name: 'Mary Doe' }).click();
  await details.getByRole('button', { name: 'Propose to' }).click();
}

async function writeTheNote(page: Page, text: string) {
  const details = page.getByRole('dialog', { name: 'Note' });
  await details.getByLabel('Note').fill(text);
  await details.getByRole('button', { name: 'Save note' }).click();
}

// The ids each action request of the page names, by the path it went to.
function recordActionRequests(page: Page) {
  const requests: Array<{ path: string; ids: string[] }> = [];
  page.on('request', (request: Request) => {
    const path = new URL(request.url()).pathname;
    const isAnAction = /\/usertask\/(?:([^/]+)\/)?(claim|assign|note|follow-up-date|mark-as-read)$/.exec(path);
    if (!isAnAction || request.method() === 'GET') {
      return;
    }
    const body = request.postDataJSON() as { userTaskIds?: string[] } | undefined;
    const ids = isAnAction[1] ? [isAnAction[1]] : (body?.userTaskIds ?? []);
    requests.push({ path: path.replace(/^\/gui\/api\/v1/, ''), ids });
  });
  return requests;
}

// The BPMS completed the task, as a module reports the end: with the whole task.
async function completeUserTask(page: Page, userTaskId: string, businessId: string) {
  const answer = await page.request.post(`${bpmsApiBasePath}/usertask/${userTaskId}/completed`, {
    data: {
      id: `event-${randomUUID()}`,
      userTaskId,
      timestamp: new Date().toISOString(),
      workflowModuleId: 'test-module',
      bpmnProcessId: 'test-process',
      taskDefinition: 'check',
      title: { en: 'Check the order', de: 'Bestellung prüfen' },
      uiUriPath: '/',
      uiUriType: 'ES_MODULES',
      businessId,
      candidateGroups: ['LOAN_OFFICERS'],
    },
  });
  expect(answer.status(), await answer.text()).toBe(200);
}

// A fault in the browser shows as an error in its console, also when the screen looks right.
let errorsInTheConsole: string[] = [];

test.beforeEach(async ({ page, loginAs }) => {
  errorsInTheConsole = [];
  page.on('console', (message) => {
    // A setting the user never wrote answers 404, and Chromium logs that answer as an error. It is
    // the normal answer for a new user, so only this line is left out.
    const isASettingNobodyWrote = message.location().url.includes('/app/current-user/settings/') && message.text().includes('404');
    if (message.type() === 'error' && !isASettingNobodyWrote) {
      errorsInTheConsole.push(message.text());
    }
  });
  page.on('pageerror', (error) => errorsInTheConsole.push(error.message));
  await forgetAllUserTasksAndCases(page.request);
  await loginAs('jane');
});

test.afterEach(() => {
  expect(errorsInTheConsole).toEqual([]);
});

test('TL-019 the selected tasks are acted on with the bulk actions of the interview', async ({ page }) => {
  const businessIds = [newBusinessId(), newBusinessId(), newBusinessId()];
  const userTaskIds: string[] = [];
  for (const businessId of businessIds) {
    userTaskIds.push(await reportUserTask(page.request, { businessId, candidateGroups: ['LOAN_OFFICERS'] }));
  }
  const requests = recordActionRequests(page);
  await page.goto('/tasks');
  for (const businessId of businessIds) {
    await selectionCheckboxOf(page, businessId).check();
  }
  const toolbar = toolbarOf(page);

  // The tools of the interview: claim, propose, read and unread, follow-up and note. Give back is
  // no bulk action.
  for (const tool of ['Claim', 'Propose to', 'Mark as read', 'Mark as unread', 'Follow-up', 'Note']) {
    await expect(toolbar.getByRole('button', { name: tool })).toBeEnabled();
  }
  await expect(toolbar.getByRole('button', { name: /give back/i })).toHaveCount(0);

  await toolbar.getByRole('button', { name: 'Claim' }).click();
  await expect(rowOf(page, businessIds[2]).locator('td[data-column="assignee"]')).toContainText('Jane');

  await toolbar.getByRole('button', { name: 'Propose to' }).click();
  await proposeToMary(page);
  await expect(page.getByRole('dialog', { name: 'Propose to' })).toHaveCount(0);

  await toolbar.getByRole('button', { name: 'Mark as read' }).click();
  await expect(rowOf(page, businessIds[2])).toHaveAttribute('data-unread', 'false');

  await toolbar.getByRole('button', { name: 'Note' }).click();
  await writeTheNote(page, 'Checked together');
  await expect(rowOf(page, businessIds[2]).locator('td[data-column="notes"]')).not.toBeEmpty();

  for (const userTaskId of userTaskIds) {
    const task = await taskOnTheServer(page, userTaskId);
    expect(task.assignee?.id).toBe('jane');
    expect(task.candidateUsers?.map(({ id }) => id)).toContain('mary');
    expect(task.read).toBeTruthy();
    expect(task.note).toBe('Checked together');
  }
  // Claim, propose, read and note each send one request in the list form for all three tasks.
  for (const path of ['/usertask/claim', '/usertask/assign', '/usertask/mark-as-read', '/usertask/note']) {
    const requestsOfTheAction = requests.filter((request) => request.path === path);
    expect(requestsOfTheAction, path).toHaveLength(1);
    expect([...requestsOfTheAction[0].ids].sort(), path).toEqual([...userTaskIds].sort());
  }
});

test('TL-019 the selection stays when its rows leave the window of loaded rows', async ({ page }) => {
  await reportBulkData(page.request, 3_000, 0);
  const requests = recordActionRequests(page);
  await page.goto('/tasks');
  await waitUntilEveryRowHasItsData(page);

  const firstRow = listOf(page).locator('tbody tr[aria-rowindex="2"]');
  const businessIdOfTheFirst = (await firstRow.locator('td').nth(1).innerText()).trim();
  await firstRow.locator('td[data-column="id"]').getByRole('checkbox').check();
  // Far down the list, so the first page has left the window.
  await scrollToTheRow(page, 2_000);
  await waitUntilEveryRowHasItsData(page);
  await expect(rowOf(page, businessIdOfTheFirst)).toHaveCount(0);
  const rowFarDown = listOf(page).locator('tbody tr[data-row-id]').nth(5);
  const businessIdFarDown = (await rowFarDown.locator('td').nth(1).innerText()).trim();
  await rowFarDown.locator('td[data-column="id"]').getByRole('checkbox').check();

  await toolbarOf(page).getByRole('button', { name: 'Mark as read' }).click();

  await expect.poll(() => requests.length).toBe(1);
  expect(requests[0].path).toBe('/usertask/mark-as-read');
  expect(requests[0].ids).toHaveLength(2);
  expect(businessIdOfTheFirst).not.toBe(businessIdFarDown);
  // Back at the top, the first row is still selected.
  await scrollToTheRow(page, 0);
  await waitUntilEveryRowHasItsData(page);
  await expect(rowOf(page, businessIdOfTheFirst)).toHaveAttribute('aria-selected', 'true');
});

test('TL-031 switching to another list drops the selection', async ({ page }) => {
  const businessId = newBusinessId();
  await reportUserTask(page.request, { businessId, assignee: 'jane' });
  await page.goto('/tasks');
  await selectionCheckboxOf(page, businessId).check();
  await expect(toolbarOf(page).getByRole('button', { name: 'Claim' })).toBeEnabled();

  const header = page.getByRole('banner');
  await header.getByRole('button', { name: /^My tasks/ }).click();
  await expect(selectionCheckboxOf(page, businessId, 'My tasks')).not.toBeChecked();
  await selectionCheckboxOf(page, businessId, 'My tasks').check();
  await header.getByRole('button', { name: /^All tasks/ }).click();

  await expect(selectionCheckboxOf(page, businessId)).not.toBeChecked();
  for (const tool of ['Claim', 'Propose to', 'Mark as read', 'Mark as unread', 'Follow-up', 'Note']) {
    await expect(toolbarOf(page).getByRole('button', { name: tool })).toBeDisabled();
  }
});

test.describe('ACT-018 a bulk action with ended or suspended tasks asks first', () => {
  // An open task, one that ends and one that is suspended while the user looks at the list. The
  // list keeps the ended row, because it ended after the list started.
  async function aSelectionWithAnEndedAndASuspendedTask(page: Page) {
    const [open, ended, suspended] = [newBusinessId(), newBusinessId(), newBusinessId()];
    const ids = {
      open: await reportUserTask(page.request, { businessId: open, candidateGroups: ['LOAN_OFFICERS'] }),
      ended: await reportUserTask(page.request, { businessId: ended, candidateGroups: ['LOAN_OFFICERS'] }),
      suspended: await reportUserTask(page.request, { businessId: suspended, candidateGroups: ['LOAN_OFFICERS'] }),
    };
    await page.goto('/tasks');
    await expect(rowOf(page, suspended)).toBeVisible();
    await completeUserTask(page, ids.ended, ended);
    await suspendUserTask(page.request, ids.suspended);
    await expect(rowOf(page, ended)).toHaveAttribute('data-row-state', 'completed');
    await expect(rowOf(page, suspended)).toHaveAttribute('data-row-state', 'suspended');
    for (const businessId of [open, ended, suspended]) {
      await selectionCheckboxOf(page, businessId).check();
    }
    return ids;
  }

  const question = (page: Page) => page.getByRole('dialog', { name: 'Ended or suspended tasks' });

  test('ACT-018 a claim asks, and on yes leaves out the ended and the suspended tasks', async ({ page }) => {
    const ids = await aSelectionWithAnEndedAndASuspendedTask(page);
    const requests = recordActionRequests(page);

    await toolbarOf(page).getByRole('button', { name: 'Claim' }).click();
    await expect(question(page)).toContainText('The selection also holds ended or suspended tasks. Claim all but these?');
    await question(page).getByRole('button', { name: 'Yes' }).click();

    await expect.poll(() => requests.length).toBe(1);
    expect(requests[0]).toEqual({ path: `/usertask/${ids.open}/claim`, ids: [ids.open] });
    expect((await taskOnTheServer(page, ids.open)).assignee?.id).toBe('jane');
  });

  test('ACT-018 a claim answered with no sends nothing', async ({ page }) => {
    await aSelectionWithAnEndedAndASuspendedTask(page);
    const requests = recordActionRequests(page);

    await toolbarOf(page).getByRole('button', { name: 'Claim' }).click();
    await question(page).getByRole('button', { name: 'No' }).click();

    await expect(question(page)).toHaveCount(0);
    await page.waitForTimeout(500);
    expect(requests).toEqual([]);
  });

  test('ACT-018 the question is translated', async ({ page }) => {
    await aSelectionWithAnEndedAndASuspendedTask(page);
    // The burger icon is the last button of the header, whatever its label in the language.
    await page.getByRole('banner').getByRole('button').last().click();
    await page.getByRole('navigation').getByRole('button', { name: 'Deutsch' }).click();
    await page.keyboard.press('Escape');

    await page.getByRole('toolbar', { name: 'Werkzeuge' }).getByRole('button', { name: 'Übernehmen' }).click();

    const questionInGerman = page.getByRole('dialog', { name: 'Beendete oder angehaltene Aufgaben' });
    await expect(questionInGerman).toContainText('Die Auswahl enthält auch beendete oder angehaltene Aufgaben. Alle anderen übernehmen?');
    await questionInGerman.getByRole('button', { name: 'Nein' }).click();
  });

  test('ACT-018 a proposal asks, worded for proposing, and leaves out the ended and the suspended tasks', async ({ page }) => {
    const ids = await aSelectionWithAnEndedAndASuspendedTask(page);
    const requests = recordActionRequests(page);

    await toolbarOf(page).getByRole('button', { name: 'Propose to' }).click();
    await proposeToMary(page);
    await expect(question(page)).toContainText('Propose all but these?');
    await question(page).getByRole('button', { name: 'Yes' }).click();

    await expect.poll(() => requests.length).toBe(1);
    expect(requests[0].ids).toEqual([ids.open]);
  });

  test('ACT-018 follow-up and note leave out the ended tasks without a question and go out for the suspended ones', async ({ page }) => {
    const ids = await aSelectionWithAnEndedAndASuspendedTask(page);
    const requests = recordActionRequests(page);

    await toolbarOf(page).getByRole('button', { name: 'Note' }).click();
    await writeTheNote(page, 'Later');
    await expect.poll(() => requests.length).toBe(1);
    await expect(question(page)).toHaveCount(0);
    expect([...requests[0].ids].sort()).toEqual([ids.open, ids.suspended].sort());

    await toolbarOf(page).getByRole('button', { name: 'Follow-up' }).click();
    const details = page.getByRole('dialog', { name: 'Follow-up' });
    await details.getByLabel('Follow-up on').fill('2027-01-15');
    await details.getByRole('button', { name: 'Set follow-up' }).click();
    await expect.poll(() => requests.length).toBe(3);
    await expect(question(page)).toHaveCount(0);
    expect(requests.slice(1).flatMap(({ ids: idsOfTheRequest }) => idsOfTheRequest).sort()).toEqual([ids.open, ids.suspended].sort());
  });

  test('ACT-018 read and unread go out for all selected tasks without a question', async ({ page }) => {
    const ids = await aSelectionWithAnEndedAndASuspendedTask(page);
    const requests = recordActionRequests(page);

    await toolbarOf(page).getByRole('button', { name: 'Mark as read' }).click();

    await expect.poll(() => requests.length).toBe(1);
    await expect(question(page)).toHaveCount(0);
    expect([...requests[0].ids].sort()).toEqual([ids.open, ids.ended, ids.suspended].sort());
  });
});
