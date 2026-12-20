import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // The cockpit serves the user interface at the root of its origin.
  base: '/',
});
