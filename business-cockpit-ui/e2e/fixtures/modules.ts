// Registers the three test modules of e2e/modules with the simulator, the way a workflow module
// registers with the cockpit, and takes them back after the test. The simulator serves their built
// files below /wm/<id>/. Only `john` sees them, so the tests of other screens do not get their
// parts in the header.

import { expect, type APIRequestContext } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BcManifest } from '@acme/bc-module-kit';
import { addressOfATestModule, againstARunningCockpit, bpmsApiHeaders, groupOfNobody } from './target.ts';

export const groupOfTheModuleTesters = 'CUSTOMER_SERVICE';
export const moduleTester = 'john';

export interface TestModule {
  id: string;
  folder: string;
  process: string;
  task: string;
}

export const reactModule: TestModule = { id: 'react-test-module', folder: 'react-module', process: 'LoanApproval', task: 'assessRisk' };
export const vueModule: TestModule = { id: 'vue-test-module', folder: 'vue-module', process: 'CarRental', task: 'checkLicence' };
export const angularModule: TestModule = { id: 'angular-test-module', folder: 'angular-module', process: 'TaxiRide', task: 'confirmRide' };
export const testModules = [reactModule, vueModule, angularModule];

/** The manifest of the build the simulator serves, to know the file name of an entry. */
export function manifestOf(module: TestModule): BcManifest {
  return JSON.parse(readFileSync(join('e2e', 'modules', module.folder, 'dist', 'bc-manifest.json'), 'utf8')) as BcManifest;
}

export function fileOfEntry(module: TestModule, entry: string) {
  return `/wm/${module.id}/${manifestOf(module).entries[entry]}`;
}

export async function registerModule(request: APIRequestContext, moduleId: string, accessibleToGroups = [groupOfTheModuleTesters]) {
  const answer = await request.post(`/bpms/api/v1_1/workflow-module/${encodeURIComponent(moduleId)}`, {
    data: { id: moduleId, uri: addressOfATestModule(moduleId), accessibleToGroups },
    headers: bpmsApiHeaders(),
  });
  expect(answer.status(), await answer.text()).toBe(200);
}

export async function forgetModule(request: APIRequestContext, moduleId: string) {
  if (againstARunningCockpit) {
    await registerModule(request, moduleId, [groupOfNobody]);
    return;
  }
  const answer = await request.delete(`/simulator-api/workflow-module/${encodeURIComponent(moduleId)}`);
  expect([204, 404], `the simulator forgets the module ${moduleId}`).toContain(answer.status());
}
