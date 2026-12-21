// The module's side of the event protocol. A part calls a function such as claim(); below it, the
// request goes to the cockpit as a DOM event on the part's own web component, and the cockpit
// answers with an event on the same element.
import {
  ACTIONS,
  ACTIONS_WITHOUT_TIMEOUT,
  DEFAULT_TIMEOUT_MS,
  ERROR_CODES,
  MESSAGE_EVENT,
  REQUEST_EVENT,
  RESPONSE_EVENT,
  type BcElementRef,
  type BcErrorCode,
  type BcMessage,
  type BcNotification,
  type BcRequest,
  type BcResponse,
  type BcSubscription,
  type BcUserTask,
  type BcWorkflow,
  type UserTask,
  type Workflow,
} from '@acme/bc-types';

/** The error a request is rejected with. */
export class BcRequestError extends Error {
  readonly code: BcErrorCode | string;
  readonly status?: number;
  readonly action: string;

  constructor(details: { code: string; message?: string; status?: number; action: string }) {
    super(details.message ?? `The cockpit answered ${details.action} with ${details.code}.`);
    this.name = 'BcRequestError';
    this.code = details.code;
    this.status = details.status;
    this.action = details.action;
  }
}

// crypto.randomUUID() exists in a secure context only. Over plain http on another host than
// localhost, a counter with a random part is enough: the id only has to be unique on one element.
let requestsSoFar = 0;
const randomPart = Math.random().toString(36).slice(2, 10);
function newRequestId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function' && globalThis.isSecureContext !== false) {
    return globalThis.crypto.randomUUID();
  }
  requestsSoFar += 1;
  return `${randomPart}-${requestsSoFar}`;
}

type RejectRequest = (error: BcRequestError) => void;

const openRequestsOf = new WeakMap<EventTarget, Map<string, RejectRequest>>();

/**
 * Sends a request to the cockpit and waits for its answer. Without timeoutMs it waits
 * DEFAULT_TIMEOUT_MS, or for ever for an action of ACTIONS_WITHOUT_TIMEOUT. 0 means no timeout.
 */
export function requestFromCockpit(
  element: HTMLElement,
  action: string,
  args: Record<string, unknown> = {},
  timeoutMs?: number,
): Promise<unknown> {
  const requestId = newRequestId();
  const waitAtMost = timeoutMs ?? (ACTIONS_WITHOUT_TIMEOUT.includes(action) ? 0 : DEFAULT_TIMEOUT_MS);
  return new Promise((resolve, reject) => {
    const openRequests = openRequestsOf.get(element) ?? new Map<string, RejectRequest>();
    openRequestsOf.set(element, openRequests);
    let timer: ReturnType<typeof setTimeout> | undefined;

    const finish = () => {
      element.removeEventListener(RESPONSE_EVENT, takeTheAnswer);
      openRequests.delete(requestId);
      clearTimeout(timer);
    };
    const fail: RejectRequest = (error) => {
      finish();
      reject(error);
    };
    function takeTheAnswer(event: Event) {
      const answer = (event as CustomEvent<BcResponse>).detail;
      if (answer?.requestId !== requestId) {
        return;
      }
      finish();
      if (answer.ok) {
        resolve(answer.result);
      } else {
        reject(new BcRequestError({ ...answer.error, action }));
      }
    }

    element.addEventListener(RESPONSE_EVENT, takeTheAnswer);
    openRequests.set(requestId, fail);
    if (waitAtMost > 0) {
      timer = setTimeout(
        () => fail(new BcRequestError({ code: ERROR_CODES.TIMEOUT, action, message: `The cockpit did not answer ${action} within ${waitAtMost} ms.` })),
        waitAtMost,
      );
    }
    const request: BcRequest = { requestId, action, args };
    element.dispatchEvent(new CustomEvent(REQUEST_EVENT, { bubbles: false, composed: false, detail: request }));
  });
}

/** Rejects every open request of the element with DISCONNECTED. Called when it leaves the page. */
export function rejectOpenRequests(element: HTMLElement): void {
  const openRequests = openRequestsOf.get(element);
  for (const [, fail] of [...(openRequests ?? [])]) {
    fail(new BcRequestError({ code: ERROR_CODES.DISCONNECTED, action: 'any', message: 'The web component left the page before the cockpit answered.' }));
  }
}

const nothing = () => undefined;

export function showNotification(element: HTMLElement, notification: BcNotification): Promise<void> {
  return requestFromCockpit(element, ACTIONS.COCKPIT_SHOW_NOTIFICATION, { ...notification }).then(nothing);
}

