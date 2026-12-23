// Checks 4, 5 and 6 of "How you know it is done" against a running cockpit backend: a change that
// the workflow module reports shows in the open list without a reload, claiming and giving back
// work and the row shows it, and after a live update a filtered list shows only matching rows.
// It runs only when BC_COCKPIT_URL names the backend.

import { randomUUID } from 'node:crypto';
import type { Page } from '@playwright/test';
import { isANormal404 } from '../fixtures/console.ts';
import { expect, test } from '../fixtures/login.ts';
import { againstARunningCockpit, bpmsApiHeaders } from '../fixtures/target.ts';
import { forgetAllUserTasksAndCases, reportUserTask } from '../fixtures/reports.ts';

test.skip(!againstARunningCockpit, 'runs only against a running cockpit; set BC_COCKPIT_URL');

const newBusinessId = () => `B-${randomUUID().slice(0, 8)}`;
const rowOf = (page: Page, businessId: string) => page.locator('table[aria-label="All tasks"] tbody tr').filter({ hasText: businessId });
const cellOf = (page: Page, businessId: string, column: string) => rowOf(page, businessId).locator(`td[data-column="${column}"]`);

function errorsOf(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' && !isANormal404(message)) {
      errors.push(message.text());
    }
  });
  return errors;
}

/** The workflow module reports a change of the task, as it does after its own work. */
async function reportTheChange(page: Page, userTaskId: string, businessId: string, title: string) {
  const answer = await page.request.post(`/bpms/api/v1_1/usertask/${userTaskId}/updated`, {
    data: {
      id: `event-${randomUUID()}`,
      userTaskId,
      timestamp: new Date().toISOString(),
      workflowModuleId: 'test-module',
      bpmnProcessId: 'test-process',
      taskDefinition: 'check',
      uiUriPath: '/',
      uiUriType: 'ES_MODULES',
      businessId,
      title: { en: title },
      candidateGroups: [groupOfJohn],
    },
    headers: bpmsApiHeaders(),
  });
  expect(answer.status(), await answer.text()).toBe(200);
}

// john sees the test modules only. The blueprints registered loan-approval for the groups of jane,
// and its application does not run during this test.
const groupOfJohn = 'CUSTOMER_SERVICE';

test.beforeEach(async ({ request, loginAs }) => {
  // The rows of earlier specs would push the row of the test off the first page.
  await forgetAllUserTasksAndCases(request);
  await loginAs('john');
});

test('LIVE-002 against a running cockpit a change of the module shows in the open list without a reload', async ({ page }) => {
  const errors = errorsOf(page);
  const businessId = newBusinessId();
  const userTaskId = await reportUserTask(page.request, { businessId, title: { en: 'Check the order' }, candidateGroups: [groupOfJohn] });
  await page.goto('/tasks');
  await expect(rowOf(page, businessId)).toContainText('Check the order');
  let reloads = 0;
  page.on('load', () => (reloads += 1));

  await reportTheChange(page, userTaskId, businessId, 'Check the order again');
  await expect(rowOf(page, businessId)).toContainText('Check the order again', { timeout: 15_000 });
  await expect(rowOf(page, businessId)).toHaveAttribute('data-row-marker', 'UPDATED');
  expect(reloads).toBe(0);
  expect(errors).toEqual([]);
});

test('ACT-001 ACT-003 against a running cockpit claiming and giving back show in the row', async ({ page }) => {
  const errors = errorsOf(page);
  const businessId = newBusinessId();
  await reportUserTask(page.request, { businessId, candidateGroups: [groupOfJohn] });
  await page.goto('/tasks');
  const assignee = cellOf(page, businessId, 'assignee');

  await cellOf(page, businessId, 'id').getByRole('checkbox').check();
  await page.getByRole('toolbar', { name: 'Tools' }).getByRole('button', { name: 'Claim' }).click();
  await expect(assignee.locator('[data-claimed-by-me="true"]')).toBeVisible();
  await expect(assignee).toContainText('Doe, J.');

  await assignee.hover();
  await assignee.getByRole('checkbox', { name: 'Claim Check the order' }).click();
  await expect(assignee.locator('[data-claimed-by-me="false"]')).toBeVisible();
  await expect(assignee).not.toContainText('Doe, J.');
  expect(errors).toEqual([]);
});

test('SRCH-001 LIVE-018 against a running cockpit the search reads business data and a live update keeps the filter', async ({ page }) => {
  const errors = errorsOf(page);
  const word = `word${randomUUID().slice(0, 6)}`;
  const matching = newBusinessId();
  const other = newBusinessId();
  // The full-text search reads the business data the module reported.
  await reportUserTask(page.request, { businessId: matching, detailsFulltextSearch: `Anna Meier ${word}`, candidateGroups: [groupOfJohn] });
  const otherId = await reportUserTask(page.request, { businessId: other, detailsFulltextSearch: 'Bert Huber', candidateGroups: [groupOfJohn] });
  await page.goto('/tasks');
  const searchField = page.getByRole('toolbar', { name: 'Tools' }).getByRole('combobox', { name: 'Search' });
  await searchField.fill(word);
  await searchField.press('Enter');
  await expect(rowOf(page, matching)).toBeVisible();
  await expect(rowOf(page, other)).toHaveCount(0);

  // The other task changes while the user looks at the filtered list. It still does not match.
  await reportTheChange(page, otherId, other, 'Another task, changed');
  await page.waitForTimeout(3000);
  await expect(rowOf(page, matching)).toBeVisible();
  await expect(rowOf(page, other)).toHaveCount(0);
  expect(errors).toEqual([]);
});
