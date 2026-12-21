// The messages between the areas of one page. Sending and receiving are both actions, so the host
// knows who listens. A message for an area that has not subscribed yet is kept, in order, until it
// does, and dropped when the page is left.
import { ACTIONS, ERROR_CODES, MESSAGE_EVENT } from '@acme/bc-module-kit';
import type { ActionHandler } from './answers.js';
import { BcActionError } from './errors.js';

let subscriptionsSoFar = 0;

export function carryMessagesBetweenAreas() {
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

  const actions: Record<string, ActionHandler> = {
    [ACTIONS.PAGE_SEND_TO]: ({ target, message }, { area }) => {
      if (!elementOfArea.has(String(target))) {
        throw new BcActionError(ERROR_CODES.NO_TARGET, `No web component shows the area ${target} on this page.`);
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

  return {
    actions,
    /** The web component of an area of this page; messages for the area go to it. */
    knowTheArea(area: string, element: HTMLElement) {
      elementOfArea.set(area, element);
    },
    /** The page is left: kept messages and subscriptions go. */
    forget() {
      elementOfArea.clear();
      subscriptionOfArea.clear();
      keptMessages.clear();
    },
  };
}
