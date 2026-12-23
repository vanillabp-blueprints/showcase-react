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
  type Column,
  type CurrentUser,
  type UserTask,
  type Workflow,
} from '@acme/bc-module-kit';
import type { DevShellUser } from '../dev-shell-simulator-api';
import { cellOf, type CellOfAColumn } from './cellText';
import { problemOfTheDevShellPages } from './devShellPages';
import { MemorySettings } from './memorySettings';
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

/** Where the start page leads for a part of the module. */
export type WayToAPart = { kind: 'page'; path: string } | { kind: 'header' } | { kind: 'none' };

/** The columns one function of the module returns for the first block of entries, as a table. */
export interface TableOfColumns {
  columns: { title: string; path: string }[];
  /** `cells` is undefined when the function returned undefined for the entry. */
  rows: { id: string; title: string; cells?: CellOfAColumn[] }[];
}

export type ColumnsOfAKind = { status: 'no-function' } | { status: 'ready'; table: TableOfColumns };

export type ColumnsPage = { status: 'loading' } | { status: 'no-user' } | { status: 'ready'; userTasks: ColumnsOfAKind; workflows: ColumnsOfAKind };

/** What the start page shows besides the parts: the modules the user sees and the ways to the parts. */
export interface StartPage {
  /** undefined while they load. */
  modules?: BcWorkflowModule[];
  waysToTheParts: Record<string, WayToAPart>;
  newestUserTaskPath?: string;
  newestWorkflowPath?: string;
}

