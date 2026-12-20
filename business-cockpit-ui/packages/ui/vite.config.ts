import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The backend, or the simulator of the end-to-end tests, names this address. So the dev server
// listens on it and refuses to start on another one.
const devServerHost = '127.0.0.1';
const devServerPort = 5173;

export default defineConfig({
  plugins: [react()],
  // The cockpit serves the user interface at the root of its origin, in development as well.
  base: '/',
  // A single-page application: the dev server answers an unknown path with index.html.
  appType: 'spa',
  server: {
    host: devServerHost,
    port: devServerPort,
    strictPort: true,
    // The browser opens the backend, which forwards no WebSocket. So the hot reload connects to
    // the dev server directly.
    hmr: { clientPort: devServerPort },
  },
});
