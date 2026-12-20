// The BPMS API of the simulator, under `/bpms/api/v1_1`, the way a workflow module reports.
// Each request is checked against `v1_1.yaml` of the cockpit version, as the cockpit checks it.
// A simulator that accepted more than the cockpit would let a wrong setup script pass, and the
// same script would fail against the backend.

import { Ajv, type ErrorObject, type ValidateFunction } from 'ajv';
import { createRequire } from 'node:module';
import { readOpenApiFile, type OpenApiOperation } from './openapi-files.ts';
import type { SimulatorStore } from './store.ts';

// ajv-formats is CommonJS and has no named export.
const addFormats = createRequire(import.meta.url)('ajv-formats') as (ajv: Ajv) => Ajv;

export interface BpmsApiAnswer {
  status: number;
  body?: string;
}

interface BpmsApiOperation {
  method: string;
  pathPattern: RegExp;
  pathParameterNames: string[];
  operationId: string;
  validateBody: ValidateFunction;
}

const bpmsApiFile = readOpenApiFile('bpms-api');
export const bpmsApiBasePath = bpmsApiFile.servers[0].url;

const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);
ajv.addSchema(bpmsApiFile, 'bpms-api.yaml');

function bodySchemaOf(operation: OpenApiOperation) {
  const schema = operation.requestBody?.content['application/json']?.schema as { $ref?: string } | undefined;
  if (!schema?.$ref) {
    throw new Error(`The BPMS API file has no JSON body for ${operation.operationId}.`);
  }
  return { $ref: `bpms-api.yaml${schema.$ref}` };
}

function patternOf(path: string) {
  const pathParameterNames: string[] = [];
  const pattern = path.replace(/\{([^}]+)\}/g, (_match, name: string) => {
    pathParameterNames.push(name);
    return '([^/]+)';
  });
  return { pathPattern: new RegExp(`^${pattern}$`), pathParameterNames };
}

// Fields the cockpit refuses to miss, although the file does not mark them as required. A module
// registers the address the cockpit forwards its parts to, and the cockpit answers 400 without it.
export const fieldsTheCockpitAlsoRequires: Record<string, string[]> = {
  registerWorkflowModule: ['uri'],
};

function withTheFieldsTheCockpitAlsoRequires(operationId: string, schema: object) {
  const alsoRequired = fieldsTheCockpitAlsoRequires[operationId];
  return alsoRequired ? { allOf: [schema, { required: alsoRequired }] } : schema;
}

export const bpmsApiOperations: BpmsApiOperation[] = Object.entries(bpmsApiFile.paths).flatMap(
  ([path, operationsOfPath]) => Object.entries(operationsOfPath).map(([method, operation]) => ({
    method: method.toUpperCase(),
    ...patternOf(path),
    operationId: operation.operationId,
    validateBody: ajv.compile(withTheFieldsTheCockpitAlsoRequires(operation.operationId, bodySchemaOf(operation))),
  })),
);

// One line of plain text that names each field which breaks the schema, as the cockpit says it.
function describeErrors(errors: ErrorObject[]) {
  const problems = errors.map((error) => {
    if (error.keyword === 'required') {
      return `'${(error.params as { missingProperty: string }).missingProperty}' is missing`;
    }
    const field = error.instancePath.replace(/^\//, '').replaceAll('/', '.') || 'the body';
    return `'${field}' ${error.message}`;
  });
  return `The request is not valid: ${[...new Set(problems)].join(', ')}.`;
}

type Report = Record<string, unknown>;

// The id in the path names the record. A body that names another record is refused with an
// empty body, as the file says.
function pathAndBodyNameTheSameRecord(parameters: Record<string, string>, body: Report) {
  return Object.entries(parameters).every(([name, value]) => body[name] === undefined || body[name] === value);
}

function applyReport(store: SimulatorStore, operationId: string, parameters: Record<string, string>, body: Report) {
  const report = body as never;
  switch (operationId) {
    case 'registerWorkflowModule': return store.registerWorkflowModule(parameters.id, report);
    case 'userTaskCreatedEvent':
    case 'userTaskUpdatedEvent': return store.reportUserTask(report);
    case 'userTaskCompletedEvent': return store.reportUserTask(report, 'COMPLETED');
    case 'userTaskCancelledEvent': return store.reportUserTask(report, 'CANCELLED');
    case 'userTaskSuspendedEvent': return store.suspendUserTask(report, true);
    case 'userTaskActivatedEvent': return store.suspendUserTask(report, false);
    case 'workflowCreatedEvent':
    case 'workflowUpdatedEvent': return store.reportWorkflow(report);
    case 'workflowCompletedEvent': return store.reportWorkflow(report, 'COMPLETED');
    case 'workflowCancelledEvent': return store.reportWorkflow(report, 'CANCELLED');
    case 'workflowSuspendedEvent': return store.suspendWorkflow(report, true);
    case 'workflowActivatedEvent': return store.suspendWorkflow(report, false);
    default: throw new Error(`The simulator does not know the BPMS operation ${operationId}.`);
  }
}

// Answers a request below the base path of the BPMS API, or undefined for a path the file
// does not name.
export function answerBpmsApiRequest(store: SimulatorStore, method: string, path: string, body: unknown): BpmsApiAnswer | undefined {
  for (const operation of bpmsApiOperations) {
    const match = method === operation.method ? operation.pathPattern.exec(path) : null;
    if (!match) {
      continue;
    }
    const parameters = Object.fromEntries(operation.pathParameterNames.map(
      (name, index) => [name, decodeURIComponent(match[index + 1])]));
    if (!operation.validateBody(body)) {
      return { status: 400, body: describeErrors(operation.validateBody.errors ?? []) };
    }
    if (!pathAndBodyNameTheSameRecord(parameters, body as Report)) {
      return { status: 400 };
    }
    applyReport(store, operation.operationId, parameters, body as Report);
    return { status: 200 };
  }
  return undefined;
}
