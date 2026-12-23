// The tests of this workspace compare the cockpit with the dev shells. They need the same servers
// as the other end-to-end tests: the simulator, the user interface and the three dev shells. So the
// configuration of the repository is taken as it is, and only the folder of the tests changes.
import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/test';
import configOfTheRepository from '../../playwright.config.ts';

const rootOfTheRepository = fileURLToPath(new URL('../..', import.meta.url));
const servers = [configOfTheRepository.webServer ?? []].flat();

export default defineConfig({
  ...configOfTheRepository,
  testDir: '.',
  projects: [{ name: 'chromium', use: configOfTheRepository.projects?.[0]?.use }],
  // The servers start in the root of the repository, where their scripts are.
  webServer: servers.map((server) => ({ ...server, cwd: rootOfTheRepository })),
});
