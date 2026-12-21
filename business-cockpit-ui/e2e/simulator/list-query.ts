// Sorting and filtering of a list, with the rules of the cockpit. A path names a field of the
// document the cockpit stores, never a field of the JSON it answers: a person is stored with `id`,
// `fulltext` and `sort`. A path outside the fields of the list is refused with 400.

import type { SearchQuery } from './generated/official-gui-api/types.gen.ts';
import type { StoredUserTask, StoredWorkflow } from './store.ts';
import { testUserById } from './users.ts';

// The fields of a user task that the cockpit stores under the name of the API. `uiUri`,
// `workflowModuleUri` and `read` are computed when the cockpit answers, so no path reaches them.
const fieldsOfTheTaskList = new Set([
  'id', 'version', 'initiator', 'createdAt', 'updatedAt', 'endedAt', 'endReason', 'suspendedAt', 'suspendedBy',
  'note', 'workflowModuleId', 'comment', 'bpmnProcessId', 'bpmnProcessVersion', 'workflowTitle', 'workflowId',
  'businessId', 'title', 'bpmnTaskId', 'taskDefinition', 'taskDefinitionTitle', 'uiUriType', 'assignee',
  'candidateUsers', 'candidateGroups', 'dueDate', 'followUpDate', 'details', 'detailsFulltextSearch',
]);

// The fields of a case that the cockpit stores under the name of the API.
const fieldsOfTheCaseList = new Set([
  'id', 'version', 'initiator', 'createdAt', 'updatedAt', 'endedAt', 'endReason', 'suspendedAt', 'suspendedBy',
  'note', 'workflowModuleId', 'comment', 'bpmnProcessId', 'bpmnProcessVersion', 'businessId', 'title', 'uiUriType',
  'accessibleToUsers', 'accessibleToGroups', 'details', 'detailsFulltextSearch',
]);

const partOfAPath = /^[A-Za-z0-9_]+$/;
const partOfAPathBelowDetails = /^[A-Za-z0-9_-]+$/;
const fieldsHoldingAList = ['candidateGroups', 'candidateUsers'];

function isAPathOfTheList(path: string, fields: Set<string>) {
  const [field, ...rest] = path.split('.');
  if (!fields.has(field)) {
    return false;
  }
  const pattern = field === 'details' ? partOfAPathBelowDetails : partOfAPath;
  return (field !== 'details' || rest.length > 0) && rest.every((part) => pattern.test(part));
}

export type PathsOfAQuery = { sort?: string; searchQueries?: SearchQuery[] };

// The cockpit answers a refused path with 400 and a plain text body in these words.
export const theRuleOfAPath =
  "may only name fields of the list or keys below 'details.'. A part of a path holds letters, digits and '_', and below 'details.' also '-'.";

// The message of the cockpit for a sort or a filter it refuses, or undefined when all paths hold.
export function whyThePathsAreRefused({ sort, searchQueries = [] }: PathsOfAQuery, kind: KindOfAList<never> = userTaskList) {
  const isAPath = (path: string) => isAPathOfTheList(path, kind.fields);
  if (sort !== undefined) {
    const paths = sort.split(',');
    if (paths.length > 5 || sort.length > 500) {
      return "The request is not valid: 'sort' names at most five paths in at most 500 characters.";
    }
    if (!paths.every(isAPath)) {
      return `The request is not valid: 'sort' ${theRuleOfAPath}`;
    }
    const listFields = new Set(paths.map((path) => path.split('.')[0]).filter((field) => fieldsHoldingAList.includes(field)));
    if (listFields.size > 1) {
      return "The request is not valid: 'sort' may name only one of the fields 'candidateGroups' and 'candidateUsers' at a time, because each of them holds a list.";
    }
  }
  if (searchQueries.some(({ path }) => path !== undefined && !isAPath(path))) {
    return `The request is not valid: 'searchQueries.path' ${theRuleOfAPath}`;
  }
  return undefined;
}

// A person as the cockpit stores it. The application builds `sort`; the simulator takes the long
// form of the name.
function storedPerson(userId: string) {
  const user = testUserById(userId);
  const display = user ? `${user.firstName} ${user.lastName}` : userId;
  return { id: userId, fulltext: `${display} ${user?.email ?? ''}`.trim(), sort: user ? `${user.lastName} ${user.firstName}` : userId };
}

// What differs between the list of user tasks and the list of cases: the fields a path may name,
// the document the cockpit stores, and the order the cockpit sorts by when no sort is sent.
export interface KindOfAList<Stored> {
  fields: Set<string>;
  storedDocument: (record: Stored) => Record<string, unknown>;
  defaultSort: string;
}

export const userTaskList: KindOfAList<StoredUserTask> = {
  fields: fieldsOfTheTaskList,
  storedDocument: (userTask) => ({
    ...userTask,
    id: userTask.userTaskId,
    assignee: userTask.assignee ? storedPerson(userTask.assignee) : undefined,
    candidateUsers: (userTask.candidateUsers ?? []).map(storedPerson),
  }),
  defaultSort: 'dueDate',
};

