// The OpenAPI files that `scripts/fetch-openapi.mjs` put into `openapi/` at the root.
// The simulator checks requests against them, so it accepts exactly what the cockpit accepts.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';

export interface OpenApiOperation {
  operationId: string;
  parameters?: Array<{ in: string; name: string; required?: boolean }>;
  requestBody?: { required?: boolean; content: Record<string, { schema: object }> };
  responses: Record<string, unknown>;
}

export interface OpenApiDocument {
  servers: Array<{ url: string }>;
  paths: Record<string, Record<string, OpenApiOperation>>;
  components: { schemas: Record<string, object> };
}

const openApiFolder = join(import.meta.dirname, '..', '..', 'openapi');

export function readOpenApiFile(name: string): OpenApiDocument {
  const file = join(openApiFolder, `${name}.yaml`);
  try {
    // The examples of the files hold dates; as strings they stay what the request carries.
    return parse(readFileSync(file, 'utf8'), { schema: 'core' }) as OpenApiDocument;
  } catch (error) {
    throw new Error(`Cannot read ${file}. Run "npm run generate:simulator-types" first.`, { cause: error });
  }
}
