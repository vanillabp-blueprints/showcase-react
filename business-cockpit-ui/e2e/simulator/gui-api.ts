// The GUI API of the simulator, under `/gui/api/v1`, and the same API below
// `/official-api/gui/api/v1` for the dev shells. It answers what the end-to-end tests need.

import type { AppInformation, GroupHierarchyEntryOfUser, GroupHierarchyOfUser } from './generated/cockpit-gui-api/types.gen.ts';
import type {
  Counts,
  Person,
  SearchQuery,
  User,
  UserTask,
  UserTasks,
  UserTaskCountsRequest,
  UserTaskRetrieveMode,
  Workflow,
  WorkflowCountsRequest,
  WorkflowModule,
  WorkflowRetrieveMode,
  Workflows,
} from './generated/official-gui-api/types.gen.ts';
import { caseList, matchesAllSearchQueries, sortedInTheOrderOfTheCockpit, suggestedWords, theRuleOfAPath, whyThePathsAreRefused, type PathsOfAQuery } from './list-query.ts';
import { answerNotificationRequest } from './notifications-api.ts';
import type { RegisteredWorkflowModule, SimulatorStore, StoredUserTask, StoredWorkflow } from './store.ts';
import { testUserById, testUsers, type TestUser } from './users.ts';

export const guiApiBasePath = '/gui/api/v1';
export const officialGuiApiBasePath = '/official-api/gui/api/v1';

export interface GuiApiAnswer {
  status: number;
  json?: unknown;
  // A plain text body, as the cockpit sends it with a refused action.
  text?: string;
}

const appInformation: AppInformation = {
  titleShort: 'Cockpit',
  titleLong: 'ACME Business Cockpit',
  version: 'simulator',
  // The languages of the interview, as the backend names them in one string.
  additionalProperties: { languages: 'en,de,fr,es' },
};

const unauthorized: GuiApiAnswer = { status: 401 };
const badRequest: GuiApiAnswer = { status: 400 };
const noContent: GuiApiAnswer = { status: 204 };

// The rules of the cockpit for the settings of a user. A key holds letters, digits, `-`, `_` and
// `:` only, because it becomes the name of a field in MongoDB. `_class` is reserved by the database
// layer, as a key and as the name of a field at any depth of a value.
const reservedName = '_class';
const settingKeyPattern = /^[A-Za-z0-9_:-]{1,200}$/;

function isStorableSettingKey(key: string) {
  return settingKeyPattern.test(key) && key !== reservedName;
}

function isStorableValue(value: unknown): boolean {
  if (Array.isArray(value)) {
    return value.every(isStorableValue);
  }
  if (value !== null && typeof value === 'object') {
    return Object.entries(value).every(([name, inner]) =>
      name !== reservedName && !name.includes('.') && !name.startsWith('$') && isStorableValue(inner));
  }
  return true;
}

function isJson(body: unknown) {
  return typeof body !== 'symbol';
}

function answerSettingRequest(store: SimulatorStore, user: TestUser, method: string, key: string, body: unknown): GuiApiAnswer | undefined {
  if (!isStorableSettingKey(key)) {
    return badRequest;
  }
  const settings = store.settingsOf(user.id);
  switch (method) {
    case 'GET':
      return settings.has(key) ? { status: 200, json: settings.get(key) } : { status: 404 };
    case 'PUT':
      if (body === undefined || body === null || !isJson(body) || !isStorableValue(body)) {
        return badRequest;
      }
      settings.set(key, body);
      return noContent;
    case 'DELETE':
      settings.delete(key);
      return noContent;
    default:
      return undefined;
  }
}

// Who sees which user task, a short form of the views the cockpit ships. `/gui/api/v1` shows
// everything the user may work on: the tasks assigned to the user, naming the user as a candidate,
// naming one of the user's groups, or admitting the user. `/gui/api/v1/current-user` shows only
// what is the user's own: assigned to the user or naming the user as a candidate.
type UserTaskList = 'everything' | 'own';

function userTaskIsVisible(userTask: StoredUserTask, userId: string, groups: Set<string>, list: UserTaskList) {
  if ((userTask.excludedCandidateUsers ?? []).includes(userId) && userTask.assignee !== userId) {
    return false;
  }
  const isOwn = userTask.assignee === userId || (userTask.candidateUsers ?? []).includes(userId);
  if (list === 'own') {
    return isOwn;
  }
  return isOwn
    || (userTask.candidateGroups ?? []).some((group) => groups.has(group))
    || (userTask.admittedUsers ?? []).includes(userId);
}

// `now` is the start timestamp of the list. A task that ended after it still comes along in the
// lists of open tasks, so the list does not move under the reader. The follow-up date is compared
// with the current time, as the cockpit does: a task whose date has come belongs to the open tasks
// at once, and the `FOLLOWUP` event tells the lists to ask for it.
function userTaskMatchesMode(userTask: StoredUserTask, mode: UserTaskRetrieveMode, now: string) {
  const hasEnded = userTask.endedAt !== undefined;
  const hasEndedBeforeTheStart = hasEnded && userTask.endedAt! <= now;
  const waitsForFollowUp = userTask.followUpDate !== undefined && Date.parse(userTask.followUpDate) > Date.now();
  switch (mode) {
    case 'All': return true;
    case 'OpenTasksWithFollowUp': return !hasEndedBeforeTheStart;
    case 'OpenTasksWithoutFollowUp': return !hasEndedBeforeTheStart && !waitsForFollowUp;
    case 'OpenTaskOnlyFollowUp': return !hasEndedBeforeTheStart && waitsForFollowUp;
    case 'ClosedTasksOnly': return hasEnded;
  }
}

