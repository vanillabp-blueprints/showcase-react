/** An earlier build of the module defined the name already; the page has to be reloaded. */
export const ALREADY_DEFINED = 'ALREADY_DEFINED';
/** The manifest of the module breaks a rule, for example a file outside the module's web path. */
export const BAD_MANIFEST = 'BAD_MANIFEST';
/** The name does not start with the prefix of its module, or is no name of a custom element. */
export const WRONG_ELEMENT_NAME = 'WRONG_ELEMENT_NAME';
/** Creating the web component threw, for example in its constructor. */
export const CREATE_FAILED = 'CREATE_FAILED';
/** The visual entry did not define the web component in time. */
export const NOT_DEFINED_IN_TIME = 'NOT_DEFINED_IN_TIME';

/** How long the host waits for a visual entry to define its web components. */
export const DEFAULT_WHEN_DEFINED_TIMEOUT_MS = 10_000;

export class BcHostError extends Error {
  readonly code: string;
  readonly moduleId: string;
  readonly element?: string;

  constructor(code: string, moduleId: string, message: string, element?: string) {
    super(message);
    this.name = 'BcHostError';
    this.code = code;
    this.moduleId = moduleId;
    this.element = element;
  }
}

/** Thrown by an action of the cockpit when the server refused it; answered as REFUSED with the status. */
export class BcRefusedError extends Error {
  readonly status: number;

  constructor(status: number, message?: string) {
    super(message ?? `The server answered ${status}.`);
    this.name = 'BcRefusedError';
    this.status = status;
  }
}

/** Thrown by an action of the host with one of the error codes of the protocol, for example NO_TARGET. */
export class BcActionError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'BcActionError';
    this.code = code;
  }
}
