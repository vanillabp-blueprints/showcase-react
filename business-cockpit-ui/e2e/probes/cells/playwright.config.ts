// The probe of the cells drawn by a workflow module. It runs the production build of the cockpit
// with the probe (cockpit/vite.config.ts) behind the simulator, on ports of its own, so it does not
// meet the end-to-end tests. Run it with `npm run probe:cells`, which builds first.
import { defineConfig, devices } from '@playwright/test';

const simulatorPort = 8089;
const cockpitPort = 5193;

export default defineConfig({
  testDir: '.',
  testMatch: 'cells.spec.ts',
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  timeout: 900_000,
  use: { baseURL: `http://127.0.0.1:${simulatorPort}` },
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
      command: `node ../../node_modules/vite/bin/vite.js preview --config ../../e2e/probes/cells/cockpit/vite.config.ts --outDir ../../e2e/probes/.work/cells/cockpit --host 127.0.0.1 --port ${cockpitPort} --strictPort`,
      cwd: '../../../packages/ui',
      url: `http://127.0.0.1:${cockpitPort}`,
      reuseExistingServer: false,
      stdout: 'pipe',
      stderr: 'pipe',
    },
  ],
});
