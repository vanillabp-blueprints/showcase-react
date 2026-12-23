import { execFileSync } from 'node:child_process';

// The end-to-end tests run against the simulator of the UI repository by default. With
// BC_COCKPIT_URL set, the specs that support it run against a running cockpit backend instead:
// the user logs in at Keycloak, the reports go to the real BPMS API with its user, and the test
// modules come from the module server of e2e/running-cockpit/module-server.ts.

/** The address of the running cockpit backend, or undefined when the tests run against the simulator. */
export const runningCockpitUrl = process.env.BC_COCKPIT_URL;

export const againstARunningCockpit = runningCockpitUrl !== undefined;

/** The port of the server that plays the web servers of the test modules for a running cockpit. */
export const moduleServerPort = Number(process.env.BC_MODULE_SERVER_PORT ?? 8077);

// The user the workflow modules report with, of the profile local of the backend.
const bpmsApiUser = { username: process.env.BPMS_API_USERNAME ?? 'local', password: process.env.BPMS_API_PASSWORD ?? 'local' };

/**
 * The headers a report to the BPMS API needs. The simulator takes every report, the backend only
 * those of its BPMS API user.
 */
export function bpmsApiHeaders(): Record<string, string> {
  if (!againstARunningCockpit) {
    return {};
  }
  return { Authorization: `Basic ${Buffer.from(`${bpmsApiUser.username}:${bpmsApiUser.password}`).toString('base64')}` };
}

/**
 * The address a test module registers with. The simulator serves the files of the test modules
 * itself and never calls this address. A running cockpit forwards /wm/<id>/ to it.
 */
export function addressOfATestModule(moduleId: string) {
  return againstARunningCockpit ? `http://127.0.0.1:${moduleServerPort}/wm/${encodeURIComponent(moduleId)}` : `http://${moduleId}.test`;
}

/**
 * The group of no test user. The BPMS API of the cockpit has no way to remove a module, so a test
 * against a running cockpit hides a module it registered by giving it this group.
 */
export const groupOfNobody = 'NOBODY_HAS_THIS_GROUP';

// The MongoDB container of the docker-compose.yaml of the backend repository.
const mongoContainer = process.env.BC_MONGODB_CONTAINER ?? 'business-cockpit-backend-mongo-1';
const mongoAddress = process.env.BC_MONGODB_URI ?? 'mongodb://business-cockpit:business-cockpit@localhost:27017/business-cockpit';

/**
 * Empties the user tasks and cases of a running cockpit on a developer's machine. The cockpit has no
 * API for it, so the test removes them from its MongoDB, as `docker compose down -v` would. A test
 * that reads a list needs it, because the rows of earlier runs would fill the first page.
 */
export function forgetAllUserTasksAndCasesOfTheRunningCockpit() {
  execFileSync('docker', ['exec', mongoContainer, 'mongosh', '--quiet', mongoAddress, '--eval', 'db.usertask.deleteMany({}); db.workflow.deleteMany({});'], {
    stdio: 'pipe',
  });
}