export const caseList: KindOfAList<StoredWorkflow> = {
  fields: fieldsOfTheCaseList,
  storedDocument: (workflow) => ({ ...workflow, id: workflow.workflowId }),
  defaultSort: 'createdAt',
};

// The values at a path. A field that holds a list gives the values of all its entries.
function valuesAt(document: unknown, path: string): unknown[] {
  return path.split('.').reduce<unknown[]>(
    (values, part) => values
      .flatMap((value) => (Array.isArray(value) ? value : [value]))
      .map((value) => (value !== null && typeof value === 'object' ? (value as Record<string, unknown>)[part] : undefined))
      .filter((value) => value !== undefined),
    [document],
  ).flatMap((value) => (Array.isArray(value) ? value : [value]));
}

function textsOf(values: unknown[]) {
  return values.map((value) => (typeof value === 'object' ? JSON.stringify(value) : String(value)));
}

function matches(document: unknown, { path, query, caseInsensitive }: SearchQuery) {
  const texts = path === undefined
    ? textsOf([...valuesAt(document, 'detailsFulltextSearch'), ...valuesAt(document, 'note')])
    : textsOf(valuesAt(document, path));
  const wanted = caseInsensitive ? query.toLowerCase() : query;
  return texts.some((text) => (caseInsensitive ? text.toLowerCase() : text).includes(wanted));
}

// Entries with the same path are joined with OR, entries with different paths with AND. Entries
// without a path count as one more path.
export function matchesAllSearchQueries<Stored = StoredUserTask>(
  record: Stored,
  searchQueries: SearchQuery[] = [],
  kind: KindOfAList<Stored> = userTaskList as unknown as KindOfAList<Stored>,
) {
  if (searchQueries.length === 0) {
    return true;
  }
  const document = kind.storedDocument(record);
  const paths = new Set(searchQueries.map(({ path }) => path));
  return [...paths].every((path) => searchQueries
    .filter((searchQuery) => searchQuery.path === path)
    .some((searchQuery) => matches(document, searchQuery)));
}

// Like the cockpit: the paths of `sort` first, then its own order, which keeps paging stable. A task
// without a due date counts as due in the far future, so it comes last.
const farFuture = '9999-12-31T23:59:59Z';

function firstValueAt(document: unknown, path: string) {
  const [value] = valuesAt(document, path);
  if (path === 'dueDate') {
    return (value as string | undefined) ?? farFuture;
  }
  return value === undefined ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value);
}

// Sorts the tasks in the order of the cockpit. The values to compare are read once per task and not
// once per comparison, so a list of 30,000 tasks sorts in a moment.
export function sortedInTheOrderOfTheCockpit<Stored = StoredUserTask>(
  records: Stored[],
  sort: string | undefined,
  sortAscending = true,
  kind: KindOfAList<Stored> = userTaskList as unknown as KindOfAList<Stored>,
) {
  const pathsSent = sort ? sort.split(',') : [kind.defaultSort];
  const addedByTheCockpit = [...new Set([kind.defaultSort, 'createdAt', 'id'])].filter((path) => !pathsSent.includes(path));
  const allPaths = [...pathsSent, ...addedByTheCockpit];
  const withValues = records.map((record) => {
    const document = kind.storedDocument(record);
    return { record, values: allPaths.map((path) => String(firstValueAt(document, path))) };
  });
  withValues.sort((first, second) => {
    for (let index = 0; index < allPaths.length; index += 1) {
      const order = first.values[index].localeCompare(second.values[index]);
      if (order !== 0) {
        return index < pathsSent.length && !sortAscending ? -order : order;
      }
    }
    return 0;
  });
  return withValues.map(({ record }) => record);
}

// The suggestions of a search field, keyword in context: the whole words at `path`, or in the full
// text the module reported, that contain the query. Like the cockpit, the search ignores upper and
// lower case, and below three characters nothing comes. A word counts each time it occurs, and the
// 21 most frequent come first. For the same count the words stand in alphabetical order, upper case
// before lower case.
const shortestQueryToSuggest = 3;
const mostSuggestions = 21;

export function suggestedWords<Stored = StoredUserTask>(
  records: Stored[],
  query: string,
  path: string | undefined,
  kind: KindOfAList<Stored> = userTaskList as unknown as KindOfAList<Stored>,
) {
  if (query.length < shortestQueryToSuggest) {
    return [];
  }
  const wanted = query.toLowerCase();
  const occurrences = new Map<string, number>();
  for (const record of records) {
    const texts = textsOf(valuesAt(kind.storedDocument(record), path ?? 'detailsFulltextSearch'));
    for (const word of texts.flatMap((text) => text.split(/\s+/))) {
      if (word.toLowerCase().includes(wanted)) {
        occurrences.set(word, (occurrences.get(word) ?? 0) + 1);
      }
    }
  }
  return [...occurrences]
    .sort(([firstWord, firstCount], [secondWord, secondCount]) =>
      secondCount - firstCount || (firstWord < secondWord ? -1 : firstWord > secondWord ? 1 : 0))
    .slice(0, mostSuggestions)
    .map(([item, count]) => ({ item, count }));
}
