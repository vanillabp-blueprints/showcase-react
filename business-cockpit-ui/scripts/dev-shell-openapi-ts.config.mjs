import { defineConfig } from '@hey-api/openapi-ts';

// The clients of every dev shell, with the plugins and options of the cockpit's own client: the
// official GUI API of the simulator, and the calls of `/dev-shell/user/**` from the OpenAPI file
// of the dev shell simulator. Each dev shell package runs it in its own folder.
const client = (name) => ({
  input: `../../openapi/${name}.yaml`,
  output: `src/generated/${name}`,
  plugins: [
    { name: '@hey-api/client-fetch', throwOnError: true, exportFromIndex: true },
    '@hey-api/typescript',
    {
      name: '@hey-api/sdk',
      operations: { strategy: 'byTags', containerName: '{{name}}Api', methods: 'instance' },
      paramsStructure: 'flat',
      responseStyle: 'data',
    },
  ],
});

export default defineConfig([client('official-gui-api'), client('dev-shell-simulator-api')]);
