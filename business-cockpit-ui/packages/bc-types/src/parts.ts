// What a part of a workflow module gets from the cockpit: the data of the GUI API plus the
// functions the cockpit offers on it. Every function returns a promise, because the event protocol
// runs below it.
import type { Translatable, User, UserTask, Workflow } from './generated/official-gui-api/types.gen.js';

/** The user signed in, with the groups, as GET /app/current-user returns it. */
export type CurrentUser = User;

/** A module as GET /workflow-module lists it. Parts outside the pages of a task or a case get it. */
export interface BcWorkflowModule {
  id: string;
  version?: string | number;
  uri?: string;
}

export type ColumnsOfUserTaskFunction = (userTask: UserTask) => Column[] | undefined;

export type ColumnsOfWorkflowFunction = (workflow: Workflow) => Column[] | undefined;

export interface Column {
  title: Translatable;
  /** The path of the value in the row, the sort path and the search path at the same time. */
  path: string;
  type?: 'value' | 'i18n' | 'person' | 'date' | 'date-time' | 'time';
  /** The smallest number comes first. */
  priority: number;
  /** A CSS size; the empty string takes the rest of the width. */
  width: string;
  show: boolean;
  sortable: boolean;
  filterable: boolean;
  resizeable: boolean;
}

/** Messages between the areas of one page, for example from 'body' to 'actions'. */
export interface BcPageMessaging {
  sendTo: (target: string, message: unknown) => Promise<void>;
  receiveMessage: (handler: (message: unknown, from: string) => void) => BcSubscription;
}

export interface BcSubscription {
  /** Resolves once the cockpit delivers messages to this area. */
  ready: Promise<void>;
  /** Stops the delivery. */
  unsubscribe: () => Promise<void>;
}

export interface BcUserTask extends UserTask, BcPageMessaging {
  open: () => Promise<void>;
  navigateToWorkflow: () => Promise<void>;
  assign: (userId: string) => Promise<void>;
  unassign: (userId: string) => Promise<void>;
  claim: () => Promise<void>;
  unclaim: () => Promise<void>;
}

export interface BcWorkflow extends Workflow, BcPageMessaging {
  navigateToWorkflow: () => Promise<void>;
  getUserTasks: BcUserTasksProvider;
}

export type BcUserTasksProvider = (
  activeOnly: boolean,
  limitListAccordingToCurrentUsersPermissions: boolean,
) => Promise<Array<BcUserTask>>;

export interface BcNotification {
  level: 'info' | 'success' | 'warning' | 'error';
  /** In the language the part got as 'language'. The cockpit does not translate it. */
  text: string;
  /** true: the toast stays until the user clicks it away. */
  sticky?: boolean;
}

/** Shows a toast in the cockpit. */
export type ShowNotificationFunction = (notification: BcNotification) => Promise<void>;

/** A web component that a data entry names, and the visual entry that defines it. */
export interface BcElementRef {
  element: string;
  entry: string;
}

/**
 * Loads the visual entry 'dialog.entry', shows its web component 'dialog.element' in a modal dialog
 * and resolves with what the dialog closed with.
 */
export type OpenDialogFunction = (dialog: BcElementRef, data?: unknown) => Promise<unknown>;

/** Closes the dialog this web component is shown in, and hands the result to the caller. */
export type CloseDialogFunction = (result?: unknown) => Promise<void>;

/** Any other action, for example one of an extension point of this cockpit. */
export type RequestFunction = (action: string, args?: Record<string, unknown>, timeoutMs?: number) => Promise<unknown>;

/** The properties the host sets on a web component, as its wrapper hands them to the part. */
export interface BcElementProps {
  /** On the page of a user task. */
  userTask?: BcUserTask;
  /** On the page of a case. */
  workflow?: BcWorkflow;
  /** The area of the page, or 'all' for the one web component of the whole page. */
  area?: string;
  language?: string;
  currentUser?: CurrentUser;
  /** For parts outside the pages of a user task and a case. */
  workflowModule?: BcWorkflowModule;
  /** For a dialog: what openDialog handed over. */
  data?: unknown;
  /** The web component itself. */
  element: HTMLElement;
  showNotification: ShowNotificationFunction;
  openDialog: OpenDialogFunction;
  closeDialog: CloseDialogFunction;
  sendTo: BcPageMessaging['sendTo'];
  receiveMessage: BcPageMessaging['receiveMessage'];
  request: RequestFunction;
  /** The properties an extension point of this cockpit sets in addition. */
  [property: string]: unknown;
}

/** The plain data properties the host sets, before the wrapper adds the functions. */
export const HOST_PROPERTIES: readonly string[] = Object.freeze([
  'userTask',
  'workflow',
  'area',
  'language',
  'currentUser',
  'workflowModule',
  'data',
]);

/** What defineBcElement calls when the cockpit puts the web component into the page and takes it out. */
export interface BcElementFunctions {
  mount: (root: ShadowRoot, props: BcElementProps) => void;
  update?: (root: ShadowRoot, props: BcElementProps) => void;
  unmount?: (root: ShadowRoot) => void;
}

/** The functions which build the whole names of a module's web components. */
export interface ElementNames {
  /** `<prefix>-<build id>-<process>--<part>`, for example `taxi-ride-mvaro4w0-taxi-ride--page`. */
  workflow(bpmnProcessId: string, part: string): string;
  /** `<prefix>-<build id>-<process>--<task>--<part>`. */
  userTask(bpmnProcessId: string, taskDefinition: string, part: string): string;
  /** `<prefix>-<build id>-<short name>`, for a part of no single workflow or user task. */
  custom(shortName: string): string;
}
