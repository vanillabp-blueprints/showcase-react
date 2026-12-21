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
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    // Firefox draws a lower highest element than Chromium, so the end of a list of 1,000,000 entries
    // is checked there as well. The other tests run in Chromium only.
    { name: 'firefox', use: { ...devices['Desktop Firefox'] }, grep: /SRCH-025/ },
  ],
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
    // The dev shells, one per framework, each with the test module of its framework. Each builds
    // its package first, so it runs what a module developer installs.
    ...[
      { framework: 'react', port: 5174 },
      { framework: 'vue', port: 5175 },
      { framework: 'angular', port: 5176 },
    ].map(({ framework, port }) => ({
      command: `npm run dev --workspace packages/bc-dev-shell-${framework}`,
      url: `http://127.0.0.1:${port}`,
      reuseExistingServer: false,
      timeout: 180_000,
      stdout: 'pipe' as const,
      stderr: 'pipe' as const,
    })),
  ],
});
