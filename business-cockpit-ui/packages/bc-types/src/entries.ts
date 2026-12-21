// The extension points of this cockpit: the four every cockpit has, the same as in the VanillaBP
// kit @vanillabp/bc-module-kit, and Header from the interview (Q-EXTENSION-POINTS).
import type { UserTask, Workflow } from './generated/official-gui-api/types.gen.js';
import type { BcElementRef, CurrentUser } from './parts.js';

export const USER_TASK_LIST = 'UserTaskList';
export const WORKFLOW_LIST = 'WorkflowList';
export const USER_TASK_FORM = 'UserTaskForm';
export const WORKFLOW_PAGE = 'WorkflowPage';
export const AREA_ALL = 'all';

export const HEADER = 'Header';

/**
 * Entry -> the function the entry's file exports. Every entry of this cockpit that exports a
 * function is here. The host calls the function by this name, and bc-check-entries checks every
 * entry of this list, so a new extension point needs only a new line here.
 */
export const EXPORT_NAMES = Object.freeze({
  [USER_TASK_LIST]: 'userTaskListColumns',
  [WORKFLOW_LIST]: 'workflowListColumns',
  [USER_TASK_FORM]: 'userTaskForm',
  [WORKFLOW_PAGE]: 'workflowPage',
  [HEADER]: 'header',
} as const);

export type DataEntry = keyof typeof EXPORT_NAMES;

/** The entries that carry no framework; bc-check-entries checks their size and content. */
export const DATA_ENTRIES = Object.freeze(Object.keys(EXPORT_NAMES)) as readonly DataEntry[];

// The areas of the page of a user task and of a case (Q-TASK-PAGE-AREAS, Q-WORKFLOW-PAGE-AREAS).
export const AREA_BODY = 'body';
export const AREA_INFORMATION = 'information';
export const AREA_ACTIONS = 'actions';

/** The areas this cockpit lays out, in the order of the page. 'all' is the fallback, not in this list. */
export const PAGE_AREAS = Object.freeze([AREA_BODY, AREA_INFORMATION, AREA_ACTIONS] as const);

/**
 * Area -> name of a web component. 'all' is the one every cockpit knows. This cockpit shows the
 * areas it knows and ignores the others; when none of them is offered, it shows 'all'.
 */
export type PageAreas = { [area: string]: string };

/**
 * The web components of the page of a user task or a case, and the visual entry that defines them.
 * A string as 'element' is the one web component of the area 'all'.
 */
export interface BcPageParts {
  element: string | PageAreas;
  entry: string;
}

/** undefined: this user task is not the module's. */
export type UserTaskFormFunction = (userTask: UserTask) => BcPageParts | undefined;

/** undefined: this case is not the module's. */
export type WorkflowPageFunction = (workflow: Workflow) => BcPageParts | undefined;

/** The buttons a module puts into the header of the main window. undefined: none for this user. */
export type HeaderFunction = (currentUser: CurrentUser) => BcElementRef[] | undefined;
