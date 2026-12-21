// Draws a part of the module the way the cockpit does: inside a host element of its name, with an
// open shadow root, built by `defineBcElement` of the module kit. The part gets its data and its
// functions from the kit, the same as in the cockpit. Below the functions, the kit sends each
// request as an event on the host element. The dev shell answers these events itself, by calling
// the simulator directly, see `DevShell.answer`.
import {
  ERROR_CODES,
  REQUEST_EVENT,
  RESPONSE_EVENT,
  defineBcElement,
  type BcRequest,
  type BcResponse,
  type BcWorkflowModule,
  type CurrentUser,
  type UserTask,
  type Workflow,
} from '@acme/bc-module-kit';
import type { PartRenderer } from './options';
import type { PageMessages } from './messages';

/** The plain data the dev shell sets on a host element, as the cockpit does. */
export interface PartProperties {
  userTask?: UserTask;
  workflow?: Workflow;
  area?: string;
  language?: string;
  currentUser?: CurrentUser;
  workflowModule?: BcWorkflowModule;
  data?: unknown;
}

/** Where a part sits, so the dev shell knows what a request of the part is about. */
export interface PartPlace {
  area: string;
  messages?: PageMessages;
  dialogId?: number;
}

export interface DrawnPart {
  host: HTMLElement;
  update(properties: PartProperties): void;
  remove(): void;
}

/** A request of a part that the dev shell refuses, with the code of the event protocol. */
export class RefusedRequest extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export type AnswerOfTheDevShell = (request: BcRequest, place: PartPlace, host: HTMLElement) => Promise<unknown>;

/** Defines the host element of a name once, so it draws the component handed over for it. */
export function defineHostElement<Component>(name: string, componentOf: (name: string) => Component, style: string, renderer: PartRenderer<Component>) {
  if (customElements.get(name)) {
    return;
  }
  const drawnIn = new WeakMap<ShadowRoot, unknown>();
  defineBcElement(name, {
    mount: (root, props) => drawnIn.set(root, renderer.mount(root, componentOf(name), props, style)),
    update: (root, props) => renderer.update(drawnIn.get(root), props),
    unmount: (root) => {
      renderer.unmount(drawnIn.get(root));
      drawnIn.delete(root);
      root.replaceChildren();
    },
  });
}

function respond(host: HTMLElement, answer: BcResponse) {
  host.dispatchEvent(new CustomEvent(RESPONSE_EVENT, { detail: answer }));
}

/** Puts the host element into the box and answers every request of the part. */
export function drawPart(box: HTMLElement, name: string, properties: PartProperties, place: PartPlace, answer: AnswerOfTheDevShell): DrawnPart {
  const host = document.createElement(name);
  const takeTheRequest = (event: Event) => {
    const request = (event as CustomEvent<BcRequest>).detail;
    answer(request, place, host).then(
      (result) => respond(host, { requestId: request.requestId, ok: true, result }),
      (error: unknown) =>
        respond(host, {
          requestId: request.requestId,
          ok: false,
          error:
            error instanceof RefusedRequest
              ? { code: error.code, message: error.message }
              : { code: ERROR_CODES.FAILED, message: error instanceof Error ? error.message : String(error) },
        }),
    );
  };
  // The listener is there before the part is mounted, because a part may ask at once.
  host.addEventListener(REQUEST_EVENT, takeTheRequest);
  const setProperties = (changed: PartProperties) => Object.assign(host, changed);
  setProperties(properties);
  box.append(host);
  return {
    host,
    update: setProperties,
    remove: () => {
      host.remove();
      host.removeEventListener(REQUEST_EVENT, takeTheRequest);
    },
  };
}