function workflowIsVisible(workflow: StoredWorkflow, userId: string, groups: Set<string>) {
  return (workflow.accessibleToUsers ?? []).includes(userId)
    || (workflow.accessibleToGroups ?? []).some((group) => groups.has(group));
}

// A case that ended after the start of the list still counts as in progress, so the pages stay the
// same while the user pages through them.
function workflowMatchesMode(workflow: StoredWorkflow, mode: WorkflowRetrieveMode, now: string) {
  const hasEnded = workflow.endedAt !== undefined && workflow.endedAt <= now;
  switch (mode) {
    case 'All': return true;
    case 'InProgress': case 'Active': return !hasEnded;
    case 'Done': case 'Inactive': return hasEnded;
  }
}

const userTaskModes: UserTaskRetrieveMode[] = [
  'All', 'OpenTasksWithoutFollowUp', 'OpenTasksWithFollowUp', 'OpenTaskOnlyFollowUp', 'ClosedTasksOnly'];
const workflowModes: WorkflowRetrieveMode[] = ['All', 'InProgress', 'Done', 'Active', 'Inactive'];

function hasFilters(body: unknown): body is { filters: Array<{ key: string; mode?: string }> } {
  const filters = (body as { filters?: unknown } | undefined)?.filters;
  return Array.isArray(filters) && filters.every((filter) => typeof filter?.key === 'string');
}

// The count endpoints answer one number per filter, with the search queries of each filter. Module
// ids are not simulated yet; a test which needs them adds them here.
function countUserTasks(store: SimulatorStore, user: TestUser, list: UserTaskList, body: unknown): GuiApiAnswer {
  if (!hasFilters(body) || body.filters.some(({ mode }) => mode && !userTaskModes.includes(mode as UserTaskRetrieveMode))) {
    return badRequest;
  }
  const filters = (body as UserTaskCountsRequest).filters;
  const refusal = filters.map((filter) => whyThePathsAreRefused(filter)).find((reason) => reason !== undefined);
  if (refusal) {
    return { status: 400, text: refusal };
  }
  const now = new Date().toISOString();
  const groups = new Set(store.groupsWithHierarchy(user.groups));
  const visibleUserTasks = [...store.userTasks.values()].filter((userTask) => userTaskIsVisible(userTask, user.id, groups, list));
  const counts: Counts = {
    serverTimestamp: now,
    counts: filters.map(({ key, mode = 'OpenTasksWithFollowUp', searchQueries }) => ({
      key,
      count: visibleUserTasks
        .filter((userTask) => userTaskMatchesMode(userTask, mode, now) && matchesAllSearchQueries(userTask, searchQueries)).length,
    })),
  };
  return { status: 200, json: counts };
}

function countWorkflows(store: SimulatorStore, user: TestUser, body: unknown): GuiApiAnswer {
  if (!hasFilters(body) || body.filters.some(({ mode }) => mode && !workflowModes.includes(mode as WorkflowRetrieveMode))) {
    return badRequest;
  }
  const filters = (body as WorkflowCountsRequest).filters;
  const refusal = filters.map((filter) => whyThePathsAreRefused(filter, caseList)).find((reason) => reason !== undefined);
  if (refusal) {
    return { status: 400, text: refusal };
  }
  const now = new Date().toISOString();
  const groups = new Set(store.groupsWithHierarchy(user.groups));
  const visibleWorkflows = [...store.workflows.values()].filter((workflow) => workflowIsVisible(workflow, user.id, groups));
  const counts: Counts = {
    serverTimestamp: now,
    counts: filters.map(({ key, mode = 'InProgress', searchQueries }) => ({
      key,
      count: visibleWorkflows
        .filter((workflow) => workflowMatchesMode(workflow, mode, now) && matchesAllSearchQueries(workflow, searchQueries, caseList)).length,
    })),
  };
  return { status: 200, json: counts };
}

// A person as the cockpit answers it from its user directory. A user id the directory does not
// know keeps only its id.
function personAsTheCockpitAnswersIt(userId: string): Person {
  const user = testUserById(userId);
  return user
    ? { id: user.id, display: `${user.firstName} ${user.lastName}`, displayShort: user.firstName, email: user.email }
    : { id: userId };
}

