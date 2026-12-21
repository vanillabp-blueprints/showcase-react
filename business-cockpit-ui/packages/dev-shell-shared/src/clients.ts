// The generated clients of the dev shell: the official GUI API of the simulator, and the calls of
// `/dev-shell/user/**` from the OpenAPI file of the dev shell simulator. No call is written by hand.
import { createClient, createConfig } from '../official-gui-api/client';
import { OfficialCurrentUserApi, OfficialTasklistApi, OfficialWorkflowlistApi, OfficialWorkflowModulesApi } from '../official-gui-api';
import { createClient as createSimulatorClient, createConfig as createSimulatorConfig } from '../dev-shell-simulator-api/client';
import { DevShellUserApi } from '../dev-shell-simulator-api';

export const defaultGuiApiAddress = '/official-api/gui/api/v1';
export const defaultSimulatorAddress = '';

// The generated client throws only the body of an answer which is not a success. This error keeps
// the status, so the dev shell can tell "there is none" (404) from a fault.
export class SimulatorError extends Error {
  constructor(
    readonly status: number,
    readonly body: unknown,
  ) {
    super(`The simulator answered ${status}.`);
  }
}

export function createDevShellClients(guiApiAddress = defaultGuiApiAddress, simulatorAddress = defaultSimulatorAddress) {
  const guiApiClient = createClient(createConfig({ baseUrl: guiApiAddress, throwOnError: true }));
  const simulatorClient = createSimulatorClient(createSimulatorConfig({ baseUrl: simulatorAddress, throwOnError: true }));
  for (const client of [guiApiClient, simulatorClient]) {
    client.interceptors.error.use((error, response) => (response ? new SimulatorError(response.status, error) : error));
  }
  return {
    userTasks: new OfficialTasklistApi({ client: guiApiClient }),
    workflows: new OfficialWorkflowlistApi({ client: guiApiClient }),
    currentUser: new OfficialCurrentUserApi({ client: guiApiClient }),
    workflowModules: new OfficialWorkflowModulesApi({ client: guiApiClient }),
    users: new DevShellUserApi({ client: simulatorClient }),
  };
}

export type DevShellClients = ReturnType<typeof createDevShellClients>;

/** The HTTP status of a failed call of a generated client, if it has one. */
export function statusOf(error: unknown): number | undefined {
  return error instanceof SimulatorError ? error.status : undefined;
}
