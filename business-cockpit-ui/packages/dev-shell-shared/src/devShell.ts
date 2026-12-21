// The state of a dev shell and everything it does, without a framework. The dev shell of each
// framework draws this state with the components of its design library and calls the functions
// here. A change of the state makes a new state object, so every framework sees the change.
import {
  ACTIONS,
  ERROR_CODES,
  elementPrefix,
  type BcElementRef,
  type BcNotification,
  type BcRequest,
  type BcWorkflowModule,
  type CurrentUser,
  type UserTask,
  type Workflow,
} from '@acme/bc-module-kit';
import type { DevShellUser } from '../dev-shell-simulator-api';
import { createDevShellClients, statusOf, type DevShellClients } from './clients';
import { PageMessages } from './messages';
import { problemOfTheName } from './nameCheck';
import type { DevShellOptions, PartRenderer } from './options';
import { namesOf, partsOfThePage, type PartsOfThePage } from './pageParts';
import { RefusedRequest, defineHostElement, drawPart, type DrawnPart, type PartPlace, type PartProperties } from './parts';
import { pathOf, routeOf, type DevShellRoute } from './routes';
import { putTheLayoutIntoThePage } from './layout';
import { languagesOfTheCockpit, textOf, textWith, translated } from './texts';

export interface DevShellToast extends BcNotification {
  id: number;
}

export interface DevShellDialog {
  id: number;
  name: string;
  data: unknown;
}

export type EntryKind = 'userTask' | 'workflow';

export interface EntryChoice {
  kind: EntryKind;
  id: string;
  title: string;
}

export type PageOfAnEntry =
  | { status: 'loading' }
  | { status: 'no-user' }
  | { status: 'missing' }
  | { status: 'ready'; kind: 'userTask'; userTask: UserTask; parts: PartsOfThePage; problems: string[] }
  | { status: 'ready'; kind: 'workflow'; workflow: Workflow; parts: PartsOfThePage; problems: string[] };

export interface DevShellState {
  route: DevShellRoute;
  users: DevShellUser[];
  chosenUserId?: string;
  currentUser?: CurrentUser;
  language: string;
  entryKind: EntryKind;
  page?: PageOfAnEntry;
  headerButtons: BcElementRef[];
  workflowModule: BcWorkflowModule;
  toasts: DevShellToast[];
  dialog?: DevShellDialog;
  problems: string[];
}

/** The drop-down loads its entries in blocks of this size. */
export const entriesPerBlock = 20;

/** An extension point the dev shell lets the developer try, named by its text. */
export type ExtensionPoint = 'userTaskPage' | 'workflowPage' | 'header' | 'dialog';

/** The extension points of the module, those its entries serve, and the dialogs its parts open. */
export function extensionPointsOf(options: DevShellOptions<unknown>): ExtensionPoint[] {
  const { userTaskForm, workflowPage, header } = options.entries;
  const served: [ExtensionPoint, unknown][] = [
    ['userTaskPage', userTaskForm],
    ['workflowPage', workflowPage],
    ['header', header],
  ];
  return [...served.filter(([, entry]) => entry !== undefined).map(([point]) => point), 'dialog'];
}

/** A toast that is not sticky goes away after this time. */
const toastDuration = 6000;

let countSoFar = 0;
const nextId = () => ++countSoFar;

export class DevShell<Component> {
  readonly options: DevShellOptions<Component>;
  readonly #renderer: PartRenderer<Component>;
  readonly #clients: DevShellClients;
  readonly #listeners = new Set<() => void>();
  readonly #openDialogs = new Map<number, (result: unknown) => void>();
  #state: DevShellState;
  #pageRequest = 0;

