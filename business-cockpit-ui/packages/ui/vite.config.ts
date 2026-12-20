import { defineConfig, type Connect, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// The backend, or the simulator of the end-to-end tests, names this address. So the dev server
// listens on it and refuses to start on another one.
const devServerHost = '127.0.0.1';
const devServerPort = 5173;

// index.html is the shell and names the files of the current build. A cached shell would load the
// files of an old build. The nginx image sends the same header, so development behaves the same.
const neverCacheTheShell: Connect.NextHandleFunction = (request, response, next) => {
  const asksForThePage = request.headers.accept?.includes('text/html') || request.url?.endsWith('.html');
  if (asksForThePage) {
    response.setHeader('Cache-Control', 'no-cache');
  }
  next();
};

const shellIsNeverCached: Plugin = {
  name: 'shell-is-never-cached',
  configureServer: (server) => {
    server.middlewares.use(neverCacheTheShell);
  },
  configurePreviewServer: (server) => {
    server.middlewares.use(neverCacheTheShell);
  },
};

export default defineConfig({
  plugins: [react(), shellIsNeverCached],
  // The cockpit serves the user interface at the root of its origin, in development as well.
  base: '/',
  // A single-page application: the dev server answers an unknown path with index.html.
  appType: 'spa',
  build: {
    // Every file but index.html lies below /assets/, so one rule can open or cache all of them.
    assetsDir: 'assets',
  },
  server: {
    host: devServerHost,
    port: devServerPort,
    strictPort: true,
    // The browser opens the backend, which forwards no WebSocket. So the hot reload connects to
    // the dev server directly.
    hmr: { clientPort: devServerPort },
  },
});
