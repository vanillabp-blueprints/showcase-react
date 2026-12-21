import { useCallback, useMemo, useRef, type ReactNode } from 'react';
import { USER_TASK_LIST } from '@acme/bc-module-kit';
import type { UserTask, UserTaskRetrieveMode } from '../api/generated/official-gui-api';
import { textInLanguage, useLanguage, useTexts } from '../i18n/i18n';
import { AssigneeCell } from '../lists/cells/AssigneeCell';
import { CandidatesCell } from '../lists/cells/CandidatesCell';
import { CellText } from '../lists/cells/CellText';
import { DateCell } from '../lists/cells/DateCell';
import { NoteCell } from '../lists/cells/NoteCell';
import { fixedTaskColumns, type FixedTaskColumnName } from '../lists/fixedColumns';
import type { ChangeElsewhere, ListKind, PrimaryFilters, RowsOfTheList } from '../lists/listKind';
import { RowList } from '../lists/RowList';
import { stateOf } from '../lists/rowLook';
import { canBeOpenedHere, UnknownUiUriType } from '../lists/UnknownUiUriType';
import { isTheUsersOwnChange } from '../updates/changeByOthers';
import { listenToUserTaskUpdates } from '../updates/updateStream';
import { mayActOn } from './actionAvailability';
import { useClaimThatAsksFirst } from './ConfirmClaimDialog';
import { listenToTasksChangedInOtherTabs } from './taskChannel';
import { useTaskActions, type TaskActions } from './taskActions';
import { settingsOfTheList, tasklistOf, type TaskListName } from './taskLists';
import { TaskTitleLink } from './TaskTitleLink';
import { TaskTools } from './TaskTools';

// The primary filters of the interview (`Q-PRIMARY-FILTERS`), in their order. `OpenTaskOnlyFollowUp`
// is not offered. The count of the closed tasks grows without end and is rarely needed, so it is
// asked only while the mouse is over its button.
export const taskPrimaryFilters: PrimaryFilters<UserTaskRetrieveMode> = {
  offered: ['OpenTasksWithoutFollowUp', 'OpenTasksWithFollowUp', 'ClosedTasksOnly'],
  default: 'OpenTasksWithoutFollowUp',
  labelOf: {
    OpenTasksWithoutFollowUp: 'primaryFilters.open',
    OpenTasksWithFollowUp: 'primaryFilters.allOpen',
    OpenTaskOnlyFollowUp: 'primaryFilters.followUp',
    ClosedTasksOnly: 'primaryFilters.closed',
  },
  title: 'primaryFilters.title',
  countedOnMouseOver: 'ClosedTasksOnly',
};

// The actions on a user task, together with the claim that asks first when a colleague holds the
// task.
export interface TaskListActions extends Omit<TaskActions, 'claim'> {
  claim: (userTasks: UserTask[]) => void;
}

// The rows draw again only when their own task changes. So the actions they get stay the same while
// pages come and go, and the claim that asks first is reached through a reference.
function useActionsOnTasks(rows: RowsOfTheList<UserTask>, tellTheUser: (text: string) => void): { actions: TaskListActions; dialogs: ReactNode } {
  const taskActions = useTaskActions(rows, tellTheUser);
  const { claim: claimThatAsksFirst, dialog } = useClaimThatAsksFirst(taskActions.claim);
  const latestClaim = useRef(claimThatAsksFirst);
  latestClaim.current = claimThatAsksFirst;
  const claim = useCallback((userTasks: UserTask[]) => latestClaim.current(userTasks), []);
  const actions = useMemo(() => ({ ...taskActions, claim }), [taskActions, claim]);
  return { actions, dialogs: dialog };
}

