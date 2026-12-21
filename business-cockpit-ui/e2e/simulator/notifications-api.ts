// The settings of the notifications below `/gui/api/v1/notifications`, as the cockpit library
// answers them with its one channel, the e-mail. The simulator sends no mail; the integration test
// of the backend proves that a mail reaches Mailpit.

import type {
  NotificationConfiguration,
  NotificationMedium,
  NotificationWorkflow,
  RecipientMediumConfiguration,
} from './generated/official-gui-api/types.gen.ts';
import type { GuiApiAnswer } from './gui-api.ts';
import type { TestUser } from './users.ts';
import type { StoredUserTask } from './store.ts';

const email: NotificationMedium = { type: 'email', name: { de: 'E-Mail', en: 'Email' } };
const fieldOfTheAddress = 'emailAddress';

// The text the cockpit library answers for an address that is not one mailbox.
const notOneMailbox = `'${fieldOfTheAddress}' has to be one mailbox, like 'jane@example.com' or 'Jane Doe <jane@example.com>', and not a list of addresses or a group`;
const oneMailbox = /^(?:[^<>,;]*<)?[^\s<>,;@]+@[^\s<>,;@]+\.[^\s<>,;@]+>?$/;

// What each user chose, by user id. The cockpit keeps it in the document of the user.
const configurationOfEachUser = new Map<string, NotificationConfiguration>();
const addressOfEachUser = new Map<string, string>();

function recipientConfigurationOf(user: TestUser): RecipientMediumConfiguration[] {
  return [{
    medium: email.type,
    name: email.name,
    values: [{
      type: fieldOfTheAddress,
      title: { de: 'E-Mail-Adresse', en: 'E-mail address' },
      description: { de: 'Adresse für die Benachrichtigung aller Aufgaben', en: 'Address used for notifications of all tasks' },
      // The address of the login is the suggestion, until the user writes another one.
      value: addressOfEachUser.get(user.id) || user.email,
    }],
  }];
}

// The processes of which the user may see user tasks, each once.
function workflowsOf(visibleUserTasks: StoredUserTask[]): NotificationWorkflow[] {
  const byKey = new Map<string, NotificationWorkflow>();
  for (const { workflowModuleId, bpmnProcessId, workflowTitle } of visibleUserTasks) {
    const key = `${workflowModuleId}#${bpmnProcessId}`;
    if (!byKey.has(key)) {
      byKey.set(key, { workflowModuleId, bpmnProcessId, workflowTitle });
    }
  }
  return [...byKey.values()];
}

export function answerNotificationRequest(
  user: TestUser,
  method: string,
  path: string,
  body: unknown,
  visibleUserTasks: () => StoredUserTask[],
): GuiApiAnswer | undefined {
  if (method === 'GET' && path === '/notifications/media') {
    return { status: 200, json: [email] };
  }
  if (method === 'GET' && path === '/notifications/config') {
    return { status: 200, json: configurationOfEachUser.get(user.id) ?? {} };
  }
  if (method === 'PUT' && path === '/notifications/config') {
    configurationOfEachUser.set(user.id, (body ?? {}) as NotificationConfiguration);
    return { status: 200 };
  }
  if (method === 'GET' && path === '/notifications/recipient-config') {
    return { status: 200, json: recipientConfigurationOf(user) };
  }
  const mediumType = /^\/notifications\/recipient-config\/([^/]+)$/.exec(path)?.[1];
  if (method === 'PUT' && mediumType) {
    if (decodeURIComponent(mediumType) !== email.type) {
      return { status: 404 };
    }
    const address = ((body ?? {}) as Record<string, string>)[fieldOfTheAddress]?.trim() ?? '';
    if (address && !oneMailbox.test(address)) {
      return { status: 400, text: notOneMailbox };
    }
    addressOfEachUser.set(user.id, address);
    return { status: 200 };
  }
  if (method === 'GET' && path === '/notifications/workflows') {
    return { status: 200, json: workflowsOf(visibleUserTasks()) };
  }
  return undefined;
}
