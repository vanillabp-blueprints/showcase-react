// A part of a workflow module must look and behave the same in its dev shell as in the cockpit. These
// tests open the same user task and the same case once in the cockpit and once in each dev shell,
// find the host element of the part by its name, and compare what surrounds it: the chain of
// elements up to <html>, and the styles that reach into its shadow root.

import { expect, test, type Page } from '@playwright/test';
import { elementPrefix, THEME_TOKENS } from '@acme/bc-module-kit';
import { forgetModule, registerModule } from '../fixtures/modules.ts';
import {
  collectConsoleErrors,
  devShells,
  devShellTester,
  openTheDevShell,
  reportUserTaskOfTheModule,
  reportWorkflowOfTheModule,
  type DevShellUnderTest,
} from '../fixtures/devShells.ts';

// The properties that pass from the page into a shadow root. A part takes its look from these and
// from the custom properties of the theme.
const inheritedProperties = [
  'color',
  'direction',
  'font-family',
  'font-size',
  'font-style',
  'font-weight',
  'letter-spacing',
  'line-height',
  'text-align',
  'text-transform',
  'visibility',
  'white-space',
  'word-spacing',
];
const themeProperties = Object.values(THEME_TOKENS);

// The same size of the window for the cockpit and the dev shell, so the boxes get the same room.
test.use({ viewport: { width: 1280, height: 800 } });
// Each test opens two pages in the cockpit and the same two in a dev shell.
test.describe.configure({ timeout: 120_000 });

/** What surrounds each part on the page: the chain of elements and the styles inside the shadow root. */
async function surroundingsOfTheParts(page: Page, frame: string, devShell: DevShellUnderTest) {
  const prefix = `${elementPrefix(devShell.module.id)}-`;
  await expect(page.locator(frame).locator('section[data-bc-area] > *').first()).toBeAttached();
  return page.locator(frame).evaluate(
    (frameElement, { prefix, inheritedProperties, themeProperties }) => {
      // The cockpit runs the production build of a module, the dev shell compiles its source while
      // the developer types. So a style differs in its spaces and comments, and Angular gives the
      // attributes that scope a component another number in each build.
      const comparable = (css: string) =>
        css
          .replace(/\/\*[\s\S]*?\*\//g, '')
          .replace(/\s+/g, ' ')
          .replace(/\s*([{};:,>])\s*/g, '$1')
          .replace(/;}/g, '}')
          .replace(/(_ngcontent|_nghost)-ng-c\d+/g, '$1-ng-c')
          .trim();
      const hosts = [...frameElement.querySelectorAll('section[data-bc-area] > *')].filter((element) => element.localName.startsWith(prefix));
      return hosts.map((host) => {
        const chain: Array<{ element: string; display: string; position: string; overflow: string }> = [];
        let element: Element | null = host;
        while (element) {
          const style = getComputedStyle(element);
          chain.push({ element: element === host ? 'the host element' : element.localName, display: style.display, position: style.position, overflow: style.overflow });
          element = element.parentElement;
        }
        const area = host.parentElement!;
        const root = host.shadowRoot;
        const firstElement = root ? [...root.children].find((child) => child.localName !== 'style' && child.localName !== 'link') : undefined;
        const stylesOf = (target: Element | undefined) => {
          if (!target) return undefined;
          const style = getComputedStyle(target);
          return {
            inherited: Object.fromEntries(inheritedProperties.map((property) => [property, style.getPropertyValue(property)])),
            // The Angular CLI writes the stylesheet of the theme again, with other spaces and
            // quotes. A custom property keeps its text as written, so only these are made equal.
            theme: Object.fromEntries(themeProperties.map((property) => [property, style.getPropertyValue(property).replace(/\s+/g, ' ').replaceAll('"', "'").trim()])),
          };
        };
        return {
          area: area.getAttribute('data-bc-area'),
          areaWidth: Math.round(area.getBoundingClientRect().width),
          chain,
          shadowRoot: root
            ? { mode: root.mode, styles: [...root.querySelectorAll('style')].map((style) => comparable(style.textContent ?? '')), adoptedStyleSheets: root.adoptedStyleSheets.length }
            : undefined,
          host: stylesOf(host),
          firstElementInTheShadowRoot: stylesOf(firstElement),
        };
      });
    },
    { prefix, inheritedProperties, themeProperties },
  );
}