function TaskCell({ column, row: userTask, actions }: { column: FixedTaskColumnName; row: UserTask; actions: TaskListActions }) {
  const texts = useTexts();
  const { language } = useLanguage();
  const title = textInLanguage(userTask.title, language) ?? userTask.id;
  switch (column) {
    case 'id':
      return null;
    case 'businessId':
      return <CellText text={userTask.businessId ?? ''} />;
    case 'caseKind':
      return <CellText text={textInLanguage(userTask.workflowTitle ?? {}, language) ?? ''} />;
    case 'title':
      return canBeOpenedHere(userTask.uiUriType) ? (
        <CellText text={title}>
          <TaskTitleLink userTask={userTask} title={title} state={stateOf(userTask)} />
        </CellText>
      ) : (
        <UnknownUiUriType title={title} note={texts('lists.taskCannotBeOpenedHere')} />
      );
    case 'due':
      return <DateCell value={userTask.dueDate} />;
    case 'assignee':
      return (
        <AssigneeCell
          assignee={userTask.assignee}
          taskTitle={title}
          mayClaim={mayActOn(userTask, 'claim')}
          claim={() => actions.claim([userTask])}
          giveBack={() => actions.giveBack(userTask)}
        />
      );
    case 'candidateUsers':
      return (
        <CandidatesCell
          candidates={userTask.candidateUsers ?? []}
          mayRemove={mayActOn(userTask, 'removeCandidate')}
          removeCandidate={(candidate) => actions.removeCandidate(userTask, candidate)}
        />
      );
    case 'notes':
      return (
        <NoteCell
          note={userTask.note}
          rowTitle={title}
          mayWrite={mayActOn(userTask, 'note')}
          writeNote={(text) => actions.writeNote([userTask], text)}
        />
      );
    case 'followUp':
      return <DateCell value={userTask.followUpDate} />;
    case 'ended':
      return <DateCell value={userTask.endedAt} />;
  }
}

function ToolsOfATaskList({ selectedRows, actions, searchTools }: { selectedRows: UserTask[]; actions: TaskListActions; searchTools: ReactNode }) {
  return <TaskTools selectedTasks={selectedRows} actions={actions} claim={actions.claim} searchTools={searchTools} />;
}

// A task changes elsewhere when the update stream names it, or when the user changed it in its own
// tab. The second is read again at once, without waiting for the update stream, and it is the
// user's own change. Whether a change of the stream is the user's own, its event says.
function listenToChangedTasks(changed: (change: ChangeElsewhere) => void, currentUserId: string) {
  const stopListeningToTheStream = listenToUserTaskUpdates(({ event }) => {
    if (event.type !== 'RELOAD') {
      changed({ id: event.id, isOwn: isTheUsersOwnChange(event, currentUserId) });
    }
  });
  const stopListeningToTheTabs = listenToTasksChangedInOtherTabs((userTaskId) => changed({ id: userTaskId, isOwn: true }));
  return () => {
    stopListeningToTheStream();
    stopListeningToTheTabs();
  };
}

function userTaskKindOf(list: TaskListName): ListKind<UserTask, UserTaskRetrieveMode, FixedTaskColumnName, TaskListActions> {
  const api = tasklistOf[list];
  return {
    settings: settingsOfTheList[list],
    name: list === 'myTasks' ? 'lists.myTasks' : 'lists.allTasks',
    primaryFilters: taskPrimaryFilters,
    fixedColumns: fixedTaskColumns,
    moduleListEntry: USER_TASK_LIST,
    selectLabel: 'columns.selectTask',
    askForAPage: (userTasksRequest, initialTimestamp) =>
      api.getUserTasks({ userTasksRequest, ...(initialTimestamp !== undefined && { initialTimestamp }) }).then((answer) => ({
        rows: answer.userTasks,
        totalElements: answer.page.totalElements,
        serverTimestamp: answer.serverTimestamp,
      })),
    askForTheTop: ({ knownIds, ...request }, initialTimestamp) =>
      api
        .getUserTasksUpdate({ userTasksUpdateRequest: { ...request, knownUserTasksIds: knownIds }, ...(initialTimestamp !== undefined && { initialTimestamp }) })
        .then((answer) => ({ rows: answer.userTasks, totalElements: answer.page.totalElements, serverTimestamp: answer.serverTimestamp })),
    count: (filters) => api.countUserTasks({ userTaskCountsRequest: { filters } }).then((answer) => answer.counts),
    suggest: (query, searchQueries, startedAt) =>
      api
        .getUserTaskKwicResults({ query, initialTimestamp: startedAt, kwicRequest: { searchQueries } })
        .then((answer) => answer.result.map(({ item }) => item)),
    isUnread: (userTask) => !userTask.read,
    listenToChanges: listenToChangedTasks,
    useActions: useActionsOnTasks,
    Cell: TaskCell,
    Tools: ToolsOfATaskList,
  };
}

// The kind of each task list, made once, so the list does not start again on every draw.
const userTaskKinds: Record<TaskListName, ReturnType<typeof userTaskKindOf>> = {
  allTasks: userTaskKindOf('allTasks'),
  myTasks: userTaskKindOf('myTasks'),
};

// A task list: one row per user task the backend gives this list, with the fixed columns of the
// interview.
export function TaskList({ list }: { list: TaskListName }) {
  return <RowList kind={userTaskKinds[list]} />;
}
