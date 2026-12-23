// The cockpit's side of the event protocol for the web components of one drawn part: it answers
// every request exactly once, on the element that asked.
import { ERROR_CODES, REQUEST_EVENT, RESPONSE_EVENT, type BcRequest, type BcResponse, type BcResponseError } from '@acme/bc-module-kit';
import { BcActionError, BcRefusedError } from './errors.js';
import { carryMessagesBetweenAreas } from './messages.js';

export interface ActionContext {
  moduleId: string;
  area: string;
  element: HTMLElement;
}

export type ActionHandler = (args: Record<string, unknown>, context: ActionContext) => unknown | Promise<unknown>;

/**
 * The answer to a failed action. A refusal of the server keeps its HTTP status, an action of the
 * host keeps its own code, and anything else did not get through, for example a network error.
 */
function errorOf(error: unknown): BcResponseError {
  const message = error instanceof Error ? error.message : String(error);
  if (error instanceof BcRefusedError) return { code: ERROR_CODES.REFUSED, status: error.status, message };
  if (error instanceof BcActionError) return { code: error.code, message };
  return { code: ERROR_CODES.FAILED, message };
}

/** Answers the requests of the web components of one page, one per area. */
export function answerRequestsOfAPage(moduleId: string, actions: Record<string, ActionHandler>) {
  const messages = carryMessagesBetweenAreas();

  const answer = async (element: HTMLElement, area: string, request: BcRequest) => {
    const handler = messages.actions[request.action] ?? actions[request.action];
    let response: BcResponse;
    if (!handler) {
      response = { requestId: request.requestId, ok: false, error: { code: ERROR_CODES.UNKNOWN_ACTION, message: `This cockpit does not know ${request.action}.` } };
    } else {
      try {
        const result = await handler(request.args ?? {}, { moduleId, area, element });
        response = { requestId: request.requestId, ok: true, result };
      } catch (error) {
        response = { requestId: request.requestId, ok: false, error: errorOf(error) };
      }
    }
    element.dispatchEvent(new CustomEvent(RESPONSE_EVENT, { detail: response }));
  };

  return {
    listenTo(element: HTMLElement, area: string) {
      messages.knowTheArea(area, element);
      element.addEventListener(REQUEST_EVENT, (event) => answer(element, area, (event as CustomEvent<BcRequest>).detail));
    },
    /** The page is left: kept messages and subscriptions go. */
    forget: messages.forget,
  };
}