// The cockpit answers `read` for the user who asks: when that user read the task, or nothing.
function userTaskAsTheCockpitAnswersIt(store: SimulatorStore, userTask: StoredUserTask, userId: string): UserTask {
  const { assignee, candidateUsers, candidateGroups, userTaskId, timestamp: updatedAt, ...fields } = userTask;
  const module = store.workflowModules.get(userTask.workflowModuleId ?? '');
  return {
    ...fields,
    id: userTaskId,
    createdAt: userTask.createdAt,
    updatedAt: updatedAt ?? userTask.createdAt,
    workflowModuleId: userTask.workflowModuleId ?? '',
    bpmnProcessId: userTask.bpmnProcessId ?? '',
    taskDefinition: userTask.taskDefinition ?? '',
    title: userTask.title ?? {},
    uiUri: userTask.uiUriPath ?? '',
    uiUriType: userTask.uiUriType ?? 'ES_MODULES',
    workflowModuleUri: module?.uri ? `/wm/${module.workflowModuleId}` : '',
    assignee: assignee ? personAsTheCockpitAnswersIt(assignee) : undefined,
    candidateUsers: (candidateUsers ?? []).map(personAsTheCockpitAnswersIt),
    candidateGroups: (candidateGroups ?? []).map((group) => ({ id: group })),
    read: store.whenUserReadTask(userTaskId, userId),
  } as UserTask;
}

// The sorted rows of the last lists asked for. A list of 30,000 tasks is paged through page by page,
// and sorting it again for every page would make the simulator slower than the cockpit. A change of
// the data makes every kept list invalid.
const keptLists = new Map<string, StoredUserTask[]>();
const mostListsKept = 8;

function rowsOfTheList(
  store: SimulatorStore,
  user: TestUser,
  list: UserTaskList,
  mode: UserTaskRetrieveMode,
  now: string,
  request: PathsOfAQuery & { sortAscending?: boolean; workflowModuleIds?: string[] },
) {
  const key = JSON.stringify([store.changesOfTheData, user.id, list, mode, now, request.searchQueries, request.sort, request.sortAscending, request.workflowModuleIds]);
  const kept = keptLists.get(key);
  if (kept) {
    return kept;
  }
  const groups = new Set(store.groupsWithHierarchy(user.groups));
  const filtered = [...store.userTasks.values()]
    .filter((userTask) => userTaskIsVisible(userTask, user.id, groups, list) && userTaskMatchesMode(userTask, mode, now))
    .filter((userTask) => isOfTheModules(userTask.workflowModuleId, request.workflowModuleIds))
    .filter((userTask) => matchesAllSearchQueries(userTask, request.searchQueries));
  const rows = sortedInTheOrderOfTheCockpit(filtered, request.sort, request.sortAscending);
  if (keptLists.size >= mostListsKept) {
    keptLists.delete(keptLists.keys().next().value!);
  }
  keptLists.set(key, rows);
  return rows;
}

// `workflowModuleIds` of a list only narrows what the user sees anyway. Without it, or with an
// empty list, the list shows the rows of every module, as the OpenAPI file says. The dev shells ask
// with the id of their module.
function isOfTheModules(workflowModuleId: string | undefined, workflowModuleIds: string[] | undefined) {
  return !workflowModuleIds || workflowModuleIds.length === 0 || workflowModuleIds.includes(workflowModuleId ?? '');
}

// One page of a task list, sorted and filtered like the cockpit does it.
function pageOfUserTasks(store: SimulatorStore, user: TestUser, list: UserTaskList, body: unknown, initialTimestamp: string | null): GuiApiAnswer {
  const request = body as (PathsOfAQuery & { pageNumber?: number; pageSize?: number; mode?: UserTaskRetrieveMode; sortAscending?: boolean; workflowModuleIds?: string[] }) | undefined;
  const pageSize = request?.pageSize;
  const pageNumber = request?.pageNumber ?? 0;
  const mode = request?.mode ?? 'OpenTasksWithFollowUp';
  if (typeof pageSize !== 'number' || pageSize < 1 || pageNumber < 0 || !userTaskModes.includes(mode)) {
    return badRequest;
  }
  const refusal = whyThePathsAreRefused(request ?? {});
  if (refusal) {
    return { status: 400, text: refusal };
  }
  const now = initialTimestamp ?? new Date().toISOString();
  const rows = rowsOfTheList(store, user, list, mode, now, request ?? {});
  const page: UserTasks = {
    serverTimestamp: now,
    page: { number: pageNumber, size: pageSize, totalElements: rows.length, totalPages: Math.ceil(rows.length / pageSize) },
    userTasks: rows.slice(pageNumber * pageSize, (pageNumber + 1) * pageSize)
      .map((userTask) => userTaskAsTheCockpitAnswersIt(store, userTask, user.id)),
  };
  return { status: 200, json: page };
}

