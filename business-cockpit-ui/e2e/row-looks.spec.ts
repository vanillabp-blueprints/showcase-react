import type { Locator, Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { expect, test } from './fixtures/login.ts';
import { forgetAllUserTasksAndCases, reportEndedUserTask, reportUserTask, suspendUserTask } from './fixtures/reports.ts';

const transparent = 'rgba(0, 0, 0, 0)';
// The values of `@acme/bc-theme/rows.css` in the light look.
const greyOfAnEndedRow = 'rgb(238, 238, 238)';
const lighterText = 'rgba(0, 0, 0, 0.6)';

function newBusinessId() {
  return `B-${randomUUID().slice(0, 8)}`;
}

function rowOf(page: Page, businessId: string) {
  return page.getByRole('table', { name: 'All tasks' }).locator('tbody tr').filter({ hasText: businessId });
}

async function lookOf(row: Locator) {
  return row.evaluate((element) => {
    const businessId = element.querySelector('td[data-column="businessId"]')!;
    const title = element.querySelector('td[data-column="title"] a')!;
    return {
      background: getComputedStyle(element).backgroundColor,
      text: getComputedStyle(businessId).color,
      weight: getComputedStyle(businessId).fontWeight,
      titleWeight: getComputedStyle(title).fontWeight,
      titleStruckThrough: getComputedStyle(title).textDecorationLine.includes('line-through'),
      cellStruckThrough: getComputedStyle(businessId).textDecorationLine.includes('line-through'),
    };
  });
}

test.beforeEach(async ({ page, loginAs }) => {
  await forgetAllUserTasksAndCases(page.request);
  await loginAs('jane');
});

test('TL-007 an unread row is bold', async ({ page }) => {
  const unread = newBusinessId();
  const read = newBusinessId();
  await reportUserTask(page.request, { businessId: unread, assignee: 'jane' });
  const readTask = await reportUserTask(page.request, { businessId: read, assignee: 'jane' });
  const marked = await page.request.patch(`/gui/api/v1/usertask/${readTask}/mark-as-read`);
  expect(marked.status()).toBe(200);

  await page.goto('/tasks');

  const unreadLook = await lookOf(rowOf(page, unread));
  expect(unreadLook.weight).toBe('700');
  expect(unreadLook.titleWeight).toBe('700');
  const readLook = await lookOf(rowOf(page, read));
  expect(readLook.weight).toBe('400');
  expect(readLook.titleWeight).toBe('400');
});

test('TL-023 a row looks as its state says', async ({ page }) => {
  const active = newBusinessId();
  const completed = newBusinessId();
  const cancelled = newBusinessId();
  const suspended = newBusinessId();
  const cancelledWhileSuspended = newBusinessId();
  await reportUserTask(page.request, { businessId: active, assignee: 'jane' });
  await reportEndedUserTask(page.request, { businessId: completed, assignee: 'jane' }, 'completed');
  await reportEndedUserTask(page.request, { businessId: cancelled, assignee: 'jane' }, 'cancelled');
  await suspendUserTask(page.request, await reportUserTask(page.request, { businessId: suspended, assignee: 'jane' }));
  const suspendedThenCancelled = await reportUserTask(page.request, { businessId: cancelledWhileSuspended, assignee: 'jane' });
  await suspendUserTask(page.request, suspendedThenCancelled);
  const cancelledReport = await page.request.post(`/bpms/api/v1_1/usertask/${suspendedThenCancelled}/cancelled`, {
    data: {
      id: `event-${randomUUID()}`, userTaskId: suspendedThenCancelled, timestamp: new Date().toISOString(), businessId: cancelledWhileSuspended,
      assignee: 'jane', bpmnProcessId: 'test-process', taskDefinition: 'check', title: { en: 'Check the order' }, uiUriPath: '/', uiUriType: 'ES_MODULES',
    },
  });
  expect(cancelledReport.status()).toBe(200);

  // Open rows: active with the normal look, suspended with lighter text.
  await page.goto('/tasks');
  const activeLook = await lookOf(rowOf(page, active));
  expect(activeLook.background).toBe(transparent);
  expect(activeLook.text).not.toBe(lighterText);
  expect(activeLook.titleStruckThrough).toBe(false);
  const suspendedLook = await lookOf(rowOf(page, suspended));
  expect(suspendedLook.background).toBe(transparent);
  expect(suspendedLook.text).toBe(lighterText);
  expect(suspendedLook.titleStruckThrough).toBe(false);

  // Closed rows: grey, and only the title of a cancelled one is struck through.
  await page.getByRole('group', { name: 'Show tasks' }).getByRole('button', { name: /^Closed/ }).click();
  await expect(rowOf(page, completed)).toBeVisible();
  const completedLook = await lookOf(rowOf(page, completed));
  expect(completedLook.background).toBe(greyOfAnEndedRow);
  expect(completedLook.text).toBe(activeLook.text);
  expect(completedLook.titleStruckThrough).toBe(false);
  const cancelledLook = await lookOf(rowOf(page, cancelled));
  expect(cancelledLook.background).toBe(greyOfAnEndedRow);
  expect(cancelledLook.titleStruckThrough).toBe(true);
  expect(cancelledLook.cellStruckThrough).toBe(false);
  // The end decides before the suspension: a task cancelled while suspended looks cancelled.
  const lookAfterBoth = await lookOf(rowOf(page, cancelledWhileSuspended));
  expect(lookAfterBoth).toEqual(cancelledLook);
  await expect(rowOf(page, cancelledWhileSuspended)).toHaveAttribute('data-row-state', 'cancelled');
});
