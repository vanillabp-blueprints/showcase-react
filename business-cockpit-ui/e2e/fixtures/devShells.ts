// The three dev shells under test. Each runs its test application on the dev server of its
// framework: the test module of the same framework from e2e/modules, imported from its source
// files. The dev server forwards `/official-api`, `/dev-shell` and `/wm` to the simulator, so the
// browser opens the dev server, as a module developer does.
//
// The controls come from three design libraries (MUI, Vuetify, Angular Material). They all carry
// the same test ids and ARIA roles, so one helper serves all three.

import { expect, type ConsoleMessage, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { angularModule, reactModule, vueModule, type TestModule } from './modules.ts';
import { reportUserTask, reportWorkflow } from './reports.ts';

export interface DevShellUnderTest {
  framework: 'react' | 'vue' | 'angular';
  address: string;
  packageFolder: string;
  module: TestModule;
  // A change in a component file of the test module that shows on its user task page.
  edit: { file: string; from: string; to: string; shows: string };
  // The CSS selectors of the toast and of the dialog of the dev shell's design library.
  library: { toast: string; dialog: string };
  // The page of the test module whose body sends a message to its actions.
  pageWithMessages: { kind: 'userTask' | 'workflow'; process: string };
}

export const devShells: DevShellUnderTest[] = [
  {
    framework: 'react',
    address: 'http://127.0.0.1:5174',
    packageFolder: 'packages/bc-dev-shell-react',
    module: reactModule,
    library: { toast: '.MuiSnackbar-root', dialog: '.MuiDialog-root' },
    pageWithMessages: { kind: 'userTask', process: reactModule.process },
    edit: { file: 'e2e/modules/react-module/src/components/assess-risk.jsx', from: 'Ask for a second opinion', to: 'Ask a colleague', shows: 'Ask a colleague' },
  },
  {
    framework: 'vue',
    address: 'http://127.0.0.1:5175',
    packageFolder: 'packages/bc-dev-shell-vue',
    module: vueModule,
    library: { toast: '.v-snackbar', dialog: '.v-dialog' },
    pageWithMessages: { kind: 'workflow', process: vueModule.process },
    edit: {
      file: 'e2e/modules/vue-module/src/components/check-licence.js',
      from: "'task-title' }, attrs.userTask?.title?.en)",
      to: "'task-title' }, `${attrs.userTask?.title?.en} was edited`)",
      shows: 'was edited',
    },
  },
  {
    framework: 'angular',
    address: 'http://127.0.0.1:5176',
    packageFolder: 'packages/bc-dev-shell-angular',
    module: angularModule,
    library: { toast: 'mat-snack-bar-container', dialog: 'mat-dialog-container' },
    pageWithMessages: { kind: 'workflow', process: 'TaxiInvoice' },
    edit: {
      file: 'e2e/modules/angular-module/src/components/confirm-ride-form.component.ts',
      from: "{{ props().userTask?.title?.['en'] }}</h2>",
      to: "{{ props().userTask?.title?.['en'] }} was edited</h2>",
      shows: 'was edited',
    },
  },
];

export const devShellTester = 'john';
export const groupOfTheDevShellTester = 'CUSTOMER_SERVICE';

export function packageJsonOf(devShell: DevShellUnderTest) {
  return JSON.parse(readFileSync(join(devShell.packageFolder, 'package.json'), 'utf8')) as {
    name: string;
    peerDependencies?: Record<string, string>;
    dependencies?: Record<string, string>;
  };
}

/** Reports a user task of the dev shell's test module, which its user task form answers. */
export function reportUserTaskOfTheModule(page: Page, devShell: DevShellUnderTest, title: string, workflowId?: string) {
  return reportUserTask(page.request, {
    workflowId,
    workflowModuleId: devShell.module.id,
    bpmnProcessId: devShell.module.process,
    taskDefinition: devShell.module.task,
    candidateGroups: [groupOfTheDevShellTester],
    title: { en: title, de: `${title} (de)` },
  });
}

/** Reports a case of the dev shell's test module, which its case page answers. */
export function reportWorkflowOfTheModule(page: Page, devShell: DevShellUnderTest, title: string, process = devShell.module.process) {
  return reportWorkflow(page.request, {
    workflowModuleId: devShell.module.id,
    bpmnProcessId: process,
    accessibleToGroups: [groupOfTheDevShellTester],
    title: { en: title, de: `${title} (de)` },
  });
}

/**
 * Collects the console errors of the page; a test expects none. A file of another origin which
 * did not load, the web font of the theme for example, says something about the network of the
 * test machine and not about the dev shell, so it does not count. Neither does the 401 to the
 * question for the current user: it is the normal answer while no user is chosen, and Chromium logs
 * it all the same.
 */
export function collectConsoleErrors(page: Page) {
  const errors: string[] = [];
  const isOfAnotherOrigin = (url: string) => url.startsWith('http') && !url.startsWith('http://127.0.0.1') && !url.startsWith('http://localhost');
  const isTheAnswerForNoUser = (message: ConsoleMessage) =>
    message.text().includes('status of 401') && message.location().url.endsWith('/official-api/gui/api/v1/app/current-user');
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    if (message.text().startsWith('Failed to load resource') && isOfAnotherOrigin(message.location().url)) return;
    if (isTheAnswerForNoUser(message)) return;
    errors.push(`${message.text()} at ${message.location().url}`);
  });
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}