export function openDialog(element: HTMLElement, dialog: BcElementRef, data?: unknown): Promise<unknown> {
  return requestFromCockpit(element, ACTIONS.COCKPIT_OPEN_DIALOG, { element: dialog.element, entry: dialog.entry, data });
}

export function closeDialog(element: HTMLElement, result?: unknown): Promise<void> {
  return requestFromCockpit(element, ACTIONS.COCKPIT_CLOSE_DIALOG, { result }).then(nothing);
}

export function sendTo(element: HTMLElement, target: string, message: unknown): Promise<void> {
  return requestFromCockpit(element, ACTIONS.PAGE_SEND_TO, { target, message }).then(nothing);
}

const stopListeningOf = new WeakMap<EventTarget, Set<() => void>>();

/** Stops every subscription of the element without asking the cockpit, which drops them itself. */
export function stopReceivingMessages(element: HTMLElement): void {
  for (const stopListening of [...(stopListeningOf.get(element) ?? [])]) {
    stopListening();
  }
}

/**
 * Receives the messages of other areas of the same page. Messages that come before the cockpit
 * names the subscription are kept and handed to the handler in order once it does.
 */
export function receiveMessage(element: HTMLElement, handler: (message: unknown, from: string) => void): BcSubscription {
  let subscriptionId: string | undefined;
  let messagesBeforeTheId: BcMessage[] = [];
  const listeners = stopListeningOf.get(element) ?? new Set<() => void>();
  stopListeningOf.set(element, listeners);

  const takeTheMessage = (event: Event) => {
    const message = (event as CustomEvent<BcMessage>).detail;
    if (subscriptionId === undefined) {
      messagesBeforeTheId.push(message);
    } else if (message?.subscriptionId === subscriptionId) {
      handler(message.message, message.from);
    }
  };
  const stopListening = () => {
    element.removeEventListener(MESSAGE_EVENT, takeTheMessage);
    listeners.delete(stopListening);
  };
  element.addEventListener(MESSAGE_EVENT, takeTheMessage);
  listeners.add(stopListening);

  const ready = requestFromCockpit(element, ACTIONS.PAGE_SUBSCRIBE).then((answer) => {
    subscriptionId = (answer as { subscriptionId: string }).subscriptionId;
    const kept = messagesBeforeTheId.filter((message) => message.subscriptionId === subscriptionId);
    messagesBeforeTheId = [];
    for (const message of kept) {
      handler(message.message, message.from);
    }
  });
  ready.catch(stopListening);

  return {
    ready,
    unsubscribe: async () => {
      stopListening();
      await ready;
      await requestFromCockpit(element, ACTIONS.PAGE_UNSUBSCRIBE, { subscriptionId });
    },
  };
}

/** Adds the functions of the cockpit to the plain data of a user task. */
export function toBcUserTask(element: HTMLElement, data: UserTask): BcUserTask {
  const ask = (action: string, args: Record<string, unknown> = {}) =>
    requestFromCockpit(element, action, { userTaskId: data.id, ...args }).then(nothing);
  return {
    ...data,
    open: () => ask(ACTIONS.USER_TASK_OPEN),
    navigateToWorkflow: () => ask(ACTIONS.USER_TASK_NAVIGATE_TO_WORKFLOW),
    assign: (userId) => ask(ACTIONS.USER_TASK_ASSIGN, { userId }),
    unassign: (userId) => ask(ACTIONS.USER_TASK_UNASSIGN, { userId }),
    claim: () => ask(ACTIONS.USER_TASK_CLAIM),
    unclaim: () => ask(ACTIONS.USER_TASK_UNCLAIM),
    sendTo: (target, message) => sendTo(element, target, message),
    receiveMessage: (handler) => receiveMessage(element, handler),
  };
}

/** Adds the functions of the cockpit to the plain data of a case. */
export function toBcWorkflow(element: HTMLElement, data: Workflow): BcWorkflow {
  return {
    ...data,
    navigateToWorkflow: () =>
      requestFromCockpit(element, ACTIONS.WORKFLOW_NAVIGATE_TO_WORKFLOW, { workflowId: data.id }).then(nothing),
    getUserTasks: async (activeOnly, limitListAccordingToCurrentUsersPermissions) => {
      const userTasks = await requestFromCockpit(element, ACTIONS.WORKFLOW_GET_USER_TASKS, {
        workflowId: data.id,
        activeOnly,
        limitListAccordingToCurrentUsersPermissions,
      });
      return ((userTasks as UserTask[] | undefined) ?? []).map((userTask) => toBcUserTask(element, userTask));
    },
    sendTo: (target, message) => sendTo(element, target, message),
    receiveMessage: (handler) => receiveMessage(element, handler),
  };
}
