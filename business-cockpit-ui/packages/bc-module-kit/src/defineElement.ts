// defineBcElement builds the web component of a part. The part brings mount, update and unmount and
// draws with its own framework into an open shadow root. The web component turns the plain data
// the cockpit sets into the objects of the types library and carries the event protocol.
import { HOST_PROPERTIES, type BcElementFunctions, type BcElementProps, type UserTask, type Workflow } from '@acme/bc-types';
import {
  closeDialog,
  openDialog,
  receiveMessage,
  rejectOpenRequests,
  requestFromCockpit,
  sendTo,
  showNotification,
  stopReceivingMessages,
  toBcUserTask,
  toBcWorkflow,
} from './protocol.js';

/**
 * Builds a custom element and registers it under name. It throws when the name is taken already.
 * The option properties names further properties an extension point of this cockpit sets.
 */
export function defineBcElement(
  name: string,
  { mount, update, unmount }: BcElementFunctions,
  options: { properties?: string[] } = {},
): CustomElementConstructor {
  if (customElements.get(name)) {
    throw new Error(`The web component ${name} is defined already. Each name can be defined once per page.`);
  }
  const propertyNames = [...new Set([...HOST_PROPERTIES, ...(options.properties ?? [])])];

  class BcElement extends HTMLElement {
    #values: Record<string, unknown> = {};
    #isMounted = false;
    #isUpdateWaiting = false;

    constructor() {
      super();
      // The cockpit may set a property before the browser knows this class. Such a value sits on
      // the instance itself and hides the accessor below, so it is moved behind the accessor.
      for (const property of propertyNames) {
        if (Object.prototype.hasOwnProperty.call(this, property)) {
          const valueSetEarly = (this as unknown as Record<string, unknown>)[property];
          delete (this as unknown as Record<string, unknown>)[property];
          this.#values[property] = valueSetEarly;
        }
      }
    }

    get #props(): BcElementProps {
      const values = this.#values;
      return {
        ...values,
        userTask: values.userTask ? toBcUserTask(this, values.userTask as UserTask) : undefined,
        workflow: values.workflow ? toBcWorkflow(this, values.workflow as Workflow) : undefined,
        element: this,
        showNotification: (notification) => showNotification(this, notification),
        openDialog: (dialog, data) => openDialog(this, dialog, data),
        closeDialog: (result) => closeDialog(this, result),
        sendTo: (target, message) => sendTo(this, target, message),
        receiveMessage: (handler) => receiveMessage(this, handler),
        request: (action, args, timeoutMs) => requestFromCockpit(this, action, args, timeoutMs),
      };
    }

    connectedCallback() {
      if (this.#isMounted) {
        return;
      }
      const root = this.shadowRoot ?? this.attachShadow({ mode: 'open' });
      this.#isMounted = true;
      mount(root, this.#props);
    }

    disconnectedCallback() {
      if (!this.#isMounted) {
        return;
      }
      this.#isMounted = false;
      rejectOpenRequests(this);
      stopReceivingMessages(this);
      unmount?.(this.shadowRoot!);
    }

    setProperty(property: string, value: unknown) {
      this.#values[property] = value;
      // All changes of one task reach the part as one update.
      if (this.#isMounted && update && !this.#isUpdateWaiting) {
        this.#isUpdateWaiting = true;
        queueMicrotask(() => {
          this.#isUpdateWaiting = false;
          if (this.#isMounted) {
            update(this.shadowRoot!, this.#props);
          }
        });
      }
    }

    getProperty(property: string) {
      return this.#values[property];
    }
  }

  for (const property of propertyNames) {
    Object.defineProperty(BcElement.prototype, property, {
      configurable: true,
      enumerable: true,
      get(this: BcElement) {
        return this.getProperty(property);
      },
      set(this: BcElement, value: unknown) {
        this.setProperty(property, value);
      },
    });
  }

  customElements.define(name, BcElement);
  return BcElement;
}
