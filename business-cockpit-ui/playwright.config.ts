import { defineConfig, devices } from '@playwright/test';

// The end-to-end tests run against the simulator of the UI repository and need no Java.
// The browser opens the simulator, which passes every path it does not answer itself to the
// dev server of the user interface.
const simulatorAddress = 'http://127.0.0.1:8079';
const devServerAddress = 'http://127.0.0.1:5173';

export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.spec.ts',
  fullyParallel: false,
  // All tests share the one simulator, its data in memory and the test users. Tests at the same
  // time would change the settings and the counts another test looks at.
  workers: 1,
  forbidOnly: !!process.env.CI,
  reporter: [['list']],
  use: {
    baseURL: simulatorAddress,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'npm run simulator',
      url: `${simulatorAddress}/gui/api/v1/app/info`,
      // Another simulator on the same port would answer with its own data.
      reuseExistingServer: false,
      stdout: 'pipe',
      stderr: 'pipe',
    },
    {
      command: 'npm run dev',
      url: devServerAddress,
      reuseExistingServer: false,
      stdout: 'pipe',
      stderr: 'pipe',
    },
  ],
});