for (const devShell of devShells) {
  test.describe(`the ${devShell.framework} dev shell against the cockpit`, () => {
    /** The pages to compare: a user task and a case of the dev shell's test module. */
    async function pagesToCompare(page: Page) {
      const now = Date.now();
      const workflowId = await reportWorkflowOfTheModule(page, devShell, `Compare case ${devShell.framework} ${now}`);
      const userTaskId = await reportUserTaskOfTheModule(page, devShell, `Compare task ${devShell.framework} ${now}`, workflowId);
      return [
        { path: `/tasks/${userTaskId}`, cockpitFrame: '[data-testid="task-form"]' },
        { path: `/workflows/${workflowId}`, cockpitFrame: '[data-testid="workflow-page"]' },
      ];
    }

    async function surroundingsInBoth(page: Page, path: string, cockpitFrame: string) {
      await page.request.post(`/dev-shell/user/${devShellTester}`);
      await page.goto(path);
      const inTheCockpit = await surroundingsOfTheParts(page, cockpitFrame, devShell);

      // Cookies do not tell ports apart, so the dev shell already has the tester signed in.
      await openTheDevShell(page, devShell, path);
      await expect(page.getByTestId('dev-shell-areas').locator('section[data-bc-area] > *').first()).toBeAttached();
      const inTheDevShell = await surroundingsOfTheParts(page, '[data-testid="dev-shell-areas"]', devShell);
      expect(inTheCockpit.length, `the cockpit draws the parts of ${path}`).toBeGreaterThan(0);
      return { inTheCockpit, inTheDevShell };
    }

    test('DS-018 every part sits in the same chain as in the cockpit', async ({ page }) => {
      const errors = collectConsoleErrors(page);
      const pages = await pagesToCompare(page);
      await registerModule(page.request, devShell.module.id);
      try {
        for (const { path, cockpitFrame } of pages) {
          const { inTheCockpit, inTheDevShell } = await surroundingsInBoth(page, path, cockpitFrame);
          const chainOf = (parts: typeof inTheCockpit) => parts.map(({ area, areaWidth, chain, shadowRoot }) => ({ area, areaWidth, chain, shadowRoot }));
          expect(chainOf(inTheDevShell), `the parts of ${path} sit in the same chain`).toEqual(chainOf(inTheCockpit));
          for (const part of inTheDevShell) {
            expect(part.shadowRoot?.mode, 'the host element has an open shadow root').toBe('open');
          }
        }
      } finally {
        await forgetModule(page.request, devShell.module.id);
      }
      expect(errors.filter((error) => !error.includes('404'))).toEqual([]);
    });

    test('DS-019 styles of host and shadow root match the cockpit', async ({ page }) => {
      const errors = collectConsoleErrors(page);
      const pages = await pagesToCompare(page);
      await registerModule(page.request, devShell.module.id);
      try {
        for (const { path, cockpitFrame } of pages) {
          const { inTheCockpit, inTheDevShell } = await surroundingsInBoth(page, path, cockpitFrame);
          const stylesOf = (parts: typeof inTheCockpit) =>
            parts.map(({ area, host, firstElementInTheShadowRoot, shadowRoot }) => ({ area, host, firstElementInTheShadowRoot, shadowRoot }));
          expect(stylesOf(inTheDevShell), `the parts of ${path} get the same styles`).toEqual(stylesOf(inTheCockpit));
          for (const part of inTheDevShell) {
            expect(Object.values(part.host!.theme).filter((value) => value === ''), 'every property of the theme has a value').toEqual([]);
          }
        }
      } finally {
        await forgetModule(page.request, devShell.module.id);
      }
      expect(errors.filter((error) => !error.includes('404'))).toEqual([]);
    });
  });
}
