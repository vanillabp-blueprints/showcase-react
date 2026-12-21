import type { UserTaskRetrieveMode, WorkflowRetrieveMode } from '../api/generated/official-gui-api';
import type { TextKey } from '../i18n/i18n';

export type FixedTaskColumnName =
  'id' | 'businessId' | 'caseKind' | 'title' | 'due' | 'assignee' | 'candidateUsers' | 'notes' | 'followUp' | 'ended';

export type FixedCaseColumnName = 'id' | 'businessId' | 'title' | 'notes' | 'created' | 'ended';

// How the value at the path of a column is stored, as the column types of the module kit name it.
// `person` holds for a list of persons as well.
export type ColumnType = 'value' | 'i18n' | 'person' | 'date-time';

export interface FixedColumn<Name extends string, Mode extends string = UserTaskRetrieveMode> {
  name: Name;
  heading: TextKey;
  // The field of the GUI API behind the column. It is never made up from the heading. Columns are
  // merged by it, and sorting and filtering start from it.
  path: string;
  type: ColumnType;
  // What the user may do with the column, as for a column of a module.
  sortable: boolean;
  filterable: boolean;
  // A column without this rule shows for every primary filter.
  showsFor?: (primaryFilter: Mode) => boolean;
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
//
// The checkbox of `id` and the icon of `candidateUsers` leave no room for a sort mark or a filter
// button. A date column sorts but has no filter: a filter searches text, and the server stores a
// date as a date.
export const fixedTaskColumns: Array<FixedColumn<FixedTaskColumnName>> = [
  { name: 'id', heading: 'columns.select', path: 'id', type: 'value', sortable: false, filterable: false },
  { name: 'businessId', heading: 'columns.businessId', path: 'businessId', type: 'value', sortable: true, filterable: true },
  { name: 'caseKind', heading: 'columns.caseKind', path: 'workflowTitle', type: 'i18n', sortable: true, filterable: true },
  { name: 'title', heading: 'columns.title', path: 'title', type: 'i18n', sortable: true, filterable: true },
  { name: 'due', heading: 'columns.due', path: 'dueDate', type: 'date-time', sortable: true, filterable: false },
  { name: 'assignee', heading: 'columns.assignee', path: 'assignee', type: 'person', sortable: true, filterable: true },
  { name: 'candidateUsers', heading: 'columns.candidateUsers', path: 'candidateUsers', type: 'person', sortable: false, filterable: false },
  { name: 'notes', heading: 'columns.notes', path: 'note', type: 'value', sortable: true, filterable: true },
  {
    name: 'followUp',
    heading: 'columns.followUp',
    path: 'followUpDate',
    type: 'date-time',
    sortable: true,
    filterable: false,
    showsFor: onlyOpenTasksWithAFollowUp,
  },
  { name: 'ended', heading: 'columns.ended', path: 'endedAt', type: 'date-time', sortable: true, filterable: false, showsFor: onlyClosedTasks },
];

// The fixed columns of the case list, in the order of the interview (`Q-WORKFLOW-COLUMNS`). There is
// no column of the case kind, because the kind is the title (`Q-CASE-KIND`). The ended column shows
// only for the primary filters that can hold an ended case.
const filtersThatHoldEndedCases: WorkflowRetrieveMode[] = ['Done', 'All'];

export const fixedCaseColumns: Array<FixedColumn<FixedCaseColumnName, WorkflowRetrieveMode>> = [
  { name: 'id', heading: 'columns.select', path: 'id', type: 'value', sortable: false, filterable: false },
  { name: 'businessId', heading: 'columns.businessId', path: 'businessId', type: 'value', sortable: true, filterable: true },
  { name: 'title', heading: 'columns.title', path: 'title', type: 'i18n', sortable: true, filterable: true },
  { name: 'notes', heading: 'columns.notes', path: 'note', type: 'value', sortable: true, filterable: true },
  { name: 'created', heading: 'columns.created', path: 'createdAt', type: 'date-time', sortable: true, filterable: false },
  {
    name: 'ended',
    heading: 'columns.ended',
    path: 'endedAt',
    type: 'date-time',
    sortable: true,
    filterable: false,
    showsFor: (primaryFilter) => filtersThatHoldEndedCases.includes(primaryFilter),
  },
];

export function fixedColumnsShownFor<Name extends string, Mode extends string>(fixedColumns: Array<FixedColumn<Name, Mode>>, primaryFilter: Mode) {
  return fixedColumns.filter(({ showsFor }) => !showsFor || showsFor(primaryFilter));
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