/** Opens the dev shell at the path and waits until it has asked for its user. */
export async function openTheDevShell(page: Page, devShell: DevShellUnderTest, path = '/') {
  const userAnswered = page.waitForResponse((response) => response.url().endsWith('/official-api/gui/api/v1/app/current-user'));
  await page.goto(`${devShell.address}${path}`);
  await userAnswered;
  await expect(page.getByTestId('dev-shell-bar')).toBeVisible();
}

/** Picks the user in the dev shell's own choice of the user. */
export async function chooseTheUser(page: Page, userId: string) {
  await page.getByTestId('user-choice').getByRole('combobox').first().click();
  const userAnswered = page.waitForResponse((response) => response.url().endsWith('/official-api/gui/api/v1/app/current-user'));
  await page.getByRole('option', { name: userId, exact: true }).click();
  await userAnswered;
}

/** Chooses "no user" in the dev shell's own choice of the user. */
export async function chooseNoUser(page: Page) {
  await page.getByTestId('user-choice').getByRole('combobox').first().click();
  const signedOut = page.waitForResponse((response) => response.url().endsWith('/dev-shell/user/---'));
  await page.getByRole('option', { name: 'No user', exact: true }).click();
  await signedOut;
}

/** The claims of the JWT in the login cookie `bc`, or undefined without the cookie. */
export async function claimsOfTheLoginCookie(page: Page, address: string) {
  const cookie = (await page.context().cookies(address)).find(({ name }) => name === 'bc');
  if (!cookie) return undefined;
  const [, payload] = cookie.value.split('.');
  return { cookie, claims: JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { sub: string; groups: string[] } };
}

/** Picks a user task or a case by its title in the drop-down of the dev shell. */
export async function pickTheEntry(page: Page, kind: 'User tasks' | 'Cases', title: string) {
  // A toggle button of Angular Material has the role radio, so the text finds the button.
  await page.getByTestId('dev-shell-bar').getByText(kind, { exact: true }).click();
  const field = page.getByTestId('entry-picker').locator('input');
  await field.click();
  await field.fill(title);
  await page.getByRole('option', { name: title, exact: true }).click();
}

/** Chooses the language in the dev shell's own choice of the language. */
export async function chooseTheLanguage(page: Page, language: string) {
  await page.getByTestId('language-choice').getByRole('combobox').first().click();
  await page.getByRole('option', { name: language, exact: true }).click();
}

/**
 * Where the header, the frame of the areas and the areas are. The places of the areas count from
 * the frame, so a bar above the page or a note of the cockpit above the form shifts nothing. The
 * dev shell's own bar takes some of the height of the window, so an area says whether it starts at
 * the top of the frame and ends at its bottom instead of giving its height.
 */
export async function layoutOfThePage(page: Page, header: string, frame: string) {
  const headerBox = await page.locator(header).first().boundingBox();
  const frameBox = await page.locator(frame).boundingBox();
  const areas = await page
    .locator(frame)
    .locator(':scope > section[data-bc-area]')
    .evaluateAll((sections) =>
      sections.map((section) => {
        const box = section.getBoundingClientRect();
        const frameBox = section.parentElement!.getBoundingClientRect();
        return {
          area: section.getAttribute('data-bc-area'),
          x: Math.round(box.x - frameBox.x),
          width: Math.round(box.width),
          isAtTheTop: Math.round(box.top) === Math.round(frameBox.top),
          isAtTheBottom: Math.round(box.bottom) === Math.round(frameBox.bottom),
        };
      }),
    );
  return { headerHeight: Math.round(headerBox!.height), frame: { x: Math.round(frameBox!.x), width: Math.round(frameBox!.width) }, areas };
}
