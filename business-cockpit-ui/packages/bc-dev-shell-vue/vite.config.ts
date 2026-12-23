import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

// The dev server of the test application in test-app/. It runs the dev shell with the Vue test
// module of e2e/modules, as a module developer runs it with their own module. The simulator runs
// on port 8079. The dev server forwards its paths, so the cookie travels along and the browser
// sees one origin only.
const simulator = 'http://127.0.0.1:8079';

export default defineConfig({
  root: 'test-app',
  plugins: [vue()],
  server: {
    host: '127.0.0.1',
    port: 5175,
    strictPort: true,
    proxy: {
      '/official-api': simulator,
      '/dev-shell': simulator,
      '/wm': simulator,
    },
  },
});
