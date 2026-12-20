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

export interface FixedColumn<Name extends string> {
  name: Name;
  heading: TextKey;
  // The field of the GUI API behind the column, for sorting and filtering. It is never made up from
  // the heading. A field that holds a text per language names the language of the user.
  path: (language: string) => string;
  // A column without this rule shows for every primary filter.
  showsFor?: (primaryFilter: UserTaskRetrieveMode) => boolean;
}

const onlyOpenTasksWithAFollowUp = (primaryFilter: UserTaskRetrieveMode) =>
  primaryFilter === 'OpenTasksWithFollowUp' || primaryFilter === 'OpenTaskOnlyFollowUp';

const onlyClosedTasks = (primaryFilter: UserTaskRetrieveMode) => primaryFilter === 'ClosedTasksOnly';

// The fixed columns of the task lists, in the order of the interview (`Q-TASK-COLUMNS`). The kind of
// a case is its title (`Q-CASE-KIND`), so its path is `workflowTitle.<language>`.
export const fixedTaskColumns: Array<FixedColumn<FixedTaskColumnName>> = [
  { name: 'id', heading: 'columns.select', path: () => 'id' },
  { name: 'businessId', heading: 'columns.businessId', path: () => 'businessId' },
  { name: 'caseKind', heading: 'columns.caseKind', path: (language) => `workflowTitle.${language}` },
  { name: 'title', heading: 'columns.title', path: (language) => `title.${language}` },
  { name: 'due', heading: 'columns.due', path: () => 'dueDate' },
  { name: 'assignee', heading: 'columns.assignee', path: () => 'assignee' },
  { name: 'candidateUsers', heading: 'columns.candidateUsers', path: () => 'candidateUsers' },
  { name: 'notes', heading: 'columns.notes', path: () => 'note' },
  { name: 'followUp', heading: 'columns.followUp', path: () => 'followUpDate', showsFor: onlyOpenTasksWithAFollowUp },
  { name: 'ended', heading: 'columns.ended', path: () => 'endedAt', showsFor: onlyClosedTasks },
];

export function fixedTaskColumnsShownFor(primaryFilter: UserTaskRetrieveMode) {
  return fixedTaskColumns.filter(({ showsFor }) => !showsFor || showsFor(primaryFilter));
}
