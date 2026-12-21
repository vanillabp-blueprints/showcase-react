// The names and types of the event protocol between a web component of a module and the cockpit.
// The code of the module's side is in the module kit, the code of the cockpit's side in the host.

/** A part asks the cockpit for something. Dispatched on the web component, it does not bubble. */
export const REQUEST_EVENT = 'bc-request';
/** The cockpit answers a request, once, on the same web component. */
export const RESPONSE_EVENT = 'bc-response';
/** The cockpit delivers a message from another area of the same page. */
export const MESSAGE_EVENT = 'bc-message';

/** Every action a part may ask. The key is the action written in upper case words. */
export const ACTIONS = Object.freeze({
  USER_TASK_OPEN: 'userTask.open',
  USER_TASK_NAVIGATE_TO_WORKFLOW: 'userTask.navigateToWorkflow',
  USER_TASK_CLAIM: 'userTask.claim',
  USER_TASK_UNCLAIM: 'userTask.unclaim',
  USER_TASK_ASSIGN: 'userTask.assign',
  USER_TASK_UNASSIGN: 'userTask.unassign',
  WORKFLOW_NAVIGATE_TO_WORKFLOW: 'workflow.navigateToWorkflow',
  WORKFLOW_GET_USER_TASKS: 'workflow.getUserTasks',
  PAGE_SEND_TO: 'page.sendTo',
  PAGE_SUBSCRIBE: 'page.subscribe',
  PAGE_UNSUBSCRIBE: 'page.unsubscribe',
  COCKPIT_SHOW_NOTIFICATION: 'cockpit.showNotification',
  COCKPIT_OPEN_DIALOG: 'cockpit.openDialog',
  COCKPIT_CLOSE_DIALOG: 'cockpit.closeDialog',
} as const);

export type BcAction = (typeof ACTIONS)[keyof typeof ACTIONS];

export type BcErrorCode = 'UNKNOWN_ACTION' | 'REFUSED' | 'FAILED' | 'NO_TARGET' | 'TIMEOUT' | 'DISCONNECTED';

/** Each error code, mapped to itself, so code can name it without a string of its own. */
export const ERROR_CODES: Readonly<{ [code in BcErrorCode]: code }> = Object.freeze({
  UNKNOWN_ACTION: 'UNKNOWN_ACTION',
  REFUSED: 'REFUSED',
  FAILED: 'FAILED',
  NO_TARGET: 'NO_TARGET',
  TIMEOUT: 'TIMEOUT',
  DISCONNECTED: 'DISCONNECTED',
});

/** How long a part waits for an answer before it gives up with TIMEOUT. */
export const DEFAULT_TIMEOUT_MS = 30_000;

/** A dialog waits for the user, so its request never times out by default. */
export const ACTIONS_WITHOUT_TIMEOUT: readonly string[] = Object.freeze([ACTIONS.COCKPIT_OPEN_DIALOG]);

/** The detail of a `bc-request` event. */
export interface BcRequest {
  requestId: string;
  action: string;
  args: Record<string, unknown>;
}

/** The detail of a `bc-response` event. */
export type BcResponse =
  | { requestId: string; ok: true; result?: unknown }
  | { requestId: string; ok: false; error: BcResponseError };

export interface BcResponseError {
  code: BcErrorCode | string;
  /** The HTTP status of a REFUSED request. */
  status?: number;
  message?: string;
}

/** The detail of a `bc-message` event. */
export interface BcMessage {
  subscriptionId: string;
  from: string;
  message: unknown;
}