// The second form of the query of a task list (`PUT`): the first `size` rows, in the order of the
// list, with the same filters as `POST`. A row the client names in `knownUserTasksIds` comes back as
// a shell with its id and `version` 0, every other row in full.
function updateOfUserTasks(store: SimulatorStore, user: TestUser, list: UserTaskList, body: unknown, initialTimestamp: string | null): GuiApiAnswer {
  const request = body as (PathsOfAQuery & { size?: number; knownUserTasksIds?: string[]; mode?: UserTaskRetrieveMode; sortAscending?: boolean }) | undefined;
  const size = request?.size;
  const mode = request?.mode ?? 'OpenTasksWithFollowUp';
  if (typeof size !== 'number' || size < 1 || !Array.isArray(request?.knownUserTasksIds) || !userTaskModes.includes(mode)) {
    return badRequest;
  }
  const refusal = whyThePathsAreRefused(request);
  if (refusal) {
    return { status: 400, text: refusal };
  }
  const now = initialTimestamp ?? new Date().toISOString();
  const rows = rowsOfTheList(store, user, list, mode, now, request).slice(0, size);
  const known = new Set(request.knownUserTasksIds);
  const page: UserTasks = {
    serverTimestamp: now,
    page: { number: 0, size: rows.length, totalElements: rowsOfTheList(store, user, list, mode, now, request).length, totalPages: 1 },
    userTasks: rows.map((userTask) =>
      known.has(userTask.userTaskId) ? ({ id: userTask.userTaskId, version: 0 } as UserTask) : userTaskAsTheCockpitAnswersIt(store, userTask, user.id)),
  };
  return { status: 200, json: page };
}

// The suggestions for a search field over user tasks. They keep to the visibility of the user and
// to the search queries set, but not to the primary filter: they look at open user tasks only.
function suggestionsForUserTasks(store: SimulatorStore, user: TestUser, list: UserTaskList, body: unknown, query: URLSearchParams): GuiApiAnswer {
  const searchQueries = (body as { searchQueries?: SearchQuery[] } | undefined)?.searchQueries;
  const path = query.get('path') ?? undefined;
  const refusal = whyThePathsAreRefused({ searchQueries });
  if (refusal) {
    return { status: 400, text: refusal };
  }
  if (path !== undefined && whyThePathsAreRefused({ searchQueries: [{ path, query: '' }] })) {
    return { status: 400, text: `The request is not valid: 'path' ${theRuleOfAPath}` };
  }
  const groups = new Set(store.groupsWithHierarchy(user.groups));
  const now = new Date().toISOString();
  const openUserTasks = [...store.userTasks.values()].filter((userTask) =>
    userTaskIsVisible(userTask, user.id, groups, list)
    && userTaskMatchesMode(userTask, 'OpenTasksWithFollowUp', now)
    && matchesAllSearchQueries(userTask, searchQueries));
  return { status: 200, json: { result: suggestedWords(openUserTasks, query.get('query') ?? '', path) } };
}

export function userAsTheCockpitAnswersIt(store: SimulatorStore, user: TestUser): User {
  return {
    id: user.id,
    display: `${user.firstName} ${user.lastName}`,
    displayShort: user.firstName,
    email: user.email,
    groups: store.groupsWithHierarchy(user.groups).map((group) => ({ id: group })),
  };
}

// The groups the organisation gives the user, and for each module with a group hierarchy the
// entries of the groups the user has, as the cockpit answers them. The user may have a group from
// the hierarchy of another module, so the entries are filtered by all groups of the user.
function groupHierarchyOfTheUser(store: SimulatorStore, user: TestUser): GroupHierarchyOfUser {
  const byName = (first: string, second: string) => first.localeCompare(second);
  const allGroupsOfTheUser = new Set(store.groupsWithHierarchy(user.groups));
  const modulesWithAHierarchy = [...store.workflowModules.values()]
    .filter((module) => (module.groupHierarchy ?? []).length > 0)
    .sort((first, second) => byName(first.workflowModuleId, second.workflowModuleId));
  return {
    givenByOrganisation: [...user.groups].sort(byName),
    modules: modulesWithAHierarchy.map((module) => {
      const targetsOfEachGroup = new Map<string, Set<string>>();
      for (const { group, targets } of module.groupHierarchy ?? []) {
        if (group && allGroupsOfTheUser.has(group)) {
          const known = targetsOfEachGroup.get(group) ?? new Set<string>();
          (targets ?? []).forEach((target) => known.add(target));
          targetsOfEachGroup.set(group, known);
        }
      }
      const entries: GroupHierarchyEntryOfUser[] = [...targetsOfEachGroup.entries()]
        .sort(([first], [second]) => byName(first, second))
        .map(([group, targets]) => ({ group, givenByOrganisation: user.groups.includes(group), targets: [...targets].sort(byName) }));
      return { workflowModuleId: module.workflowModuleId, entries };
    }),
  };
}

// Marks user tasks as read, or with `unread` as unread again, for the current user. A task the
// user may not see is not found. The list form names the tasks in `userTaskIds`.
function markUserTasksAsRead(store: SimulatorStore, user: TestUser, tasksOrBody: unknown, unread: boolean): GuiApiAnswer {
  const userTaskIds = Array.isArray(tasksOrBody) ? tasksOrBody as string[] : (tasksOrBody as { userTaskIds?: string[] } | undefined)?.userTaskIds;
  if (!userTaskIds || userTaskIds.length > 1000) {
    return badRequest;
  }
  const groups = new Set(store.groupsWithHierarchy(user.groups));
  const visible = userTaskIds.map((id) => store.userTasks.get(id)).filter((userTask) => userTask && userTaskIsVisible(userTask, user.id, groups, 'everything'));
  if (visible.length < userTaskIds.length) {
    return { status: 404 };
  }
  userTaskIds.forEach((id) => store.markUserTaskAsRead(id, user.id, !unread));
  return { status: 200 };
}

