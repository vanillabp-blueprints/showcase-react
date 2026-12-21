import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The dev server of the test application in test-app/. It runs the dev shell with the React test
// module of e2e/modules, as a module developer runs it with their own module. The simulator runs
// on port 8079. The dev server forwards its paths, so the cookie travels along and the browser
// sees one origin only.
const simulator = 'http://127.0.0.1:8079';

export default defineConfig({
  root: 'test-app',
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5174,
    strictPort: true,
    proxy: {
      '/official-api': simulator,
      '/dev-shell': simulator,
      '/wm': simulator,
    },
  },
});
