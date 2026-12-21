// The dev shells for the module developers: one per framework of Q-MODULE-FRAMEWORKS, each running
// the test module of its framework from source against the simulator.

import { expect, test, type Page } from '@playwright/test';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { forgetModule, registerModule } from './fixtures/modules.ts';
import {
  chooseTheLanguage,
  chooseTheUser,
  collectConsoleErrors,
  devShells,
  devShellTester,
  layoutOfThePage,
  openTheDevShell,
  packageJsonOf,
  pickTheEntry,
  reportUserTaskOfTheModule,
  reportWorkflowOfTheModule,
} from './fixtures/devShells.ts';

test('DS-001 there is one dev shell per framework', async ({ page }) => {
  // Q-MODULE-FRAMEWORKS: React, Vue and Angular.
  expect(devShells.map(({ framework }) => framework)).toEqual(['react', 'vue', 'angular']);
  for (const devShell of devShells) {
    const packageJson = packageJsonOf(devShell);
    expect(packageJson.name).toBe(`@acme/bc-dev-shell-${devShell.framework}`);
    const framework = { react: 'react', vue: 'vue', angular: '@angular/core' }[devShell.framework];
    expect(Object.keys(packageJson.peerDependencies ?? {}), `${packageJson.name} has its framework as a peer`).toContain(framework);
    await openTheDevShell(page, devShell);
    await expect(page.getByTestId('parts-of-the-module'), `the ${devShell.framework} dev shell lists the parts of its module`).toContainText(
      devShell.module.id.replace(/-module$/, ''),
    );
  }
});

