// The simulator checks the BPMS API like the cockpit. For every operation of the BPMS API file,
// one valid request gets the success status of the file, and the same request without a
// required field gets 400.

import { expect, test } from '@playwright/test';
import { fieldsTheCockpitAlsoRequires } from './bpms-api.ts';
import { readOpenApiFile } from './openapi-files.ts';

type Schema = {
  $ref?: string;
  allOf?: Schema[];
  type?: string;
  format?: string;
  enum?: string[];
  required?: string[];
  properties?: Record<string, Schema>;
  items?: Schema;
};

const bpmsApiFile = readOpenApiFile('bpms-api');
const schemas = bpmsApiFile.components.schemas as Record<string, Schema>;

function resolved(schema: Schema): Schema {
  return schema.$ref ? resolved(schemas[schema.$ref.split('/').at(-1)!]) : schema;
}

// The required fields of a schema, with all parts of an `allOf`.
function requiredFieldsOf(schema: Schema): { required: string[]; properties: Record<string, Schema> } {
  const own = resolved(schema);
  const parts = (own.allOf ?? []).map(requiredFieldsOf);
  return {
    required: [...(own.required ?? []), ...parts.flatMap((part) => part.required)],
    properties: Object.assign({}, ...parts.map((part) => part.properties), own.properties),
  };
}

function sampleValueOf(schema: Schema | undefined, name: string): unknown {
  const own = schema ? resolved(schema) : { type: 'string' };
  if (own.enum) {
    return own.enum[0];
  }
  switch (own.type) {
    case 'boolean': return true;
    case 'integer':
    case 'number': return 1;
    case 'array': return [];
    case 'object': return {};
    default: return own.format === 'date-time' ? '2026-12-20T10:00:00Z' : `${name}-1`;
  }
}

// The smallest body the file allows: only the required fields. A field that the path names
// takes the value of the path, so path and body name the same record.
function smallestValidBody(schema: Schema, pathValues: Record<string, string>) {
  const { required, properties } = requiredFieldsOf(schema);
  return Object.fromEntries(required.map((name) => [name, pathValues[name] ?? sampleValueOf(properties[name], name)]));
}

const operations = Object.entries(bpmsApiFile.paths).flatMap(([path, operationsOfPath]) =>
  Object.entries(operationsOfPath).map(([method, operation]) => ({ path, method, operation })));

for (const { path, method, operation } of operations) {
  const pathValues = Object.fromEntries(
    [...path.matchAll(/\{([^}]+)\}/g)].map(([, name]) => [name, `${operation.operationId}-${name}`]));
  const url = `${bpmsApiFile.servers[0].url}${path.replace(/\{([^}]+)\}/g, (_match, name: string) => pathValues[name])}`;
  const body = {
    ...smallestValidBody(operation.requestBody!.content['application/json'].schema as Schema, pathValues),
    ...Object.fromEntries((fieldsTheCockpitAlsoRequires[operation.operationId] ?? []).map((name) => [name, `${name}-1`])),
  };
  const successStatus = Number(Object.keys(operation.responses).find((status) => status.startsWith('2')));
  const firstRequiredField = Object.keys(body)[0];

  test(`PKG-070 the simulator checks the BPMS API like the cockpit: ${operation.operationId}`, async ({ request }) => {
    expect(Object.keys(operation.responses)).toContain('400');

    const validAnswer = await request.fetch(url, { method, data: body });
    expect(validAnswer.status(), await validAnswer.text()).toBe(successStatus);

    const { [firstRequiredField]: _left, ...bodyWithoutRequiredField } = body;
    const invalidAnswer = await request.fetch(url, { method, data: bodyWithoutRequiredField });
    expect(invalidAnswer.status()).toBe(400);
    expect(await invalidAnswer.text()).toContain(`'${firstRequiredField}' is missing`);

    for (const alsoRequired of fieldsTheCockpitAlsoRequires[operation.operationId] ?? []) {
      const { [alsoRequired]: _missing, ...bodyWithoutIt } = body;
      const answerWithoutIt = await request.fetch(url, { method, data: bodyWithoutIt });
      expect(answerWithoutIt.status(), `the cockpit also requires '${alsoRequired}'`).toBe(400);
    }
  });
}

test('PKG-070 the simulator keeps a user task by its userTaskId and refuses another one in the body', async ({ request }) => {
  const answer = await request.post(`${bpmsApiFile.servers[0].url}/usertask/task-a/updated`, {
    data: {
      id: 'event-1', userTaskId: 'task-b', timestamp: '2026-12-20T10:00:00Z', bpmnProcessId: 'process',
      taskDefinition: 'check', title: { en: 'Check' }, uiUriPath: '/', uiUriType: 'ES_MODULES',
    },
  });
  expect(answer.status()).toBe(400);
  expect(await answer.text()).toBe('');
});
