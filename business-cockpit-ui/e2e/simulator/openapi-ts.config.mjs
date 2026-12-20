import { defineConfig } from '@hey-api/openapi-ts';

// The simulator takes the types of its answers from the same OpenAPI files the user interface
// generates its client from. It needs the types only, no client.
const typesOf = (name) => ({
  input: `../../openapi/${name}.yaml`,
  // Node runs the simulator without a build step, and it needs the extension in each import.
  output: { path: `generated/${name}`, importFileExtension: '.ts' },
  plugins: ['@hey-api/typescript'],
});

export default defineConfig([typesOf('official-gui-api'), typesOf('cockpit-gui-api'), typesOf('bpms-api')]);