// What the cockpit writes into the body when it refuses a change of a user task.
const refusalOfAnEndedTask = 'The user task has ended and cannot be changed.';
const refusalOfASuspendedTask = 'The user task is suspended and cannot be worked on.';
const refusalOfAGiveBack = 'Another user claimed the user task. Only the assignee can give it back.';

// Who may change what, in the order of the cockpit: a task the user may not see is not found, an
// ended task answers 409, and only then come the rules of the action itself.
type UserTaskChange = 'claim' | 'unclaim' | 'assign' | 'unassign' | 'follow-up' | 'note';

const changesRefusedWhileSuspended: UserTaskChange[] = ['claim', 'unclaim', 'assign', 'unassign'];

function whyTheChangeIsRefused(userTask: StoredUserTask, user: TestUser, change: UserTaskChange): GuiApiAnswer | undefined {
  if (userTask.endedAt) {
    return { status: 409, text: refusalOfAnEndedTask };
  }
  if (userTask.suspendedAt && changesRefusedWhileSuspended.includes(change)) {
    return { status: 409, text: refusalOfASuspendedTask };
  }
  if (change === 'unclaim' && userTask.assignee && userTask.assignee !== user.id) {
    return { status: 400, text: refusalOfAGiveBack };
  }
  return undefined;
}

function applyTheChange(userTask: StoredUserTask, user: TestUser, change: UserTaskChange, value: string | undefined) {
  switch (change) {
    case 'claim':
      userTask.assignee = user.id;
      break;
    case 'unclaim':
      userTask.assignee = undefined;
      break;
    case 'assign':
      userTask.candidateUsers = [...new Set([...(userTask.candidateUsers ?? []), value!])];
      break;
    case 'unassign':
      userTask.candidateUsers = (userTask.candidateUsers ?? []).filter((candidate) => candidate !== value);
      break;
    case 'follow-up':
      userTask.followUpDate = value || undefined;
      break;
    case 'note':
      userTask.note = value || undefined;
      break;
  }
}

// Changes one user task, or all tasks of a list form. The single form answers 404 for a task the
// user may not see. The list form leaves such ids out without a word, and it is all or nothing:
// one refused task, and none is changed. A given-back task is answered, so the user interface can
// redraw its row even when the task left the list.
function changeUserTasks(
  store: SimulatorStore,
  user: TestUser,
  userTaskIds: string[] | undefined,
  isSingle: boolean,
  change: UserTaskChange,
  value?: string,
): GuiApiAnswer {
  if (!userTaskIds || userTaskIds.length === 0 || userTaskIds.length > 1000) {
    return badRequest;
  }
  if ((change === 'assign' || change === 'unassign') && !testUserById(value)) {
    return badRequest;
  }
  if (change === 'note' && (value?.length ?? 0) > 10000) {
    return badRequest;
  }
  const groups = new Set(store.groupsWithHierarchy(user.groups));
  const visible = userTaskIds
    .map((id) => store.userTasks.get(id))
    .filter((userTask): userTask is StoredUserTask => !!userTask && userTaskIsVisible(userTask, user.id, groups, 'everything'));
  if (isSingle && visible.length === 0) {
    return { status: 404 };
  }
  for (const userTask of visible) {
    const refusal = whyTheChangeIsRefused(userTask, user, change);
    if (refusal) {
      return refusal;
    }
  }
  for (const userTask of visible) {
    applyTheChange(userTask, user, change, value);
    userTask.timestamp = new Date().toISOString();
    store.tellAboutUserTaskChange(userTask.userTaskId, user.id);
  }
  return isSingle ? { status: 200, json: userTaskAsTheCockpitAnswersIt(store, visible[0], user.id) } : { status: 200 };
}

function userTaskIdsOf(body: unknown) {
  const userTaskIds = (body as { userTaskIds?: unknown } | undefined)?.userTaskIds;
  return Array.isArray(userTaskIds) && userTaskIds.every((id) => typeof id === 'string') ? userTaskIds as string[] : undefined;
}

// The search for persons to propose a task to. It looks into the id, the names and the email.
function findUsers(query: URLSearchParams): GuiApiAnswer {
  const words = (query.get('query') ?? '').toLowerCase();
  const limit = Number(query.get('limit') ?? 10);
  const users = testUsers
    .filter((user) => [user.id, user.firstName, user.lastName, user.email].some((field) => field.toLowerCase().includes(words)))
    .slice(0, limit)
    .map((user) => personAsTheCockpitAnswersIt(user.id));
  return { status: 200, json: { users } };
}