  constructor(options: DevShellOptions<Component>, renderer: PartRenderer<Component>) {
    this.options = options;
    this.#renderer = renderer;
    this.#clients = createDevShellClients(options.guiApiAddress, options.simulatorAddress);
    this.#state = {
      route: routeOf(window.location.pathname),
      users: [],
      language: languagesOfTheCockpit[0],
      entryKind: 'userTask',
      headerButtons: [],
      workflowModule: { id: options.workflowModuleId },
      toasts: [],
      problems: [],
    };
  }

  get state(): DevShellState {
    return this.#state;
  }

  /** Calls the listener after every change of the state. Returns the function that stops it. */
  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  getState = (): DevShellState => this.#state;

  #change(changes: Partial<DevShellState>) {
    this.#state = { ...this.#state, ...changes };
    this.#listeners.forEach((listener) => listener());
  }

  #report(problem: string) {
    console.error(problem);
    this.#change({ problems: [...this.#state.problems, problem] });
  }

  async start(): Promise<void> {
    putTheLayoutIntoThePage();
    window.addEventListener('popstate', () => this.#showRoute(routeOf(window.location.pathname)));
    try {
      const users = await this.#clients.users.allUsers();
      this.#change({ users });
    } catch (error) {
      this.#report(`The simulator does not list its users: ${String(error)}`);
    }
    // The cookie of an earlier choice may still be there. The current user answers it without a
    // 404 for nobody, which `GET /dev-shell/user/` would answer.
    await this.#takeTheUser(await this.#signedInUser());
  }

  async #signedInUser(): Promise<CurrentUser | undefined> {
    // The cockpit answers the user with the groups of the group hierarchies as well, and an empty
    // answer for nobody.
    const answer = await this.#clients.currentUser.currentUser().catch(() => undefined);
    return answer && (answer as CurrentUser).id ? (answer as CurrentUser) : undefined;
  }

  navigate = (path: string): void => {
    if (path !== window.location.pathname) {
      window.history.pushState(null, '', path);
    }
    void this.#showRoute(routeOf(path));
  };

  /** Switches to the user, or signs the user out with undefined. */
  chooseUser = async (userId: string | undefined): Promise<void> => {
    await this.#clients.users.changeUser({ userId: userId ?? '---' });
    await this.#takeTheUser(userId === undefined ? undefined : await this.#signedInUser());
  };

  chooseLanguage = (language: string): void => {
    this.#change({ language });
  };

  chooseEntryKind = (entryKind: EntryKind): void => {
    this.#change({ entryKind });
  };

  async #takeTheUser(currentUser: CurrentUser | undefined) {
    this.#change({ chosenUserId: currentUser?.id, currentUser, headerButtons: this.#headerButtonsFor(currentUser) });
    await this.#showRoute(this.#state.route);
  }

  #headerButtonsFor(currentUser: CurrentUser | undefined): BcElementRef[] {
    if (!currentUser || !this.options.entries.header) {
      return [];
    }
    const buttons = this.options.entries.header(currentUser) ?? [];
    return buttons.filter((button) => this.#isAcceptable(button.element));
  }

  #isAcceptable(name: string): boolean {
    const problem = problemOfTheName(name, this.options.workflowModuleId, []);
    if (problem) {
      this.#report(problem);
    }
    return problem === undefined;
  }

  async #showRoute(route: DevShellRoute) {
    const pageRequest = ++this.#pageRequest;
    const isStillWanted = () => pageRequest === this.#pageRequest;
    if (route.page !== 'userTask' && route.page !== 'workflow') {
      this.#change({ route, page: undefined });
      return;
    }
    if (this.#state.chosenUserId === undefined) {
      this.#change({ route, page: { status: 'no-user' } });
      return;
    }
    this.#change({ route, page: { status: 'loading' } });
    try {
      const page = route.page === 'userTask' ? await this.#pageOfUserTask(route.userTaskId) : await this.#pageOfWorkflow(route.workflowId);
      if (isStillWanted()) {
        this.#change({ page });
      }
    } catch (error) {
      if (!isStillWanted()) {
        return;
      }
      if (statusOf(error) === 404) {
        this.#change({ page: { status: 'missing' } });
        return;
      }
      this.#report(`The simulator does not answer the page: ${String(error)}`);
      this.#change({ page: { status: 'missing' } });
    }
  }

  async #pageOfUserTask(userTaskId: string): Promise<PageOfAnEntry> {
    const userTask = await this.#clients.userTasks.getUserTask({ userTaskId });
    const parts = partsOfThePage(this.options.entries.userTaskForm?.(userTask));
    return { status: 'ready', kind: 'userTask', userTask, ...this.#checked(parts) };
  }

  async #pageOfWorkflow(workflowId: string): Promise<PageOfAnEntry> {
    const workflow = await this.#clients.workflows.getWorkflow({ workflowId });
    const parts = partsOfThePage(this.options.entries.workflowPage?.(workflow));
    return { status: 'ready', kind: 'workflow', workflow, ...this.#checked(parts) };
  }

  #checked(parts: PartsOfThePage): { parts: PartsOfThePage; problems: string[] } {
    const problems = namesOf(parts)
      .map((name) => this.#noteOfARefusedName(name))
      .filter((note): note is string => note !== undefined);
    return problems.length > 0 ? { parts: { form: 'none' }, problems } : { parts, problems };
  }

  /**
   * The note for a name the dev shell refuses, the same as the cockpit shows, or undefined for a
   * name it accepts. The console gets the reason, as in the cockpit.
   */
  #noteOfARefusedName(name: string): string | undefined {
    const moduleId = this.options.workflowModuleId;
    const problem = problemOfTheName(name, moduleId, []);
    if (problem === undefined) {
      return undefined;
    }
    console.error(problem);
    return textWith('wrongName', this.#state.language, { module: moduleId, element: name, prefix: elementPrefix(moduleId) });
  }

  /** One block of the user tasks or the cases of the module, with the primary filter `All`. */
  findEntries = async (kind: EntryKind, text: string, blockNumber: number): Promise<{ entries: EntryChoice[]; hasMore: boolean }> => {
    const language = this.#state.language;
    const query = {
      mode: 'All' as const,
      pageNumber: blockNumber,
      pageSize: entriesPerBlock,
      sort: 'createdAt',
      sortAscending: false,
      workflowModuleIds: [this.options.workflowModuleId],
      searchQueries: text.trim() === '' ? [] : [{ path: `title.${language}`, query: text.trim(), caseInsensitive: true }],
    };
    if (kind === 'userTask') {
      const answer = await this.#clients.userTasks.getUserTasks({ userTasksRequest: query });
      const entries = answer.userTasks.map((userTask) => ({ kind, id: userTask.id, title: translated(userTask.title, language, userTask.id) }));
      return { entries, hasMore: answer.page.number + 1 < answer.page.totalPages };
    }
    const answer = await this.#clients.workflows.getWorkflows({ workflowsRequest: query });
    const entries = answer.workflows.map((workflow) => ({ kind, id: workflow.id, title: translated(workflow.title, language, workflow.id) }));
    return { entries, hasMore: answer.page.number + 1 < answer.page.totalPages };
  };

  openEntry = (entry: Pick<EntryChoice, 'kind' | 'id'>): void => {
    this.navigate(pathOf(entry.kind === 'userTask' ? { page: 'userTask', userTaskId: entry.id } : { page: 'workflow', workflowId: entry.id }));
  };

  /** A new carrier of messages for the areas of one page. */
  messagesOfAPage(areas: string[]): PageMessages {
    return new PageMessages(areas);
  }

  /**
   * Draws the part of the name into the box. Answers a text for the developer instead when the
   * name is refused or no component was handed over for it.
   */
  drawPart = (box: HTMLElement, name: string, properties: PartProperties, place: PartPlace): DrawnPart | string => {
    const noteOfARefusedName = this.#noteOfARefusedName(name);
    if (noteOfARefusedName) {
      return noteOfARefusedName;
    }
    if (this.options.componentsByName[name] === undefined) {
      const note = `${textOf('noComponent', this.#state.language)} ${name}`;
      console.error(note);
      return note;
    }
    defineHostElement(name, (wanted) => this.options.componentsByName[wanted], this.options.style, this.#renderer);
    return drawPart(box, name, { language: this.#state.language, currentUser: this.#state.currentUser, ...properties }, place, this.#answer);
  };

  dismissToast = (id: number): void => {
    this.#change({ toasts: this.#state.toasts.filter((toast) => toast.id !== id) });
  };

  showToast = (notification: BcNotification): void => {
    const toast = { level: notification.level, text: notification.text, sticky: notification.sticky === true, id: nextId() };
    this.#change({ toasts: [...this.#state.toasts, toast] });
    if (!toast.sticky) {
      setTimeout(() => this.dismissToast(toast.id), toastDuration);
    }
  };

  /** Closes the dialog without a result, for example when the developer presses Escape. */
  dismissDialog = (): void => {
    const dialog = this.#state.dialog;
    if (dialog) {
      this.#closeDialog(dialog.id, undefined);
    }
  };

  #closeDialog(dialogId: number, result: unknown) {
    const resolveOpenDialog = this.#openDialogs.get(dialogId);
    this.#openDialogs.delete(dialogId);
    if (this.#state.dialog?.id === dialogId) {
      this.#change({ dialog: undefined });
    }
    resolveOpenDialog?.(result);
  }

  #notAnswered(action: string): Promise<void> {
    this.showToast({ level: 'warning', text: `${textOf('notAnsweredBySimulator', this.#state.language)} ${action}`, sticky: false });
    return Promise.resolve();
  }

  // Answers a request a part sent through the event protocol of the kit, by calling the
  // simulator directly or by doing what the cockpit does.
  #answer = async (request: BcRequest, place: PartPlace, host: HTMLElement): Promise<unknown> => {
    const args = request.args ?? {};
    switch (request.action) {
      case ACTIONS.USER_TASK_OPEN:
        this.openEntry({ kind: 'userTask', id: String(args.userTaskId) });
        return undefined;
      case ACTIONS.USER_TASK_NAVIGATE_TO_WORKFLOW:
        return this.#navigateToTheWorkflowOf(String(args.userTaskId));
      case ACTIONS.WORKFLOW_NAVIGATE_TO_WORKFLOW:
        this.openEntry({ kind: 'workflow', id: String(args.workflowId) });
        return undefined;
      case ACTIONS.USER_TASK_ASSIGN:
      case ACTIONS.USER_TASK_UNASSIGN:
      case ACTIONS.USER_TASK_CLAIM:
      case ACTIONS.USER_TASK_UNCLAIM:
        return this.#notAnswered(request.action);
      case ACTIONS.WORKFLOW_GET_USER_TASKS:
        return this.#clients.workflows.getUserTasksOfWorkflow({
          workflowId: String(args.workflowId),
          llatcup: args.limitListAccordingToCurrentUsersPermissions === true,
          userTasksRequest: { mode: args.activeOnly === false ? 'All' : 'OpenTasksWithFollowUp' },
        });
      case ACTIONS.PAGE_SEND_TO:
        return this.#sendTo(place, String(args.target), args.message);
      case ACTIONS.PAGE_SUBSCRIBE:
        if (!place.messages) {
          throw new RefusedRequest(ERROR_CODES.NO_TARGET, 'This part is on no page with areas.');
        }
        return { subscriptionId: place.messages.subscribe(place.area, host) };
      case ACTIONS.PAGE_UNSUBSCRIBE:
        place.messages?.unsubscribe(String(args.subscriptionId));
        return undefined;
      case ACTIONS.COCKPIT_SHOW_NOTIFICATION:
        this.showToast(args as unknown as BcNotification);
        return undefined;
      case ACTIONS.COCKPIT_OPEN_DIALOG:
        return this.#openDialog(String(args.element), args.data);
      case ACTIONS.COCKPIT_CLOSE_DIALOG:
        return this.#closeTheDialogOfThePart(place, args.result);
      default:
        // The part learns from the error code, the developer from the toast.
        void this.#notAnswered(request.action);
        throw new RefusedRequest(ERROR_CODES.UNKNOWN_ACTION, `The dev shell does not know the action ${request.action}.`);
    }
  };

  async #navigateToTheWorkflowOf(userTaskId: string) {
    const userTask = await this.#clients.userTasks.getUserTask({ userTaskId });
    if (userTask.workflowId) {
      this.openEntry({ kind: 'workflow', id: userTask.workflowId });
    }
  }

  #sendTo(place: PartPlace, target: string, message: unknown) {
    if (!place.messages || !place.messages.isAreaOfThePage(target)) {
      throw new RefusedRequest(ERROR_CODES.NO_TARGET, `The page has no area ${target}.`);
    }
    place.messages.sendTo(place.area, target, message);
    return undefined;
  }

  #openDialog(name: string, data: unknown): Promise<unknown> {
    const problem = problemOfTheName(name, this.options.workflowModuleId, []);
    if (problem) {
      console.error(problem);
      throw new RefusedRequest(ERROR_CODES.REFUSED, problem);
    }
    const id = nextId();
    return new Promise((resolve) => {
      this.#openDialogs.set(id, resolve);
      this.#change({ dialog: { id, name, data } });
    });
  }

  #closeTheDialogOfThePart(place: PartPlace, result: unknown) {
    const dialogId = place.dialogId;
    if (dialogId === undefined || !this.#openDialogs.has(dialogId)) {
      throw new RefusedRequest(ERROR_CODES.NO_TARGET, 'This part is shown in no dialog.');
    }
    // The promise of closeDialog resolves first; the dialog closes right after it.
    setTimeout(() => this.#closeDialog(dialogId, result));
    return undefined;
  }
}
