import vue from '@vitejs/plugin-vue';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// The workflow module and the dev shell simulator run on the ports of their README: the module
// in the application (port 8090), the simulator on 8079. The dev server forwards what the dev
// shell asks for: the cockpit API and the dev shell below /official-api and /dev-shell to the
// simulator, and everything below /wm/<module id> to the module, with /wm taken off.
const module = process.env.WORKFLOW_MODULE_ADDRESS ?? 'http://127.0.0.1:8090';
const simulator = process.env.SIMULATOR_ADDRESS ?? 'http://127.0.0.1:8079';
// The browser tests start a dev server of their own and name its port.
const port = Number(process.env.DEV_SHELL_PORT ?? 5176);

// The dev shell imports '@acme/bc-theme/src/tokens.css', which the published package of the theme
// does not ship (its 'files' name only 'dist'). Until it does, the tokens come from the checkout of
// the cockpit's user interface next to this project, or from BC_THEME_TOKENS.
const tokens = process.env.BC_THEME_TOKENS ?? fileURLToPath(new URL('../../../business-cockpit-ui/packages/bc-theme/src/tokens.css', import.meta.url));
const publishedTokens = fileURLToPath(new URL('./node_modules/@acme/bc-theme/src/tokens.css', import.meta.url));

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@generated': fileURLToPath(new URL('./src/generated/process-driver/index.ts', import.meta.url)),
      '@loan-maintenance-client': fileURLToPath(new URL('./src/generated/loan-maintenance/index.ts', import.meta.url)),
      '@loan-maintenance': fileURLToPath(new URL('./src/loan-maintenance.ts', import.meta.url)),
      '@shared/': fileURLToPath(new URL('./src/shared/', import.meta.url)),
      '@shared': fileURLToPath(new URL('./src/shared/index.ts', import.meta.url)),
      '@data': fileURLToPath(new URL('./src/data', import.meta.url)),
      '@assess-loan-at-risk': fileURLToPath(new URL('./src/assess-loan-at-risk', import.meta.url)),
      '@portfolio-review-start': fileURLToPath(new URL('./src/portfolio-review-start', import.meta.url)),
      '@portfolio-review-page': fileURLToPath(new URL('./src/portfolio-review-page', import.meta.url)),
      '@gui-client': fileURLToPath(new URL('./src/shared/api.ts', import.meta.url)),
      ...(existsSync(publishedTokens) ? {} : { '@acme/bc-theme/src/tokens.css': tokens }),
    },
  },
  server: {
    host: '127.0.0.1',
    port,
    strictPort: true,
    proxy: {
      '/official-api': simulator,
      '/dev-shell': simulator,
      '/wm': { target: module, rewrite: (path) => path.replace(/^\/wm/, '') },
    },
  },
  test: { environment: 'happy-dom', include: ['test/**/*.test.ts'] },
});