// One user task. With `markAsRead` the cockpit marks it as read for the user in the same request,
// as the page of a task does when it opens, also for an ended task.
function oneUserTask(store: SimulatorStore, user: TestUser, userTaskId: string, markAsRead: boolean): GuiApiAnswer {
  const userTask = store.userTasks.get(userTaskId);
  const groups = new Set(store.groupsWithHierarchy(user.groups));
  if (!userTask || !userTaskIsVisible(userTask, user.id, groups, 'everything')) {
    return { status: 404 };
  }
  if (markAsRead) {
    store.markUserTaskAsRead(userTaskId, user.id, true);
  }
  return { status: 200, json: userTaskAsTheCockpitAnswersIt(store, userTask, user.id) };
}

// The user tasks of one case, as a part of a module reads them with `getUserTasks`. With `llatcup`
// only those the user may work on come, without it every user task of a case the user may see.
function userTasksOfACase(store: SimulatorStore, user: TestUser, workflowId: string, body: unknown, query: URLSearchParams): GuiApiAnswer {
  const groups = new Set(store.groupsWithHierarchy(user.groups));
  const mode = (body as { mode?: UserTaskRetrieveMode } | undefined)?.mode ?? 'OpenTasksWithFollowUp';
  if (!userTaskModes.includes(mode)) {
    return badRequest;
  }
  const workflow = store.workflows.get(workflowId);
  const ofTheCase = [...store.userTasks.values()].filter((userTask) => userTask.workflowId === workflowId);
  const mayWorkOn = (userTask: StoredUserTask) => userTaskIsVisible(userTask, user.id, groups, 'everything');
  const maySeeTheCase = (workflow && workflowIsVisible(workflow, user.id, groups)) || ofTheCase.some(mayWorkOn);
  if (!maySeeTheCase) {
    return { status: 404 };
  }
  const onlyThoseToWorkOn = query.get('llatcup') === 'true';
  const now = new Date().toISOString();
  const userTasks = ofTheCase
    .filter((userTask) => (!onlyThoseToWorkOn || mayWorkOn(userTask)) && userTaskMatchesMode(userTask, mode, now))
    .map((userTask) => userTaskAsTheCockpitAnswersIt(store, userTask, user.id));
  return { status: 200, json: userTasks };
}

// A case as the cockpit answers it. The persons and groups who may see it come as objects.
function workflowAsTheCockpitAnswersIt(store: SimulatorStore, workflow: StoredWorkflow): Workflow {
  const { workflowId, timestamp: updatedAt, uiUriPath, accessibleToUsers, accessibleToGroups, ...fields } = workflow;
  const module = store.workflowModules.get(workflow.workflowModuleId ?? '');
  return {
    ...fields,
    id: workflowId,
    createdAt: workflow.createdAt,
    updatedAt: updatedAt ?? workflow.createdAt,
    workflowModuleId: workflow.workflowModuleId ?? '',
    bpmnProcessId: workflow.bpmnProcessId ?? '',
    title: workflow.title ?? {},
    uiUri: uiUriPath ?? '',
    uiUriType: workflow.uiUriType ?? 'ES_MODULES',
    workflowModuleUri: module?.uri ? `/wm/${module.workflowModuleId}` : '',
    accessibleToUsers: (accessibleToUsers ?? []).map(personAsTheCockpitAnswersIt),
    accessibleToGroups: (accessibleToGroups ?? []).map((group) => ({ id: group })),
  } as Workflow;
}

// One page of the case list, sorted and filtered like the cockpit does it.
function pageOfWorkflows(store: SimulatorStore, user: TestUser, body: unknown, initialTimestamp: string | null): GuiApiAnswer {
  const request = body as (PathsOfAQuery & { pageNumber?: number; pageSize?: number; mode?: WorkflowRetrieveMode; sortAscending?: boolean; workflowModuleIds?: string[] }) | undefined;
  const pageSize = request?.pageSize;
  const pageNumber = request?.pageNumber ?? 0;
  const mode = request?.mode ?? 'InProgress';
  if (typeof pageSize !== 'number' || pageSize < 1 || pageNumber < 0 || !workflowModes.includes(mode)) {
    return badRequest;
  }
  const refusal = whyThePathsAreRefused(request ?? {}, caseList);
  if (refusal) {
    return { status: 400, text: refusal };
  }
  const now = initialTimestamp ?? new Date().toISOString();
  const groups = new Set(store.groupsWithHierarchy(user.groups));
  const filtered = [...store.workflows.values()].filter((workflow) =>
    workflowIsVisible(workflow, user.id, groups)
    && workflowMatchesMode(workflow, mode, now)
    && isOfTheModules(workflow.workflowModuleId, request?.workflowModuleIds)
    && matchesAllSearchQueries(workflow, request?.searchQueries, caseList));
  const rows = sortedInTheOrderOfTheCockpit(filtered, request?.sort, request?.sortAscending, caseList);
  const page: Workflows = {
    serverTimestamp: now,
    page: { number: pageNumber, size: pageSize, totalElements: rows.length, totalPages: Math.ceil(rows.length / pageSize) },
    workflows: rows.slice(pageNumber * pageSize, (pageNumber + 1) * pageSize).map((workflow) => workflowAsTheCockpitAnswersIt(store, workflow)),
  };
  return { status: 200, json: page };
}

