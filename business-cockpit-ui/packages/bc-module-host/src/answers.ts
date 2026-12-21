// The cockpit's side of the event protocol for the web components of one drawn part: it answers
// every request once, and carries messages between the areas of one page.
import { ACTIONS, ERROR_CODES, MESSAGE_EVENT, REQUEST_EVENT, RESPONSE_EVENT, type BcRequest, type BcResponse } from '@acme/bc-module-kit';
import { BcRefusedError } from './errors.js';

export interface ActionContext {
  moduleId: string;
  area: string;
  element: HTMLElement;
}

export type ActionHandler = (args: Record<string, unknown>, context: ActionContext) => unknown | Promise<unknown>;

let subscriptionsSoFar = 0;

/** Answers the requests of the web components of one page, one per area. */
export function answerRequestsOfAPage(moduleId: string, actions: Record<string, ActionHandler>) {
  const elementOfArea = new Map<string, HTMLElement>();
  const subscriptionOfArea = new Map<string, string>();
  const keptMessages = new Map<string, Array<{ from: string; message: unknown }>>();

  const deliver = (area: string, from: string, message: unknown) => {
    const subscriptionId = subscriptionOfArea.get(area);
    if (subscriptionId === undefined) {
      keptMessages.set(area, [...(keptMessages.get(area) ?? []), { from, message }]);
      return;
    }
    elementOfArea.get(area)!.dispatchEvent(new CustomEvent(MESSAGE_EVENT, { detail: { subscriptionId, from, message } }));
  };

  const ownActions: Record<string, ActionHandler> = {
    [ACTIONS.PAGE_SEND_TO]: ({ target, message }, { area }) => {
      if (!elementOfArea.has(String(target))) {
        throw Object.assign(new Error(`No web component shows the area ${target} on this page.`), { code: ERROR_CODES.NO_TARGET });
      }
      deliver(String(target), area, structuredClone(message));
    },
    [ACTIONS.PAGE_SUBSCRIBE]: (_args, { area }) => {
      subscriptionsSoFar += 1;
      const subscriptionId = `subscription-${subscriptionsSoFar}`;
      subscriptionOfArea.set(area, subscriptionId);
      const kept = keptMessages.get(area) ?? [];
      keptMessages.delete(area);
      // The kept messages follow the answer in a later task, so the part knows its id first.
      setTimeout(() => kept.forEach(({ from, message }) => deliver(area, from, message)));
      return { subscriptionId };
    },
    [ACTIONS.PAGE_UNSUBSCRIBE]: ({ subscriptionId }, { area }) => {
      if (subscriptionOfArea.get(area) === subscriptionId) subscriptionOfArea.delete(area);
    },
  };

  const answer = async (element: HTMLElement, area: string, request: BcRequest) => {
    const handler = ownActions[request.action] ?? actions[request.action];
    let response: BcResponse;
    if (!handler) {
      response = { requestId: request.requestId, ok: false, error: { code: ERROR_CODES.UNKNOWN_ACTION, message: `This cockpit does not know ${request.action}.` } };
    } else {
      try {
        const result = await handler(request.args ?? {}, { moduleId, area, element });
        response = { requestId: request.requestId, ok: true, result };
      } catch (error) {
        const refused = error instanceof BcRefusedError;
        const code = refused ? ERROR_CODES.REFUSED : ((error as { code?: string }).code ?? ERROR_CODES.FAILED);
        response = { requestId: request.requestId, ok: false, error: { code, status: refused ? error.status : undefined, message: (error as Error).message } };
      }
    }
    element.dispatchEvent(new CustomEvent(RESPONSE_EVENT, { detail: response }));
  };

  return {
    listenTo(element: HTMLElement, area: string) {
      elementOfArea.set(area, element);
      element.addEventListener(REQUEST_EVENT, (event) => answer(element, area, (event as CustomEvent<BcRequest>).detail));
    },
    /** The page is left: kept messages and subscriptions go. */
    forget() {
      elementOfArea.clear();
      subscriptionOfArea.clear();
      keptMessages.clear();
    },
  };
}
