// Both generated clients of the GUI API take the one base path. Code of the user interface
// imports the API classes from here, so the base path is set before the first request.
import { client as officialGuiApiClient } from './generated/official-gui-api';
import { createClient, createConfig } from './generated/official-gui-api/client';
import { client as cockpitGuiApiClient } from './generated/cockpit-gui-api';
import { guiApiBasePath } from './basePath';
import { keepTheStatusOfEveryError, loadThePageAgainOnEvery401, staySilentWhileThePageGoesAway } from './client';

officialGuiApiClient.setConfig({ baseUrl: guiApiBasePath });
cockpitGuiApiClient.setConfig({ baseUrl: guiApiBasePath });
for (const client of [officialGuiApiClient, cockpitGuiApiClient]) {
  loadThePageAgainOnEvery401(client);
  keepTheStatusOfEveryError(client);
  staySilentWhileThePageGoesAway(client);
}

// The same endpoints of the task list below the base path of the user's own tasks. The backend
// answers there what is assigned to the user or names the user as a candidate. So `My tasks` and
// its count ask this client, never the first one with a filter on the assignee.
const usersOwnTasksClient = createClient(createConfig({ baseUrl: `${guiApiBasePath}/current-user`, throwOnError: true }));
loadThePageAgainOnEvery401(usersOwnTasksClient);
keepTheStatusOfEveryError(usersOwnTasksClient);
staySilentWhileThePageGoesAway(usersOwnTasksClient);

export { officialGuiApiClient, cockpitGuiApiClient, usersOwnTasksClient };
export {
  OfficialCurrentUserApi,
  OfficialNotificationConfigApi,
  OfficialTasklistApi,
  OfficialWorkflowlistApi,
  OfficialWorkflowModulesApi,
} from './generated/official-gui-api';
export { LoginApi, UpdatesApi, UserRightsApi, UserSettingsApi } from './generated/cockpit-gui-api';
