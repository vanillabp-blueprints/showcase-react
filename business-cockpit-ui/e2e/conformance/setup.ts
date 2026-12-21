// Sets up the data of the conformance test of the VanillaBP kit, the way a workflow module does:
// it registers each conformance module at the BPMS API of the simulator and reports one user task
// per module. The simulator keeps its data in memory only, so this runs again for every test run.

import { expect, type APIRequestContext } from '@playwright/test';
import { randomUUID } from 'node:crypto';

const bpmsApiBasePath = '/bpms/api/v1_1';

export interface ConformanceUser {
  id: string;
  // A group of the user, so the cockpit shows the modules to them.
  group: string;
}

/** The ids of the user tasks, one per module, and the page of each in the cockpit. */
export interface PageOfAConformanceModule {
  moduleId: string;
  path: string;
}

async function registerConformanceModule(request: APIRequestContext, addressOfTheModules: string, moduleId: string, user: ConformanceUser) {
  const answer = await request.post(`${bpmsApiBasePath}/workflow-module/${encodeURIComponent(moduleId)}`, {
    data: { id: moduleId, uri: `${addressOfTheModules}/wm/${moduleId}`, accessibleToGroups: [user.group] },
  });
  expect(answer.status(), await answer.text()).toBe(200);
}

// Claiming is hard in this cockpit (Q-CLAIM). The test of the kit fills in the form before it
// claims, and the barrier over the page of an unclaimed task would take every click. So the test
// user is the assignee as well as a candidate.
async function reportConfirmRideTask(request: APIRequestContext, moduleId: string, user: ConformanceUser) {
  const userTaskId = `conformance-${moduleId}`;
  const answer = await request.post(`${bpmsApiBasePath}/usertask/created`, {
    data: {
      id: `event-${randomUUID()}`,
      userTaskId,
      timestamp: new Date().toISOString(),
      workflowModuleId: moduleId,
      bpmnProcessId: 'TaxiRide',
      taskDefinition: 'confirmRide',
      title: { en: 'Confirm ride', de: 'Fahrt bestätigen' },
      uiUriType: 'ES_MODULES',
      uiUriPath: '/bc-manifest.json',
      candidateUsers: [user.id],
      assignee: user.id,
    },
  });
  expect(answer.status(), await answer.text()).toBe(200);
  return userTaskId;
}

/** Registers every conformance module and reports its user task. Returns the page of each task. */
export async function setUpTheConformanceModules(
  request: APIRequestContext,
  addressOfTheModules: string,
  moduleIds: string[],
  user: ConformanceUser,
): Promise<PageOfAConformanceModule[]> {
  const pages: PageOfAConformanceModule[] = [];
  for (const moduleId of moduleIds) {
    await registerConformanceModule(request, addressOfTheModules, moduleId, user);
    const userTaskId = await reportConfirmRideTask(request, moduleId, user);
    pages.push({ moduleId, path: `/tasks/${encodeURIComponent(userTaskId)}` });
  }
  return pages;
}