export interface DevShellState {
  route: DevShellRoute;
  /** A wrong option stops the dev shell before it draws anything; this note says why. */
  stopNote?: string;
  /** The workflow module whose entries the drop-down and the page of the columns show. */
  chosenModuleId: string;
  startPage?: StartPage;
  columnsPage?: ColumnsPage;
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

/** One table of the page of the columns: a row per entry, a column per column the module returned. */
function tableOfColumns<Entry extends UserTask | Workflow>(entries: Entry[], columnsOf: (entry: Entry) => Column[] | undefined, language: string): TableOfColumns {
  const answers = entries.map((entry) => ({ entry, columns: columnsOf(entry) }));
  const columnsByPath = new Map<string, Column>();
  for (const column of answers.flatMap(({ columns }) => columns ?? [])) {
    if (!columnsByPath.has(column.path)) columnsByPath.set(column.path, column);
  }
  const columns = [...columnsByPath.values()];
  return {
    columns: columns.map((column) => ({ title: translated(column.title, language, column.path), path: column.path })),
    rows: answers.map(({ entry, columns: ofTheEntry }) => ({
      id: entry.id,
      title: translated(entry.title, language, entry.id),
      cells: ofTheEntry && columns.map((column) => (ofTheEntry.some(({ path }) => path === column.path) ? cellOf(entry, column, language) : { hasNoValue: true as const })),
    })),
  };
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
  readonly #settings = new MemorySettings();
  #state: DevShellState;
  #pageRequest = 0;

  constructor(options: DevShellOptions<Component>, renderer: PartRenderer<Component>) {
    this.options = options;
    this.#renderer = renderer;
    this.#clients = createDevShellClients(options.guiApiAddress, options.simulatorAddress);
    this.#state = {
      route: routeOf(window.location.pathname),
      stopNote: problemOfTheDevShellPages(options.devShellPages ?? []),
      chosenModuleId: options.workflowModuleId,
      users: [],
      language: this.#settings.read('bc:language', languagesOfTheCockpit[0]),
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
    if (this.#state.stopNote) {
      console.error(this.#state.stopNote);
      return;
    }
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
    // The simulator answers the user with the groups of the group hierarchies as well. While no user
    // is chosen it answers 401, as the cockpit does. The simulator of VanillaBP 1.0.0 answers 200
    // without a body instead.
    try {
      const answer = await this.#clients.currentUser.currentUser();
      return answer && (answer as CurrentUser).id ? (answer as CurrentUser) : undefined;
    } catch (error) {
      if (statusOf(error) !== 401) {
        this.#report(`The simulator does not say which user is chosen: ${String(error)}`);
      }
      return undefined;
    }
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
    this.#settings.write('bc:language', language);
    this.#change({ language });
    if (this.#state.route.page === 'columns') {
      void this.#showRoute(this.#state.route);
    }
  };

  /** Chooses the workflow module whose entries the drop-down and the page of the columns show. */
  chooseModule = (workflowModuleId: string): void => {
    this.#change({ chosenModuleId: workflowModuleId });
    void this.#showRoute(this.#state.route);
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
    if (route.page === 'start') {
      this.#change({ route, page: undefined });
      await this.#showTheStartPage(isStillWanted);
      return;
    }
    if (route.page === 'columns') {
      this.#change({ route, page: undefined });
      await this.#showTheColumns(isStillWanted);
      return;
    }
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

  /** The query of the drop-down: the primary filter `All`, blocks of 20, the newest first. */
  #queryOf(text: string, blockNumber: number) {
    return {
      mode: 'All' as const,
      pageNumber: blockNumber,
      pageSize: entriesPerBlock,
      sort: 'createdAt',
      sortAscending: false,
      workflowModuleIds: [this.#state.chosenModuleId],
      searchQueries: text.trim() === '' ? [] : [{ path: `title.${this.#state.language}`, query: text.trim(), caseInsensitive: true }],
    };
  }

  async #blockOfUserTasks(text: string, blockNumber: number) {
    const answer = await this.#clients.userTasks.getUserTasks({ userTasksRequest: this.#queryOf(text, blockNumber) });
    return { userTasks: answer.userTasks, hasMore: answer.page.number + 1 < answer.page.totalPages };
  }

  async #blockOfWorkflows(text: string, blockNumber: number) {
    const answer = await this.#clients.workflows.getWorkflows({ workflowsRequest: this.#queryOf(text, blockNumber) });
    return { workflows: answer.workflows, hasMore: answer.page.number + 1 < answer.page.totalPages };
  }

  /** One block of the user tasks or the cases of the module, with the primary filter `All`. */
  findEntries = async (kind: EntryKind, text: string, blockNumber: number): Promise<{ entries: EntryChoice[]; hasMore: boolean }> => {
    const language = this.#state.language;
    if (kind === 'userTask') {
      const { userTasks, hasMore } = await this.#blockOfUserTasks(text, blockNumber);
      return { entries: userTasks.map((userTask) => ({ kind, id: userTask.id, title: translated(userTask.title, language, userTask.id) })), hasMore };
    }
    const { workflows, hasMore } = await this.#blockOfWorkflows(text, blockNumber);
    return { entries: workflows.map((workflow) => ({ kind, id: workflow.id, title: translated(workflow.title, language, workflow.id) })), hasMore };
  };

  // The start page gets the modules the user sees again after every change of the user, and finds
  // for each part the newest user task or case that shows it.
  async #showTheStartPage(isStillWanted: () => boolean) {
    if (this.#state.chosenUserId === undefined) {
      this.#change({ startPage: undefined });
      return;
    }
    this.#change({ startPage: { waysToTheParts: this.#state.startPage?.waysToTheParts ?? {} } });
    try {
      const [{ modules }, { userTasks }, { workflows }] = await Promise.all([
        this.#clients.workflowModules.getWorkflowModules(),
        this.#blockOfUserTasks('', 0),
        this.#blockOfWorkflows('', 0),
      ]);
      if (!isStillWanted()) return;
      const { userTaskForm, workflowPage } = this.options.entries;
      const userTaskShown = userTasks.find((userTask) => userTaskForm?.(userTask) !== undefined);
      const workflowShown = workflows.find((workflow) => workflowPage?.(workflow) !== undefined);
      this.#change({
        startPage: {
          modules: modules.map(({ id, version, uri }) => ({ id, version, uri })),
          waysToTheParts: this.#waysToTheParts(userTasks, workflows),
          newestUserTaskPath: userTaskShown && pathOf({ page: 'userTask', userTaskId: userTaskShown.id }),
          newestWorkflowPath: workflowShown && pathOf({ page: 'workflow', workflowId: workflowShown.id }),
        },
      });
    } catch (error) {
      if (isStillWanted()) this.#report(`The simulator does not answer the start page: ${String(error)}`);
    }
  }

  #waysToTheParts(userTasks: UserTask[], workflows: Workflow[]): Record<string, WayToAPart> {
    const { userTaskForm, workflowPage } = this.options.entries;
    const ways: Record<string, WayToAPart> = {};
    const headerNames = new Set(this.#state.headerButtons.map((button) => button.element));
    const pathsOfTheNames = new Map<string, string>();
    for (const userTask of userTasks) {
      for (const name of namesOf(partsOfThePage(userTaskForm?.(userTask)))) {
        if (!pathsOfTheNames.has(name)) pathsOfTheNames.set(name, pathOf({ page: 'userTask', userTaskId: userTask.id }));
      }
    }
    for (const workflow of workflows) {
      for (const name of namesOf(partsOfThePage(workflowPage?.(workflow)))) {
        if (!pathsOfTheNames.has(name)) pathsOfTheNames.set(name, pathOf({ page: 'workflow', workflowId: workflow.id }));
      }
    }
    for (const name of Object.keys(this.options.componentsByName)) {
      const path = pathsOfTheNames.get(name);
      ways[name] = path ? { kind: 'page', path } : headerNames.has(name) ? { kind: 'header' } : { kind: 'none' };
    }
    return ways;
  }

  // The page of the columns calls the column functions for the first block of user tasks and of
  // cases of the chosen module, with the same query as the drop-down.
  async #showTheColumns(isStillWanted: () => boolean) {
    if (this.#state.chosenUserId === undefined) {
      this.#change({ columnsPage: { status: 'no-user' } });
      return;
    }
    this.#change({ columnsPage: { status: 'loading' } });
    const { userTaskListColumns, workflowListColumns } = this.options.entries;
    const language = this.#state.language;
    try {
      const [{ userTasks }, { workflows }] = await Promise.all([this.#blockOfUserTasks('', 0), this.#blockOfWorkflows('', 0)]);
      if (!isStillWanted()) return;
      this.#change({
        columnsPage: {
          status: 'ready',
          userTasks: userTaskListColumns ? { status: 'ready', table: tableOfColumns(userTasks, userTaskListColumns, language) } : { status: 'no-function' },
          workflows: workflowListColumns ? { status: 'ready', table: tableOfColumns(workflows, workflowListColumns, language) } : { status: 'no-function' },
        },
      });
    } catch (error) {
      if (isStillWanted()) this.#report(`The simulator does not answer the page of the columns: ${String(error)}`);
    }
  }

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
