import { defineConfig } from '@hey-api/openapi-ts';

// The types library needs the types of the data only, no client. So the one plugin is
// `@hey-api/typescript`, the same tool and version the user interface generates its client with.
const typesOf = (name) => ({
  input: `../../openapi/${name}.yaml`,
  output: `src/generated/${name}`,
  plugins: ['@hey-api/typescript'],
});

export default defineConfig([typesOf('official-gui-api'), typesOf('cockpit-gui-api')]);
