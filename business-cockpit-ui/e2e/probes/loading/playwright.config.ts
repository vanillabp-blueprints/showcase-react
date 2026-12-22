// The measurement of the loading paths in the React cockpit. It runs the production build of the
// cockpit as the skill generated it behind the simulator, and nginx in front of both, which serves
// the blueprints below /wm/loan-approval/. Run it with `npm run probe:loading`, which builds first.
import { defineConfig, devices } from '@playwright/test';
// @ts-expect-error A plain JavaScript module without types.
import { cockpitPort, simulatorPort } from './nginx.mjs';

export default defineConfig({
  testDir: '.',
  testMatch: 'loading.spec.ts',
  globalSetup: './global-setup.ts',
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  timeout: 900_000,
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'node e2e/simulator/server.ts',
      cwd: '../../..',
      url: `http://127.0.0.1:${simulatorPort}/gui/api/v1/app/info`,
      env: { BC_SIMULATOR_PORT: String(simulatorPort), BC_DEV_SERVER_PORT: String(cockpitPort) },
      reuseExistingServer: false,
      stdout: 'pipe',
      stderr: 'pipe',
    },
    {
      command: `node ../../node_modules/vite/bin/vite.js preview --outDir ../../e2e/probes/.work/loading/cockpit --host 127.0.0.1 --port ${cockpitPort} --strictPort`,
      cwd: '../../../packages/ui',
      url: `http://127.0.0.1:${cockpitPort}`,
      reuseExistingServer: false,
      stdout: 'pipe',
      stderr: 'pipe',
    },
  ],
});
