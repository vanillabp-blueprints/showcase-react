import type { UserTaskRetrieveMode } from '../api/generated/official-gui-api';
import type { TextKey } from '../i18n/i18n';

export type FixedTaskColumnName =
  | 'id'
  | 'businessId'
  | 'caseKind'
  | 'title'
  | 'due'
  | 'assignee'
  | 'candidateUsers'
  | 'notes'
  | 'followUp'
  | 'ended';

// How the value at the path of a column is stored, as the column types of the module kit name it.
// `person` holds for a list of persons as well.
export type ColumnType = 'value' | 'i18n' | 'person' | 'date-time';

export interface FixedColumn<Name extends string> {
  name: Name;
  heading: TextKey;
  // The field of the GUI API behind the column. It is never made up from the heading. Columns are
  // merged by it, and sorting and filtering start from it.
  path: string;
  type: ColumnType;
  // A column without this rule shows for every primary filter.
  showsFor?: (primaryFilter: UserTaskRetrieveMode) => boolean;
}

// What the server sorts by for a column. A text per language is sorted in the language of the
// user. A person is stored with a field `sort`, which the application builds, and the id decides
// between two persons with the same `sort`.
export function sortPathOf({ path, type }: { path: string; type?: string }, language: string) {
  switch (type) {
    case 'i18n':
      return `${path}.${language}`;
    case 'person':
      return `${path}.sort,${path}.id`;
    default:
      return path;
  }
}

const onlyOpenTasksWithAFollowUp = (primaryFilter: UserTaskRetrieveMode) =>
  primaryFilter === 'OpenTasksWithFollowUp' || primaryFilter === 'OpenTaskOnlyFollowUp';

const onlyClosedTasks = (primaryFilter: UserTaskRetrieveMode) => primaryFilter === 'ClosedTasksOnly';

// The fixed columns of the task lists, in the order of the interview (`Q-TASK-COLUMNS`). The kind of
// a case is its title (`Q-CASE-KIND`), so its path is `workflowTitle`.
export const fixedTaskColumns: Array<FixedColumn<FixedTaskColumnName>> = [
  { name: 'id', heading: 'columns.select', path: 'id', type: 'value' },
  { name: 'businessId', heading: 'columns.businessId', path: 'businessId', type: 'value' },
  { name: 'caseKind', heading: 'columns.caseKind', path: 'workflowTitle', type: 'i18n' },
  { name: 'title', heading: 'columns.title', path: 'title', type: 'i18n' },
  { name: 'due', heading: 'columns.due', path: 'dueDate', type: 'date-time' },
  { name: 'assignee', heading: 'columns.assignee', path: 'assignee', type: 'person' },
  { name: 'candidateUsers', heading: 'columns.candidateUsers', path: 'candidateUsers', type: 'person' },
  { name: 'notes', heading: 'columns.notes', path: 'note', type: 'value' },
  { name: 'followUp', heading: 'columns.followUp', path: 'followUpDate', type: 'date-time', showsFor: onlyOpenTasksWithAFollowUp },
  { name: 'ended', heading: 'columns.ended', path: 'endedAt', type: 'date-time', showsFor: onlyClosedTasks },
];

export function fixedTaskColumnsShownFor(primaryFilter: UserTaskRetrieveMode) {
  return fixedTaskColumns.filter(({ showsFor }) => !showsFor || showsFor(primaryFilter));
}

// What a filter on a column searches. A text per language is searched in the language of the user,
// and a person in the field `fulltext`, which the server stores for every person.
export function filterPathOf({ path, type }: { path: string; type?: string }, language: string) {
  switch (type) {
    case 'i18n':
      return `${path}.${language}`;
    case 'person':
      return `${path}.fulltext`;
    default:
      return path;
  }
}

// The part of a column of a workflow module that decides where it stands in the list.
export interface ModuleColumnPlace {
  path: string;
  priority: number;
  show: boolean;
}

// The columns of a list: the fixed columns always, in the order of the interview, then the columns
// of the modules by priority, the smallest number first. A module column with the path of a fixed
// column does not replace it, and a column with `show: false` is not drawn.
export function columnsOfTheList<Fixed extends { path: string }, Module extends ModuleColumnPlace>(
  fixedColumns: Fixed[],
  moduleColumns: Module[],
): Array<Fixed | Module> {
  const pathsOfTheFixedColumns = new Set(fixedColumns.map(({ path }) => path));
  const addedByModules = moduleColumns
    .filter(({ path, show }) => show && !pathsOfTheFixedColumns.has(path))
    .sort((first, second) => first.priority - second.priority);
  return [...fixedColumns, ...addedByModules];
}
