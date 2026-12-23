// The dev shells for the module developers: one per framework of Q-MODULE-FRAMEWORKS, each running
// the test module of its framework from source against the simulator.

import { expect, test, type Page } from '@playwright/test';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { elementPrefix } from '@acme/bc-module-kit';
import { forgetModule, registerModule } from './fixtures/modules.ts';
import { taskWithoutComponent, taskWithoutPrefix, type CallOfADataEntry } from './modules/dev-shell-test-entries.ts';
import { reportEndedUserTask, reportUserTask } from './fixtures/reports.ts';
import {
  chooseNoUser,
  chooseTheLanguage,
  chooseTheUser,
  claimsOfTheLoginCookie,
  collectConsoleErrors,
  devShells,
  devShellTester,
  groupOfTheDevShellTester,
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

for (const devShell of devShells) {
  test.describe(`the ${devShell.framework} dev shell and the simulator`, () => {
    test('DS-010 the dev server forwards official-api, dev-shell and wm', async ({ page }) => {
      await openTheDevShell(page, devShell);
      await chooseTheUser(page, devShellTester);
      const fromTheDevServer = (path: string, accept = 'application/json') => page.request.get(`${devShell.address}${path}`, { headers: { accept } });

      const currentUser = await fromTheDevServer('/official-api/gui/api/v1/app/current-user');
      expect(currentUser.status(), 'the GUI API of the simulator answers through the dev server').toBe(200);
      expect(((await currentUser.json()) as { id: string }).id).toBe(devShellTester);
      const users = await fromTheDevServer('/dev-shell/user/all/id');
      expect(users.status(), 'the dev shell API of the simulator answers through the dev server').toBe(200);
      expect(await users.json()).toContain(devShellTester);
      const manifest = await fromTheDevServer(`/wm/${devShell.module.id}/bc-manifest.json`);
      expect(manifest.status(), 'the files of the workflow module come through the dev server').toBe(200);
      expect(((await manifest.json()) as { entries: Record<string, string> }).entries).toHaveProperty('UserTaskForm');

      // The dev shell is a single-page application: an unknown path gets the start page.
      const unknownPath = await fromTheDevServer('/a/path/nobody/knows', 'text/html');
      expect(unknownPath.status()).toBe(200);
      await page.goto(`${devShell.address}/a/path/nobody/knows`);
      await expect(page.getByTestId('dev-shell-page')).toHaveAttribute('data-page', 'start');
      await expect(page.getByTestId('parts-of-the-module')).toBeVisible();
    });

    test('DS-011 the dev shell has no lists and hands the chosen user', async ({ page }) => {
      const errors = collectConsoleErrors(page);
      const askedFor: string[] = [];
      page.on('request', (request) => askedFor.push(new URL(request.url()).pathname));
      const title = `Chosen user ${devShell.framework} ${Date.now()}`;
      const userTaskId = await reportUserTaskOfTheModule(page, devShell, title);
      await openTheDevShell(page, devShell, `/tasks/${userTaskId}`);
      // No login: no redirect and no login form, only the dev shell's own choice of the user.
      await expect(page).toHaveURL(`${devShell.address}/tasks/${userTaskId}`);
      await expect(page.getByRole('textbox', { name: /password/i })).toHaveCount(0);

      const currentUserAnswered = page.waitForResponse((response) => response.url().endsWith('/official-api/gui/api/v1/app/current-user'));
      await chooseTheUser(page, devShellTester);
      const currentUser = (await (await currentUserAnswered).json()) as { id: string; groups: string[] };
      expect(currentUser.groups.length).toBeGreaterThan(0);
      await expect(page.getByTestId('dev-shell-page').getByTestId('current-user'), 'the part gets the user with the groups of the simulator').toHaveText(
        `${devShellTester}: ${currentUser.groups.join(', ')}`,
      );

      // The paths of the cockpit's lists are no pages of the dev shell, and nothing asks for updates.
      for (const listPath of ['/my-tasks', '/all-tasks', '/workflows']) {
        await page.goto(`${devShell.address}${listPath}`);
        await expect(page.getByTestId('dev-shell-page')).toHaveAttribute('data-page', 'start');
      }
      await expect(page.getByRole('grid')).toHaveCount(0);
      expect(askedFor.filter((path) => path.includes('/updates') || path.includes('/stream')), 'no live updates').toEqual([]);
      expect(errors).toEqual([]);
    });

    test('DS-012 the users of the simulator can be picked and set a JWT cookie', async ({ page }) => {
      const errors = collectConsoleErrors(page);
      // Both users of the test may see the task, so the form shows each of them.
      const userTaskId = await reportUserTask(page.request, {
        workflowModuleId: devShell.module.id,
        bpmnProcessId: devShell.module.process,
        taskDefinition: devShell.module.task,
        candidateGroups: ['CUSTOMER_SERVICE', 'LOAN_OFFICERS'],
        title: { en: `Pick a user ${devShell.framework} ${Date.now()}` },
      });
      await openTheDevShell(page, devShell, `/tasks/${userTaskId}`);
      const idsOfTheUsers = (await (await page.request.get('/dev-shell/user/all/id')).json()) as string[];

      await page.getByTestId('user-choice').getByRole('combobox').first().click();
      // The menu of the library opens with an animation, so the test waits for its last option.
      await expect(page.getByRole('option', { name: idsOfTheUsers.at(-1), exact: true })).toBeVisible();
      const offered = await page.getByRole('option').allTextContents();
      expect(offered.map((text) => text.trim())).toEqual(['No user', ...idsOfTheUsers]);
      await page.keyboard.press('Escape');

      await chooseTheUser(page, devShellTester);
      const picked = await claimsOfTheLoginCookie(page, devShell.address);
      expect(picked?.claims.sub, 'picking sets a JWT of the user').toBe(devShellTester);
      expect(picked?.cookie.httpOnly).toBe(true);
      expect(picked?.cookie.path).toBe('/');
      await expect(page.getByTestId('dev-shell-page').getByTestId('current-user')).toContainText(`${devShellTester}:`);

      await chooseTheUser(page, 'jane');
      expect((await claimsOfTheLoginCookie(page, devShell.address))?.claims.sub, 'switching writes a new token').toBe('jane');
      await expect(page.getByTestId('dev-shell-page').getByTestId('current-user')).toContainText('jane:');

      await chooseNoUser(page);
      expect(await claimsOfTheLoginCookie(page, devShell.address), 'deselecting deletes the cookie').toBeUndefined();
      await expect(page.getByTestId('dev-shell-page')).toContainText('Choose a user');
      expect(errors).toEqual([]);
    });

    test('DS-012 a 401 and an empty answer mean that no user is chosen, any other error is reported', async ({ page }) => {
      const currentUserPath = '**/official-api/gui/api/v1/app/current-user';
      const errors = collectConsoleErrors(page);
      const statusOfTheAnswer = page.waitForResponse(currentUserPath).then((response) => response.status());
      await openTheDevShell(page, devShell);
      expect(await statusOfTheAnswer).toBe(401);
      await expect(page.getByTestId('user-choice')).toContainText('No user');

      // The simulator of VanillaBP 1.0.0 answers this way.
      await page.route(currentUserPath, (route) => route.fulfill({ status: 200, body: '' }), { times: 1 });
      await openTheDevShell(page, devShell);
      await expect(page.getByTestId('user-choice')).toContainText('No user');
      expect(errors).toEqual([]);

      await page.route(currentUserPath, (route) => route.fulfill({ status: 500, body: '' }), { times: 1 });
      await openTheDevShell(page, devShell);
      await expect.poll(() => errors.join('\n')).toContain('does not say which user is chosen');
    });

    test('DS-013 every extension point can be tried', async ({ page }) => {
      const errors = collectConsoleErrors(page);
      await registerModule(page.request, devShell.module.id);
      try {
        await openTheDevShell(page, devShell);
        await chooseTheUser(page, devShellTester);
        // Q-EXTENSION-POINTS: the header, besides the pages of a user task and a case. Dialogs are
        // opened by the parts.
        const points = await page.getByTestId('extension-points').locator('[data-extension-point]').evaluateAll((items) => items.map((item) => item.getAttribute('data-extension-point')));
        expect(points).toEqual(['userTaskPage', 'workflowPage', 'header', 'dialog']);
        const header = page.getByTestId('cockpit-header');
        await expect(header.locator('section[data-bc-area="all"]').getByTestId('header-button'), 'the button of the module is in the header').toBeVisible();
        await expect(header.getByTestId('header-button')).toHaveAttribute('title', new RegExp(devShell.module.id));
        await header.getByTestId('header-button').click();
      } finally {
        await forgetModule(page.request, devShell.module.id);
      }
      expect(errors).toEqual([]);
    });

    test('DS-014 sendTo and receiveMessage work in the dev shell', async ({ page }) => {
      const errors = collectConsoleErrors(page);
      const title = `Messages ${devShell.framework} ${Date.now()}`;
      const { kind, process } = devShell.pageWithMessages;
      const path =
        kind === 'userTask'
          ? `/tasks/${await reportUserTaskOfTheModule(page, devShell, title)}`
          : `/workflows/${await reportWorkflowOfTheModule(page, devShell, title, process)}`;
      await openTheDevShell(page, devShell, path);
      await chooseTheUser(page, devShellTester);

      const areas = page.getByTestId('dev-shell-areas');
      await expect(areas.locator('section[data-bc-area="actions"]').getByTestId('approve')).toBeDisabled();
      await areas.locator('section[data-bc-area="body"]').getByTestId('complete').click();
      await expect(areas.locator('section[data-bc-area="actions"]').getByTestId('approve'), 'the actions got the message of the body').toBeEnabled();
      expect(errors).toEqual([]);
    });

    test('DS-015 the drop-down asks with the primary filter All', async ({ page }) => {
      const errors = collectConsoleErrors(page);
      const now = Date.now();
      const endedTitle = `Ended task ${devShell.framework} ${now}`;
      await reportEndedUserTask(
        page.request,
        { workflowModuleId: devShell.module.id, bpmnProcessId: devShell.module.process, taskDefinition: devShell.module.task, candidateGroups: ['CUSTOMER_SERVICE'], title: { en: endedTitle } },
        'completed',
      );
      const caseTitle = `Case of the filter ${devShell.framework} ${now}`;
      await reportWorkflowOfTheModule(page, devShell, caseTitle);
      const modes: string[] = [];
      page.on('request', (request) => {
        const path = new URL(request.url()).pathname;
        if (request.method() === 'POST' && (path.endsWith('/official-api/gui/api/v1/usertask') || path.endsWith('/official-api/gui/api/v1/workflow'))) {
          modes.push((request.postDataJSON() as { mode: string }).mode);
        }
      });
      await openTheDevShell(page, devShell);
      await chooseTheUser(page, devShellTester);

      // A closed user task is offered too, because the filter is All.
      await pickTheEntry(page, 'User tasks', endedTitle);
      await expect(page.getByTestId('dev-shell-page').getByText(endedTitle)).toBeVisible();
      await pickTheEntry(page, 'Cases', caseTitle);
      await expect(page.getByTestId('dev-shell-page').getByText(caseTitle).first()).toBeVisible();
      expect(modes.length).toBeGreaterThan(0);
      expect(new Set(modes), 'every list is asked with All').toEqual(new Set(['All']));
      // No other filter is offered.
      await expect(page.getByTestId('dev-shell-bar').getByText(/OpenTasks|InProgress|Open user tasks/)).toHaveCount(0);
      expect(errors).toEqual([]);
    });
  });
}

test('DS-016 the Angular dev shell runs zoneless', async ({ page }) => {
  const devShell = devShells.find(({ framework }) => framework === 'angular')!;
  const errors = collectConsoleErrors(page);
  const askedFor: string[] = [];
  page.on('request', (request) => askedFor.push(new URL(request.url()).pathname));
  const packageJson = packageJsonOf(devShell);
  expect({ ...packageJson.dependencies, ...packageJson.peerDependencies }, 'the dev shell needs no zone.js').not.toHaveProperty('zone.js');

  const userTaskId = await reportUserTaskOfTheModule(page, devShell, `Zoneless ${Date.now()}`);
  await openTheDevShell(page, devShell, `/tasks/${userTaskId}`);
  await chooseTheUser(page, devShellTester);
  expect(await page.evaluate(() => 'Zone' in window), 'no zone.js on the page').toBe(false);
  expect(askedFor.filter((path) => /zone/i.test(path)), 'no file of zone.js is loaded').toEqual([]);

  // Without zone.js only signals and the events of a template draw again. A click in the form of
  // the module still shows its toast, and the choice of the language still reaches the form.
  await page.getByTestId('notify-briefly').click();
  await expect(page.locator(devShell.library.toast).filter({ hasText: 'Saved.' })).toBeVisible();
  await chooseTheLanguage(page, 'de');
  await expect(page.getByTestId('dev-shell-page').getByTestId('language')).toHaveText('de');
  expect(errors).toEqual([]);
});

for (const devShell of devShells) {
  test.describe(`the ${devShell.framework} dev shell and the data entries`, () => {
    /** The names of the host elements the dev shell drew in the areas of the page. */
    function namesOfTheDrawnParts(page: Page) {
      return page
        .getByTestId('dev-shell-areas')
        .locator('section[data-bc-area] > *')
        .evaluateAll((elements) => elements.map((element) => element.localName).filter((name) => name.includes('-')));
    }

    /** The names the data entry answered for the user task or the case, read from the calls the test application records. */
    async function namesTheEntryAnswered(page: Page, entry: CallOfADataEntry['entry'], id: string) {
      const calls = await page.evaluate(() => window.bcDevShellCalls ?? []);
      const call = calls.find((candidate) => candidate.entry === entry && candidate.id === id);
      expect(call, `the dev shell called ${entry} for ${id}`).toBeDefined();
      const element = call!.answer!.element;
      if (typeof element === 'string') return [element];
      // As in the cockpit, the areas of the page win over the one part for `all`.
      const areas = (['body', 'information', 'actions'] as const).flatMap((area) => (element[area] ? [element[area]] : []));
      return areas.length > 0 ? areas : [element.all!];
    }

    /**
     * The texts of all options of the open drop-down. Vuetify draws only the options in view, so
     * the list is scrolled to its end and the options are collected on the way.
     */
    async function textsOfAllOptions(page: Page) {
      // The box that scrolls is the list itself or one of the boxes around it.
      const scrollTheList = (by: 'start' | 'page') =>
        page
          .getByRole('listbox')
          .last()
          .evaluate((list, by) => {
            let box: HTMLElement | null = list as HTMLElement;
            while (box && box.scrollHeight <= box.clientHeight) box = box.parentElement;
            if (!box) return;
            if (by === 'start') box.scrollTo(0, 0);
            else box.scrollBy(0, box.clientHeight);
          }, by);
      const texts: string[] = [];
      await scrollTheList('start');
      for (let step = 0; step < 20; step++) {
        const visible = (await page.getByRole('option').allTextContents()).map((text) => text.trim());
        const newTexts = visible.filter((text) => !texts.includes(text));
        if (newTexts.length === 0) break;
        texts.push(...newTexts);
        await scrollTheList('page');
        // Vuetify draws the options that came into view in the next frame.
        await page.waitForTimeout(100);
      }
      // "More entries" follows the options drawn so far, so it shows before the last of them are
      // collected. It is the last option of every library.
      const more = texts.filter((text) => text === 'More entries');
      return [...texts.filter((text) => text !== 'More entries'), ...more];
    }

    /** Reports a user task of the module with a task definition the test application answers by itself. */
    function reportUserTaskWithTheMistake(page: Page, taskDefinition: string) {
      return reportUserTask(page.request, {
        workflowModuleId: devShell.module.id,
        bpmnProcessId: devShell.module.process,
        taskDefinition,
        candidateGroups: [groupOfTheDevShellTester],
        title: { en: `Mistake ${taskDefinition} ${devShell.framework} ${Date.now()}` },
      });
    }

    test('DS-017 the dev shell calls the data entry functions', async ({ page }) => {
      const errors = collectConsoleErrors(page);
      const now = Date.now();
      const workflowId = await reportWorkflowOfTheModule(page, devShell, `Entries case ${devShell.framework} ${now}`);
      const userTaskId = await reportUserTaskOfTheModule(page, devShell, `Entries task ${devShell.framework} ${now}`, workflowId);
      await openTheDevShell(page, devShell, `/tasks/${userTaskId}`);
      await chooseTheUser(page, devShellTester);

      await expect(page.getByTestId('dev-shell-areas').locator('section[data-bc-area] > *').first()).toBeAttached();
      expect((await namesOfTheDrawnParts(page)).sort(), 'the page of the user task draws what userTaskForm answered').toEqual(
        (await namesTheEntryAnswered(page, 'userTaskForm', userTaskId)).sort(),
      );

      await page.goto(`${devShell.address}/workflows/${workflowId}`);
      await expect(page.getByTestId('dev-shell-areas').locator('section[data-bc-area] > *').first()).toBeAttached();
      expect((await namesOfTheDrawnParts(page)).sort(), 'the page of the case draws what workflowPage answered').toEqual(
        (await namesTheEntryAnswered(page, 'workflowPage', workflowId)).sort(),
      );

      // A name for which the module handed over no component shows a note with the name.
      const withoutComponent = await reportUserTaskWithTheMistake(page, taskWithoutComponent);
      await page.goto(`${devShell.address}/tasks/${withoutComponent}`);
      const name = `${elementPrefix(devShell.module.id)}-not-handed-over`;
      await expect(page.getByTestId('dev-shell-note')).toHaveText(`No component was handed over for the web component ${name}`);
      await expect(page.locator(name)).toHaveCount(0);
      expect(errors.filter((error) => !error.includes(name))).toEqual([]);
    });

    test('DS-020 a name without the module prefix is refused', async ({ page }) => {
      const errors = collectConsoleErrors(page);
      const userTaskId = await reportUserTaskWithTheMistake(page, taskWithoutPrefix);
      await openTheDevShell(page, devShell, `/tasks/${userTaskId}`);
      await chooseTheUser(page, devShellTester);

      // The same note as the cockpit shows, from the texts of the user interface.
      const noteOfTheCockpit = (JSON.parse(readFileSync('packages/ui/src/i18n/en.json', 'utf8')) as Record<string, string>)['parts.wrongName']
        .replace('{module}', devShell.module.id)
        .replace('{element}', 'another-module-form')
        .replace('{prefix}', elementPrefix(devShell.module.id));
      await expect(page.getByTestId('dev-shell-note')).toHaveText(noteOfTheCockpit);
      await expect(page.locator('another-module-form'), 'the refused part is not drawn').toHaveCount(0);
      expect(errors.length, 'the console names the refused name').toBeGreaterThan(0);
      expect(errors.filter((error) => !error.includes("'another-module-form'"))).toEqual([]);
    });

    test('DS-021 the drop-down is searchable, loads blocks of 20, newest first', async ({ page }) => {
      const errors = collectConsoleErrors(page);
      const word = `Block${devShell.framework}${Date.now()}`;
      const titles: string[] = [];
      for (let number = 1; number <= 25; number++) {
        const title = `${word} ${String(number).padStart(2, '0')}`;
        await reportUserTaskOfTheModule(page, devShell, title);
        titles.push(title);
        // A new millisecond for each, so the order by createdAt is clear.
        await page.waitForTimeout(3);
      }
      await reportUserTaskOfTheModule(page, devShell, `Another title ${devShell.framework} ${Date.now()}`);
      const queries: Array<{ pageNumber: number; pageSize: number; sort: string; sortAscending: boolean; searchQueries: Array<{ query: string }> }> = [];
      page.on('request', (request) => {
        if (request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/official-api/gui/api/v1/usertask')) {
          queries.push(request.postDataJSON());
        }
      });
      await openTheDevShell(page, devShell);
      await chooseTheUser(page, devShellTester);

      await page.getByTestId('dev-shell-bar').getByText('User tasks', { exact: true }).click();
      const field = page.getByTestId('entry-picker').locator('input');
      await field.click();
      await field.fill(word);
      const newestFirst = [...titles].reverse();
      await expect.poll(() => textsOfAllOptions(page), 'the first block of 20, newest first, and a way to more').toEqual([...newestFirst.slice(0, 20), 'More entries']);

      await page.getByRole('option', { name: 'More entries' }).click();
      await expect.poll(() => textsOfAllOptions(page), 'the next block follows').toEqual(newestFirst);

      const ofTheWord = queries.filter((query) => query.searchQueries.some(({ query: text }) => text === word));
      expect(ofTheWord.map(({ pageNumber }) => pageNumber)).toEqual([0, 1]);
      for (const query of ofTheWord) {
        expect(query).toMatchObject({ pageSize: 20, sort: 'createdAt', sortAscending: false });
      }
      expect(errors).toEqual([]);
    });
  });
}

// A value for the first column each test module returns for its user tasks, and the text the cockpit
// draws for it. The second column of each module gets no value in the tests.
const firstColumnOfTheModule = {
  react: { path: 'details.amount', value: 1234.5, text: '1,234.5', details: { amount: 1234.5 } },
  vue: { path: 'details.car', value: 'Fiat 500', text: 'Fiat 500', details: { car: 'Fiat 500' } },
  angular: { path: 'details.fare', value: 42, text: '42', details: { fare: 42 } },
};

for (const devShell of devShells) {
  test.describe(`the ${devShell.framework} dev shell and its start page`, () => {
    /** The ids of the workflow modules the choice of the start page offers, or none with its note. */
    async function modulesOffered(page: Page) {
      const choice = page.getByTestId('module-choice');
      const noModule = page.getByTestId('no-module-seen');
      await expect(choice.or(noModule)).toBeVisible();
      if (await noModule.isVisible()) return [];
      // The menu of the user choice may still be closing, so its options must be gone first.
      await expect(page.getByRole('option')).toHaveCount(0);
      await choice.getByRole('combobox').first().click();
      await expect(page.getByRole('option').first()).toBeVisible();
      const ids = (await page.getByRole('option').allTextContents()).map((text) => text.trim());
      await page.keyboard.press('Escape');
      await expect(page.getByRole('option')).toHaveCount(0);
      return ids;
    }

    test('DS-022 the start page leads to each part and offers no user', async ({ page }) => {
      const errors = collectConsoleErrors(page);
      const now = Date.now();
      const workflowId = await reportWorkflowOfTheModule(page, devShell, `Start case ${devShell.framework} ${now}`);
      const userTaskId = await reportUserTaskOfTheModule(page, devShell, `Start task ${devShell.framework} ${now}`, workflowId);
      await openTheDevShell(page, devShell);
      await page.getByTestId('user-choice').getByRole('combobox').first().click();
      await expect(page.getByRole('option', { name: 'No user', exact: true }), 'the choice of the user has "no user"').toBeVisible();
      await page.keyboard.press('Escape');
      await chooseTheUser(page, devShellTester);

      // The extension points of the pages lead to the newest user task and case of the module.
      const points = page.getByTestId('extension-points');
      await points.locator('[data-extension-point="userTaskPage"]').getByRole('link').click();
      await expect(page).toHaveURL(`${devShell.address}/tasks/${userTaskId}`);
      await page.getByTestId('dev-shell-start').click();
      await points.locator('[data-extension-point="workflowPage"]').getByRole('link').click();
      await expect(page).toHaveURL(`${devShell.address}/workflows/${workflowId}`);
      await page.getByTestId('dev-shell-start').click();
      await expect(points.locator('[data-extension-point="header"]')).toContainText('Header');
      await expect(points.locator('[data-extension-point="dialog"]')).toContainText('openDialog');

      // Each part of a page leads to a page that draws it; the others say where they show.
      const parts = page.getByTestId('parts-of-the-module').locator('[data-part]');
      await expect(parts.getByRole('link').first()).toBeVisible();
      const names = await parts.evaluateAll((items) => items.map((item) => item.getAttribute('data-part')!));
      expect(names.length).toBeGreaterThan(0);
      for (const name of names) {
        const part = parts.and(page.locator(`[data-part="${name}"]`));
        const whereItShows = part.getByText(/in the header above|no user task or case/);
        // The start page draws the ways once it has asked the simulator.
        await expect(part.getByRole('link').or(whereItShows), `${name} has a link or says where it shows`).toBeVisible();
        if (await whereItShows.isVisible()) {
          continue;
        }
        await part.getByRole('link').click();
        await expect(page).toHaveURL(new RegExp(`${devShell.address}/(tasks|workflows)/`));
        await expect(page.getByTestId('dev-shell-areas').locator(name), `the link of ${name} leads to a page with the part`).toBeAttached();
        await page.getByTestId('dev-shell-start').click();
      }
      expect(errors).toEqual([]);
    });

    test('DS-023 settings stay in memory', async ({ page }) => {
      const errors = collectConsoleErrors(page);
      const settingRequests: string[] = [];
      page.on('request', (request) => request.url().includes('/settings') && settingRequests.push(request.url()));
      await openTheDevShell(page, devShell);
      await chooseTheUser(page, devShellTester);

      await chooseTheLanguage(page, 'de');
      await expect(page.getByTestId('dev-shell-start')).toHaveText('Startseite');
      // Inside the page the setting stays.
      await page.getByTestId('link-to-the-columns').click();
      await expect(page).toHaveURL(`${devShell.address}/columns`);
      await expect(page.getByTestId('dev-shell-start')).toHaveText('Startseite');
      expect(settingRequests, 'no setting goes to the simulator').toEqual([]);
      expect(await page.evaluate(() => localStorage.length + sessionStorage.length), 'nothing goes to the storage of the browser').toBe(0);

      // A reload starts with the defaults again.
      await openTheDevShell(page, devShell);
      await expect(page.getByTestId('dev-shell-start')).toHaveText('Start page');
      expect(errors).toEqual([]);
    });

    test('DS-024 the start page lists only the modules the user sees', async ({ page }) => {
      const errors = collectConsoleErrors(page);
      const askedForTheModules: string[] = [];
      page.on('request', (request) => new URL(request.url()).pathname === '/official-api/gui/api/v1/workflow-module' && askedForTheModules.push(request.url()));
      await registerModule(page.request, devShell.module.id, [groupOfTheDevShellTester]);
      try {
        await openTheDevShell(page, devShell);
        await chooseTheUser(page, devShellTester);
        expect(await modulesOffered(page), 'the tester is in the group of the module').toContain(devShell.module.id);

        // A user in none of the groups sees no module, and the start page says so.
        const askedBefore = askedForTheModules.length;
        await chooseTheUser(page, 'visitor');
        await expect(page.getByTestId('no-module-seen')).toHaveText('The user sees no workflow module.');
        expect(askedForTheModules.length, 'the modules are asked again after the change of the user').toBeGreaterThan(askedBefore);

        // A module that registered no groups is seen by nobody.
        await registerModule(page.request, devShell.module.id, []);
        await chooseTheUser(page, devShellTester);
        expect(await modulesOffered(page)).not.toContain(devShell.module.id);
      } finally {
        await forgetModule(page.request, devShell.module.id);
      }
      expect(errors).toEqual([]);
    });

    test('DS-025 devShellPages add pages with their titles', async ({ page }) => {
      const errors = collectConsoleErrors(page);
      await openTheDevShell(page, devShell);
      await chooseTheUser(page, devShellTester);

      const pages = page.getByTestId('dev-shell-pages');
      for (const [language, title] of Object.entries({ en: 'Test data', de: 'Testdaten', fr: 'Données de test', es: 'Datos de prueba' })) {
        await chooseTheLanguage(page, language);
        await expect(pages.getByRole('link'), `the title in ${language}`).toHaveText([title]);
      }
      await pages.getByRole('link', { name: 'Datos de prueba' }).click();
      await expect(page).toHaveURL(`${devShell.address}/dev-shell-pages/test-data`);
      await expect(page.getByTestId('test-data-user'), 'the page gets the user chosen').toHaveText(devShellTester);
      await expect(page.getByTestId('test-data-language'), 'the page gets the language').toHaveText('es');
      expect(errors).toEqual([]);

      // A wrong id stops the dev shell before it draws anything, with a note that names the id.
      for (const [list, id] of [
        ['id-twice', "'test-data'"],
        ['not-short', "'Test Data'"],
      ]) {
        const errorsOfTheWrongList = collectConsoleErrors(page);
        await page.goto(`${devShell.address}/?dev-shell-pages=${list}`);
        await expect(page.getByTestId('dev-shell-stopped'), `the list ${list} is refused`).toContainText(id);
        await expect(page.getByTestId('dev-shell-bar')).toHaveCount(0);
        expect(errorsOfTheWrongList.filter((error) => !error.includes(id))).toEqual([]);
      }
    });

    test('DS-026 the page columns shows the module columns', async ({ page }) => {
      const errors = collectConsoleErrors(page);
      const now = Date.now();
      const firstColumn = firstColumnOfTheModule[devShell.framework];
      const withColumns = await reportUserTask(page.request, {
        workflowModuleId: devShell.module.id,
        bpmnProcessId: devShell.module.process,
        taskDefinition: devShell.module.task,
        candidateGroups: [groupOfTheDevShellTester],
        title: { en: `Columns ${devShell.framework} ${now}` },
        details: firstColumn.details,
      });
      const withoutColumns = await reportUserTask(page.request, {
        workflowModuleId: devShell.module.id,
        bpmnProcessId: 'ProcessWithoutColumns',
        taskDefinition: 'anything',
        candidateGroups: [groupOfTheDevShellTester],
        title: { en: `No columns ${devShell.framework} ${now}` },
      });
      await openTheDevShell(page, devShell);
      await chooseTheUser(page, devShellTester);
      await page.getByTestId('link-to-the-columns').click();
      await expect(page).toHaveURL(`${devShell.address}/columns`);

      const table = page.getByTestId('columns-of-user-tasks');
      const headers = table.locator('thead th[data-path]');
      await expect(headers.first()).toBeVisible();
      const paths = await headers.evaluateAll((cells) => cells.map((cell) => cell.getAttribute('data-path')!));
      expect(paths[0]).toBe(firstColumn.path);
      expect(paths.length, 'the second column of the module is there too').toBeGreaterThan(1);
      await expect(headers.first(), 'a column shows its title and its path').toHaveText(new RegExp(`\\(${firstColumn.path.replace('.', '\\.')}\\)$`));

      const row = table.locator(`tr[data-entry="${withColumns}"]`);
      await expect(row.locator('th')).toHaveText(`Columns ${devShell.framework} ${now}`);
      const cells = row.locator('td');
      await expect(cells.first(), 'the value is drawn by its type').toHaveText(firstColumn.text);
      await expect(cells.nth(1), 'a path without a value shows a marked empty cell').toHaveAttribute('data-has-no-value', 'true');
      await expect(table.locator(`tr[data-entry="${withoutColumns}"] td`), 'an entry without columns says so').toHaveText('The module has no columns for this entry.');
      await expect(page.getByTestId('columns-of-cases'), 'the cases have their table too').toBeVisible();
      expect(errors).toEqual([]);
    });
  });
}