for (const devShell of devShells) {
  test.describe(`the ${devShell.framework} dev shell`, () => {
    test('DS-002 the dev shell imports the components and swaps them while typing', async ({ page }) => {
      const errors = collectConsoleErrors(page);
      const requestsToTheModule: string[] = [];
      page.on('request', (request) => request.url().includes('/wm/') && requestsToTheModule.push(request.url()));
      const title = `Swap while typing ${devShell.framework} ${Date.now()}`;
      const userTaskId = await reportUserTaskOfTheModule(page, devShell, title);
      await openTheDevShell(page, devShell);
      await chooseTheUser(page, devShellTester);
      await page.goto(`${devShell.address}/tasks/${userTaskId}`);
      const part = page.getByTestId('dev-shell-page');
      await expect(part.getByText(title)).toBeVisible();

      const original = readFileSync(devShell.edit.file, 'utf8');
      expect(original, 'the component file holds the text the test changes').toContain(devShell.edit.from);
      try {
        writeFileSync(devShell.edit.file, original.replace(devShell.edit.from, devShell.edit.to));
        // No reload by the test: the dev server swaps the component.
        await expect(part.getByText(devShell.edit.shows)).toBeVisible({ timeout: 30_000 });
      } finally {
        writeFileSync(devShell.edit.file, original);
      }
      await expect(part.getByText(devShell.edit.shows)).toHaveCount(0, { timeout: 30_000 });
      expect(requestsToTheModule, 'the dev shell loads no built visual entry of the module').toEqual([]);
      expect(errors).toEqual([]);
    });

    test('DS-003 the dev shell shows real data of the simulator', async ({ page }) => {
      const errors = collectConsoleErrors(page);
      const title = `Real data ${devShell.framework} ${Date.now()}`;
      const userTaskId = await reportUserTaskOfTheModule(page, devShell, title);
      await openTheDevShell(page, devShell);
      await chooseTheUser(page, devShellTester);
      const userTaskAnswered = page.waitForResponse((response) => response.url().endsWith(`/official-api/gui/api/v1/usertask/${userTaskId}`));
      await pickTheEntry(page, 'User tasks', title);
      expect((await userTaskAnswered).status()).toBe(200);
      await expect(page).toHaveURL(`${devShell.address}/tasks/${userTaskId}`);
      await expect(page.getByTestId('dev-shell-page').getByText(title)).toBeVisible();

      // Without data in the simulator there is nothing to show: no file with sample data.
      await page.goto(`${devShell.address}/tasks/a-task-the-simulator-does-not-know`);
      await expect(page.getByTestId('dev-shell-page')).toContainText('The simulator does not know this entry.');
      expect(errors.filter((error) => !error.includes('404'))).toEqual([]);
    });

    test('DS-028 the dev shell client is generated', async () => {
      const source = join(devShell.packageFolder, 'src');
      const generated = join(source, 'generated');
      expect(existsSync(join(generated, 'official-gui-api', 'sdk.gen.ts')), 'the client of the official GUI API is generated').toBe(true);
      expect(existsSync(join(generated, 'dev-shell-simulator-api', 'sdk.gen.ts')), 'the client of the dev shell simulator is generated').toBe(true);
      expect(readFileSync(join(generated, 'dev-shell-simulator-api', 'sdk.gen.ts'), 'utf8')).toContain("url: '/dev-shell/user/{userId}'");
      // No call to the simulator is written by hand: no fetch and no XMLHttpRequest outside the
      // generated clients.
      const handWritten = (folder: string): string[] =>
        readdirSync(folder).flatMap((name) => {
          const path = join(folder, name);
          if (path === join(generated, 'official-gui-api') || path === join(generated, 'dev-shell-simulator-api')) return [];
          return statSync(path).isDirectory() ? handWritten(path) : [path];
        });
      for (const file of handWritten(source)) {
        expect(readFileSync(file, 'utf8'), `${file} calls no address by hand`).not.toMatch(/\bfetch\(|XMLHttpRequest/);
      }
    });

    test('DS-004 the dev shell switches between parts, tasks and cases', async ({ page }) => {
      const errors = collectConsoleErrors(page);
      const now = Date.now();
      const firstTitle = `First task ${devShell.framework} ${now}`;
      const secondTitle = `Second task ${devShell.framework} ${now}`;
      const caseTitle = `Case ${devShell.framework} ${now}`;
      const firstUserTaskId = await reportUserTaskOfTheModule(page, devShell, firstTitle);
      const secondUserTaskId = await reportUserTaskOfTheModule(page, devShell, secondTitle);
      const workflowId = await reportWorkflowOfTheModule(page, devShell, caseTitle);
      await openTheDevShell(page, devShell);
      await chooseTheUser(page, devShellTester);

      await pickTheEntry(page, 'User tasks', firstTitle);
      await expect(page).toHaveURL(`${devShell.address}/tasks/${firstUserTaskId}`);
      await expect(page.getByTestId('dev-shell-page').getByText(firstTitle)).toBeVisible();

      await pickTheEntry(page, 'User tasks', secondTitle);
      await expect(page).toHaveURL(`${devShell.address}/tasks/${secondUserTaskId}`);
      await expect(page.getByTestId('dev-shell-page').getByText(secondTitle)).toBeVisible();

      // The page of a case draws other parts of the module than the page of a user task.
      const partsOfTheTask = await page.getByTestId('dev-shell-page').locator('[data-dev-shell-part]').evaluateAll((boxes) => boxes.map((box) => box.getAttribute('data-dev-shell-part')));
      await pickTheEntry(page, 'Cases', caseTitle);
      await expect(page).toHaveURL(`${devShell.address}/workflows/${workflowId}`);
      await expect(page.getByTestId('dev-shell-page').getByText(caseTitle).first()).toBeVisible();
      const partsOfTheCase = await page.getByTestId('dev-shell-page').locator('[data-dev-shell-part]').evaluateAll((boxes) => boxes.map((box) => box.getAttribute('data-dev-shell-part')));
      expect(partsOfTheCase).not.toEqual(partsOfTheTask);
      expect(errors).toEqual([]);
    });
  });
}

for (const devShell of devShells) {
  test.describe(`the ${devShell.framework} dev shell around a part`, () => {
    /** Opens the page of a new user task of the module in the dev shell, with the tester chosen. */
    async function openANewUserTask(page: Page, title: string) {
      const userTaskId = await reportUserTaskOfTheModule(page, devShell, title);
      await openTheDevShell(page, devShell, `/tasks/${userTaskId}`);
      await chooseTheUser(page, devShellTester);
      await expect(page.getByTestId('dev-shell-page').getByText(title)).toBeVisible();
      return userTaskId;
    }

    test('DS-005 task and case pages look as in the cockpit', async ({ page }) => {
      const errors = collectConsoleErrors(page);
      const now = Date.now();
      const workflowId = await reportWorkflowOfTheModule(page, devShell, `Case looks ${devShell.framework} ${now}`);
      const userTaskId = await reportUserTaskOfTheModule(page, devShell, `Task looks ${devShell.framework} ${now}`, workflowId);
      await registerModule(page.request, devShell.module.id);
      try {
        await page.request.post(`/dev-shell/user/${devShellTester}`);
        for (const [path, cockpitFrame] of [
          [`/tasks/${userTaskId}`, '[data-testid="task-form"]'],
          [`/workflows/${workflowId}`, '[data-testid="workflow-page"]'],
        ]) {
          await page.goto(path);
          await expect(page.locator(cockpitFrame).locator('section[data-bc-area]').first()).toBeVisible();
          const inTheCockpit = await layoutOfThePage(page, 'header', cockpitFrame);

          await openTheDevShell(page, devShell, path);
          await expect(page.getByTestId('dev-shell-areas').locator('section[data-bc-area]').first()).toBeVisible();
          // The dev shell's own bar sits above the header, so the places count from the header and the
          // frame of the areas.
          const inTheDevShell = await layoutOfThePage(page, '[data-testid="cockpit-header"]', '[data-testid="dev-shell-areas"]');
          expect(inTheDevShell, `the page ${path} has the same header and areas`).toEqual(inTheCockpit);
          expect(inTheDevShell.areas.length).toBeGreaterThan(0);
        }
      } finally {
        await forgetModule(page.request, devShell.module.id);
      }
      expect(errors.filter((error) => !error.includes('404'))).toEqual([]);
    });

    test('DS-006 a toast of showNotification shows and a sticky one stays', async ({ page }) => {
      const errors = collectConsoleErrors(page);
      await openANewUserTask(page, `Toasts ${devShell.framework} ${Date.now()}`);
      const toast = (text: string) => page.locator(devShell.library.toast).filter({ hasText: text });

      await page.getByTestId('notify-briefly').click();
      await expect(toast('Saved.')).toBeVisible();
      await expect(page.getByTestId('dev-shell-toast').filter({ hasText: 'Saved.' })).toHaveAttribute('data-sticky', 'false');
      await expect(toast('Saved.'), 'a toast which is not sticky goes away by itself').toHaveCount(0, { timeout: 10_000 });

      await page.getByTestId('notify-sticky').click();
      await expect(toast('Check the')).toBeVisible();
      await expect(page.getByTestId('dev-shell-toast').filter({ hasText: 'Check the' })).toHaveAttribute('data-level', 'warning');
      await page.waitForTimeout(7_000);
      await expect(toast('Check the'), 'a sticky toast stays').toBeVisible();
      await toast('Check the').getByRole('button', { name: 'Close' }).click();
      await expect(toast('Check the'), 'a click takes the sticky toast away').toHaveCount(0);
      expect(errors).toEqual([]);
    });

    test('DS-027 toasts and dialogs come from the library of the dev shell', async ({ page }) => {
      const errors = collectConsoleErrors(page);
      await openANewUserTask(page, `Library ${devShell.framework} ${Date.now()}`);

      await page.getByTestId('notify-sticky').click();
      await expect(page.locator(devShell.library.toast).filter({ hasText: 'Check the' }), 'the toast is one of the library').toBeVisible();
      await page.locator(devShell.library.toast).filter({ hasText: 'Check the' }).getByRole('button', { name: 'Close' }).click();

      // openDialog shows the component of its element in a modal dialog of the library.
      await page.getByTestId('second-opinion').click();
      const dialog = page.locator(devShell.library.dialog);
      await expect(dialog.getByTestId('second-opinion-dialog')).toBeVisible();
      await expect(page.getByRole('dialog')).toBeVisible();
      await expect(page.getByRole('dialog')).toHaveAttribute('aria-modal', 'true');
      await expect(dialog.getByTestId('question')).toContainText('Is the');

      // closeDialog resolves while the dialog is still open, and openDialog then resolves with the
      // result of closeDialog.
      await dialog.getByTestId('disagree').click();
      await expect(page.locator('body')).toHaveAttribute('data-close-dialog-resolved-while-open', 'true');
      await expect(dialog).toHaveCount(0);
      await expect(page.getByTestId('dev-shell-page').getByTestId('opinion')).toHaveText('disagreed');
      expect(errors).toEqual([]);
    });

    test('DS-007 the developer chooses the language', async ({ page }) => {
      const errors = collectConsoleErrors(page);
      const title = `Language ${devShell.framework} ${Date.now()}`;
      await openANewUserTask(page, title);
      await expect(page.getByTestId('dev-shell-page').getByTestId('language')).toHaveText('en');

      await chooseTheLanguage(page, 'de');
      await expect(page.getByTestId('dev-shell-page').getByTestId('language'), 'the part gets the language').toHaveText('de');
      await expect(page.getByTestId('page-header-place'), 'the header shows the title in the language').toHaveText(`${title} (de)`);
      await expect(page.getByTestId('dev-shell-start'), 'the dev shell speaks the language').toHaveText('Startseite');
      expect(errors).toEqual([]);
    });

    test('DS-008 a function the simulator does not answer says so', async ({ page }) => {
      const errors = collectConsoleErrors(page);
      await openANewUserTask(page, `Unanswered ${devShell.framework} ${Date.now()}`);

      await page.getByTestId('claim').click();
      const toastOfTheClaim = page.locator(devShell.library.toast).filter({ hasText: 'The simulator does not answer this function: userTask.claim' });
      await expect(toastOfTheClaim).toBeVisible();
      // The snack bar of Angular Material shows one toast at a time, so the next one waits for this.
      await toastOfTheClaim.getByRole('button', { name: 'Close' }).click();

      await page.getByTestId('unknown-action').click();
      await expect(page.getByTestId('dev-shell-page').getByTestId('unknown-action-outcome'), 'the part learns the action is unknown').toHaveText('UNKNOWN_ACTION');
      await expect(page.locator(devShell.library.toast).filter({ hasText: 'acme.unknown' }), 'the developer learns it too').toBeVisible();
      expect(errors).toEqual([]);
    });

    test('DS-009 getUserTasks returns the real tasks of the case', async ({ page }) => {
      const errors = collectConsoleErrors(page);
      const now = Date.now();
      const workflowId = await reportWorkflowOfTheModule(page, devShell, `Case with tasks ${devShell.framework} ${now}`);
      const firstUserTaskId = await reportUserTaskOfTheModule(page, devShell, `First of the case ${now}`, workflowId);
      const secondUserTaskId = await reportUserTaskOfTheModule(page, devShell, `Second of the case ${now}`, workflowId);
      await reportUserTaskOfTheModule(page, devShell, `Of another case ${now}`);
      await openTheDevShell(page, devShell, `/workflows/${workflowId}`);
      await chooseTheUser(page, devShellTester);

      const tasks = page.getByTestId('dev-shell-page').getByTestId('tasks-of-the-case');
      await expect(tasks).toHaveAttribute('aria-busy', 'false');
      const ids = await tasks.locator('li').evaluateAll((items) => items.map((item) => item.getAttribute('data-user-task-id')));
      expect(ids.sort()).toEqual([firstUserTaskId, secondUserTaskId].sort());
      expect(errors).toEqual([]);
    });
  });
}