// The suggestions for a search field over cases. They keep to the visibility of the user and to the
// search queries set, but not to the primary filter: they look at cases in progress only.
function suggestionsForWorkflows(store: SimulatorStore, user: TestUser, body: unknown, query: URLSearchParams): GuiApiAnswer {
  const searchQueries = (body as { searchQueries?: SearchQuery[] } | undefined)?.searchQueries;
  const path = query.get('path') ?? undefined;
  const refusal = whyThePathsAreRefused({ searchQueries }, caseList);
  if (refusal) {
    return { status: 400, text: refusal };
  }
  if (path !== undefined && whyThePathsAreRefused({ searchQueries: [{ path, query: '' }] }, caseList)) {
    return { status: 400, text: `The request is not valid: 'path' ${theRuleOfAPath}` };
  }
  const groups = new Set(store.groupsWithHierarchy(user.groups));
  const now = new Date().toISOString();
  const inProgress = [...store.workflows.values()].filter((workflow) =>
    workflowIsVisible(workflow, user.id, groups)
    && workflowMatchesMode(workflow, 'InProgress', now)
    && matchesAllSearchQueries(workflow, searchQueries, caseList));
  return { status: 200, json: { result: suggestedWords(inProgress, query.get('query') ?? '', path, caseList) } };
}

function oneWorkflow(store: SimulatorStore, user: TestUser, workflowId: string): GuiApiAnswer {
  const workflow = store.workflows.get(workflowId);
  const groups = new Set(store.groupsWithHierarchy(user.groups));
  if (!workflow || !workflowIsVisible(workflow, user.id, groups)) {
    return { status: 404 };
  }
  return { status: 200, json: workflowAsTheCockpitAnswersIt(store, workflow) };
}

const refusalOfAnEndedCase = 'The case has ended and its note cannot be changed.';

// Writes the note of one case, or of all cases of the list form, with the rules of the user tasks:
// the single form answers 404 for a case the user may not see, the list form leaves it out, and an
// ended case refuses the whole request with 409.
function changeWorkflowNotes(store: SimulatorStore, user: TestUser, workflowIds: string[] | undefined, isSingle: boolean, text: string | undefined): GuiApiAnswer {
  if (!workflowIds || workflowIds.length === 0 || workflowIds.length > 1000 || (text?.length ?? 0) > 10000) {
    return badRequest;
  }
  const groups = new Set(store.groupsWithHierarchy(user.groups));
  const visible = workflowIds
    .map((id) => store.workflows.get(id))
    .filter((workflow): workflow is StoredWorkflow => !!workflow && workflowIsVisible(workflow, user.id, groups));
  if (isSingle && visible.length === 0) {
    return { status: 404 };
  }
  if (visible.some((workflow) => workflow.endedAt)) {
    return { status: 409, text: refusalOfAnEndedCase };
  }
  for (const workflow of visible) {
    workflow.note = text || undefined;
    workflow.timestamp = new Date().toISOString();
  }
  visible.forEach((workflow) => store.tellAboutWorkflowChange(workflow.workflowId, user.id));
  return isSingle ? { status: 200, json: workflowAsTheCockpitAnswersIt(store, visible[0]) } : { status: 200 };
}

// The path below which a user interface reaches the module, as in the cockpit.
export function workflowModuleAsTheCockpitAnswersIt(module: RegisteredWorkflowModule): WorkflowModule {
  return {
    id: module.workflowModuleId,
    version: module.version,
    uri: (module.uri ? `/wm/${module.workflowModuleId}` : null) as string,
  };
}

