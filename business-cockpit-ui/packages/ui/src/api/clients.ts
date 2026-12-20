// Both generated clients of the GUI API take the one base path. Code of the user interface
// imports the API classes from here, so the base path is set before the first request.
import { client as officialGuiApiClient } from './generated/official-gui-api';
import { client as cockpitGuiApiClient } from './generated/cockpit-gui-api';
import { guiApiBasePath } from './basePath';
import { loadThePageAgainOnEvery401 } from './client';

officialGuiApiClient.setConfig({ baseUrl: guiApiBasePath });
cockpitGuiApiClient.setConfig({ baseUrl: guiApiBasePath });
loadThePageAgainOnEvery401(officialGuiApiClient);
loadThePageAgainOnEvery401(cockpitGuiApiClient);

export { officialGuiApiClient, cockpitGuiApiClient };
export {
  OfficialCurrentUserApi,
  OfficialNotificationConfigApi,
  OfficialTasklistApi,
  OfficialWorkflowlistApi,
  OfficialWorkflowModulesApi,
} from './generated/official-gui-api';
export { LoginApi, UpdatesApi, UserRightsApi, UserSettingsApi } from './generated/cockpit-gui-api';
