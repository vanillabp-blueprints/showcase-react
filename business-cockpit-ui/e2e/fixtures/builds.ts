// Builds of the React test module made in a test: the test serves its own manifest and entries in
// place of the build in e2e/modules, so it decides what the data entry answers and which web
// components the visual entry defines.

import type { Page } from '@playwright/test';
import { reactModule } from './modules.ts';

/**
 * Code of a visual entry that defines plain web components. Each shows its own name and the label,
 * and on the page of a user task the id of the task as well.
 */
export const definitionsOf = (names: string[], label = '') =>
  names
    .map(
      (name) =>
        `customElements.define(${JSON.stringify(name)}, class extends HTMLElement { connectedCallback() { this.textContent = ${JSON.stringify(name + label)} + (this.userTask ? ' for ' + this.userTask.id : ''); } });`,
    )
    .join('\n');

/** Code of the data entry UserTaskForm that answers by the task definition of the user task. */
export const userTaskFormAnsweringBy = (answers: Record<string, unknown>) =>
  `const answers = ${JSON.stringify(answers)};\nexport const userTaskForm = (userTask) => answers[userTask.taskDefinition];`;

/**
 * Serves a build of the react module made of the given code, in place of the one built in
 * e2e/modules. Each entry gets the file `<entry>-<build>.js`, so two builds have different addresses.
 */
export async function serveABuildOfTheReactModule(page: Page, codeOfEntries: Record<string, string>, manifest: Record<string, unknown> = {}, build = 'own') {
  const entries = Object.fromEntries(Object.keys(codeOfEntries).map((entry) => [entry, `${entry}-${build}.js`]));
  await page.route(`**/wm/${reactModule.id}/bc-manifest.json`, (route) =>
    route.fulfill({ contentType: 'application/json', headers: { 'Cache-Control': 'no-cache' }, body: JSON.stringify({ manifestVersion: 1, entries, ...manifest }) }),
  );
  for (const [entry, code] of Object.entries(codeOfEntries)) {
    await page.route(`**/wm/${reactModule.id}/${entry}-${build}.js`, (route) => route.fulfill({ contentType: 'text/javascript', body: code }));
  }
}