// Answers a request below the base path of the GUI API, or undefined for a path the simulator
// does not know yet. The server logs such a path, so a missing answer shows at once.
export function answerGuiApiRequest(
  store: SimulatorStore,
  currentUser: TestUser | undefined,
  method: string,
  path: string,
  body: unknown,
  query: URLSearchParams = new URLSearchParams(),
): GuiApiAnswer | undefined {
  if (method === 'GET' && path === '/app/info') {
    return { status: 200, json: appInformation };
  }
  // Open to everybody, so the user interface can ask before anybody signed in.
  if (method === 'GET' && path === '/app/current-user') {
    return { status: 200, json: currentUser ? userAsTheCockpitAnswersIt(store, currentUser) : undefined };
  }
  if (!currentUser) {
    return unauthorized;
  }
  const visibleModules = () => store.workflowModulesVisibleTo(currentUser.groups);
  if (method === 'GET' && path === '/workflow-module') {
    return { status: 200, json: { modules: visibleModules().map(workflowModuleAsTheCockpitAnswersIt) } };
  }
  const workflowModuleId = /^\/workflow-module\/([^/]+)$/.exec(path)?.[1];
  if (method === 'GET' && workflowModuleId) {
    const module = visibleModules().find(({ workflowModuleId: id }) => id === decodeURIComponent(workflowModuleId));
    return module ? { status: 200, json: workflowModuleAsTheCockpitAnswersIt(module) } : { status: 404 };
  }
  if (method === 'GET' && path === '/app/current-user/group-hierarchy') {
    return { status: 200, json: groupHierarchyOfTheUser(store, currentUser) };
  }
  const settingKey = /^\/app\/current-user\/settings\/([^/]+)$/.exec(path)?.[1];
  if (settingKey !== undefined) {
    return answerSettingRequest(store, currentUser, method, decodeURIComponent(settingKey), body);
  }
  if (method === 'POST' && path === '/usertask') {
    return pageOfUserTasks(store, currentUser, 'everything', body, query.get('initialTimestamp'));
  }
  if (method === 'POST' && path === '/current-user/usertask') {
    return pageOfUserTasks(store, currentUser, 'own', body, query.get('initialTimestamp'));
  }
  if (method === 'PUT' && path === '/usertask') {
    return updateOfUserTasks(store, currentUser, 'everything', body, query.get('initialTimestamp'));
  }
  if (method === 'PUT' && path === '/current-user/usertask') {
    return updateOfUserTasks(store, currentUser, 'own', body, query.get('initialTimestamp'));
  }
  if (method === 'OPTIONS' && path === '/usertask') {
    return suggestionsForUserTasks(store, currentUser, 'everything', body, query);
  }
  if (method === 'OPTIONS' && path === '/current-user/usertask') {
    return suggestionsForUserTasks(store, currentUser, 'own', body, query);
  }
  const userTaskToMark = /^\/usertask\/([^/]+)\/mark-as-read$/.exec(path)?.[1];
  if (method === 'PATCH' && (userTaskToMark || path === '/usertask/mark-as-read')) {
    return markUserTasksAsRead(store, currentUser, userTaskToMark ? [decodeURIComponent(userTaskToMark)] : body, query.get('unread') === 'true');
  }
  if (method === 'POST' && path === '/user') {
    return findUsers(query);
  }
  const userTaskToRead = /^\/usertask\/([^/]+)$/.exec(path)?.[1];
  if (method === 'GET' && userTaskToRead) {
    return oneUserTask(store, currentUser, decodeURIComponent(userTaskToRead), query.get('markAsRead') === 'true');
  }
  const userTaskAction = /^\/usertask\/(?:([^/]+)\/)?(claim|assign|note|follow-up-date)$/.exec(path);
  if (method === 'PATCH' && userTaskAction) {
    const [, singleId, action] = userTaskAction;
    const userTaskIds = singleId ? [decodeURIComponent(singleId)] : userTaskIdsOf(body);
    const text = (body as { text?: string } | undefined)?.text;
    switch (action) {
      case 'claim':
        return changeUserTasks(store, currentUser, userTaskIds, !!singleId, query.get('unclaim') === 'true' ? 'unclaim' : 'claim');
      case 'assign':
        return changeUserTasks(store, currentUser, userTaskIds, !!singleId, query.get('unassign') === 'true' ? 'unassign' : 'assign', query.get('userId') ?? undefined);
      case 'note':
        return changeUserTasks(store, currentUser, userTaskIds, !!singleId, 'note', text);
      case 'follow-up-date':
        return singleId
          ? changeUserTasks(store, currentUser, userTaskIds, true, 'follow-up', (body as { timestamp?: string } | undefined)?.timestamp)
          : undefined;
    }
  }
  if (method === 'POST' && path === '/usertask/count') {
    return countUserTasks(store, currentUser, 'everything', body);
  }
  if (method === 'POST' && path === '/current-user/usertask/count') {
    return countUserTasks(store, currentUser, 'own', body);
  }
  const caseOfTheUserTasks = /^\/workflow\/([^/]+)\/usertasks$/.exec(path)?.[1];
  if (method === 'POST' && caseOfTheUserTasks) {
    return userTasksOfACase(store, currentUser, decodeURIComponent(caseOfTheUserTasks), body, query);
  }
  if (method === 'POST' && path === '/workflow/count') {
    return countWorkflows(store, currentUser, body);
  }
  if (method === 'POST' && path === '/workflow') {
    return pageOfWorkflows(store, currentUser, body, query.get('initialTimestamp'));
  }
  if (method === 'OPTIONS' && path === '/workflow') {
    return suggestionsForWorkflows(store, currentUser, body, query);
  }
  const workflowOfTheNote = /^\/workflow\/(?:([^/]+)\/)?note$/.exec(path);
  if (method === 'PATCH' && workflowOfTheNote) {
    const singleId = workflowOfTheNote[1];
    const workflowIds = singleId ? [decodeURIComponent(singleId)] : (body as { workflowIds?: string[] } | undefined)?.workflowIds;
    return changeWorkflowNotes(store, currentUser, workflowIds, !!singleId, (body as { text?: string } | undefined)?.text);
  }
  const workflowToRead = /^\/workflow\/([^/]+)$/.exec(path)?.[1];
  if (method === 'GET' && workflowToRead) {
    return oneWorkflow(store, currentUser, decodeURIComponent(workflowToRead));
  }
  if (path.startsWith('/notifications/')) {
    const groups = new Set(store.groupsWithHierarchy(currentUser.groups));
    const visibleUserTasks = () => [...store.userTasks.values()].filter((userTask) => userTaskIsVisible(userTask, currentUser.id, groups, 'everything'));
    return answerNotificationRequest(currentUser, method, path, body, visibleUserTasks);
  }
  return undefined;
}
