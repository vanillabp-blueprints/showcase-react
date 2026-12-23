// How `npm run generate:client` writes the clients: @hey-api/openapi-ts reads an OpenAPI file and
// writes TypeScript. Nobody writes a call with a path by hand.
//
// - src/generated/loan-approval: the API of the workflow module, which the start form calls. Its
//   file is in the Maven module gui-api, next to the interface the module implements.
// - src/generated/process-driver: the API of the process driver, which the dev shell calls. Its
//   file lives in the Maven module of the driver.
import { defineConfig } from '@hey-api/openapi-ts';

const plugins = (tag) => [
  // An answer which is not a success throws, see the error interceptor in src/shared/api.ts.
  { name: '@hey-api/client-fetch', throwOnError: true, exportFromIndex: true },
  '@hey-api/typescript',
  {
    name: '@hey-api/sdk',
    // One class per tag, named like the Java client: the tag `${tag}` becomes a class ending in Api.
    operations: { strategy: 'byTags', containerName: '{{name}}Api', methods: 'instance' },
    // A method takes one object with all parameters, the body under the name of its schema.
    paramsStructure: 'flat',
    // A method returns the data of the answer, not the answer.
    responseStyle: 'data',
  },
];

export default defineConfig([
  { input: '../gui-api/loan-approval.yaml', output: 'src/generated/loan-approval', plugins: plugins('loan-approval') },
  { input: '../test-driver/src/main/resources/loan-approval/openapi/process-driver.yaml', output: 'src/generated/process-driver', plugins: plugins('process-driver') },
]);
