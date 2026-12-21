// The dev shells for the module developers: one per framework of Q-MODULE-FRAMEWORKS, each running
// the test module of its framework from source against the simulator.

import { expect, test } from '@playwright/test';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  chooseTheUser,
  collectConsoleErrors,
  devShells,
  devShellTester,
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
