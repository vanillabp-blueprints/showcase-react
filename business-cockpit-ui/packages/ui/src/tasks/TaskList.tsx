import { Checkbox, Table, TableBody, TableCell, TableHead, TableRow } from '@mui/material';
import { useCallback, useState } from 'react';
import type { UserTask } from '../api/generated/official-gui-api';
import { textInLanguage, useLanguage, useTexts } from '../i18n/i18n';
import { fixedTaskColumnsShownFor, type FixedTaskColumnName } from '../lists/fixedColumns';
import { AssigneeCell } from '../lists/cells/AssigneeCell';
import { CandidatesCell, CandidatesHeading, widthOfTheCandidatesColumn } from '../lists/cells/CandidatesCell';
import { DateCell } from '../lists/cells/DateCell';
import { NoteCell } from '../lists/cells/NoteCell';
import { ListError } from '../lists/ListError';
import { ListGrid, ListRow } from '../lists/ListGrid';
import { stateOf } from '../lists/rowLook';
import { ListSurface } from '../lists/ListSurface';
import { defaultPrimaryFilter, PrimaryFilter } from '../lists/PrimaryFilter';
import { useSelection, type Selection } from '../lists/selection';
import { StatusLine } from '../lists/StatusLine';
import { ActionToast } from './ActionToast';
import { mayActOn } from './actionAvailability';
import { useClaimThatAsksFirst } from './ConfirmClaimDialog';
import { useTaskActions, type TaskActions } from './taskActions';
import { TaskTools } from './TaskTools';
import { useRowsKeptUpToDate } from './useRowsKeptUpToDate';
import { useChosenPrimaryFilter } from './useChosenPrimaryFilter';
import { usePrimaryFilterCounts } from './usePrimaryFilterCounts';
import { TaskTitleLink } from './TaskTitleLink';
import { useTaskPage, type TaskListName } from './useTaskPage';

interface TaskCellProps {
  column: FixedTaskColumnName;
  userTask: UserTask;
  selection: Selection;
  actions: TaskActions;
  claim: (userTasks: UserTask[]) => void;
}

function TaskCell({ column, userTask, selection, actions, claim }: TaskCellProps) {
  const texts = useTexts();
  const { language } = useLanguage();
  const title = textInLanguage(userTask.title, language) ?? userTask.id;
  switch (column) {
    case 'id':
      return (
        <Checkbox
          size="small"
          checked={selection.isSelected(userTask.id)}
          onChange={() => selection.toggle(userTask.id)}
          slotProps={{ input: { 'aria-label': texts('columns.selectTask', { title }) } }}
        />
      );
    case 'businessId':
      return userTask.businessId ?? '';
    case 'caseKind':
      return textInLanguage(userTask.workflowTitle ?? {}, language) ?? '';
    case 'title':
      return <TaskTitleLink userTaskId={userTask.id} title={title} state={stateOf(userTask)} />;
    case 'due':
      return <DateCell value={userTask.dueDate} />;
    case 'assignee':
      return (
        <AssigneeCell
          assignee={userTask.assignee}
          taskTitle={title}
          mayClaim={mayActOn(userTask, 'claim')}
          claim={() => claim([userTask])}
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
          taskTitle={title}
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

function widthOf(column: FixedTaskColumnName) {
  return column === 'candidateUsers' ? { width: widthOfTheCandidatesColumn, textAlign: 'center' } : undefined;
}

// A task list: one row per user task the backend gives this list, with the fixed columns of the
// interview.
export function TaskList({ list }: { list: TaskListName }) {
  const texts = useTexts();
  const [primaryFilter, choosePrimaryFilter] = useChosenPrimaryFilter(list);
  const columns = fixedTaskColumnsShownFor(primaryFilter ?? defaultPrimaryFilter);
  const rows = useTaskPage(list, primaryFilter);
  const { userTasks, totalElements, failedLoads } = rows;
  useRowsKeptUpToDate(userTasks, rows.changeRows);
  const selection = useSelection();
  const selectedTasks = userTasks.filter(({ id }) => selection.isSelected(id));
  const [toast, setToast] = useState<string>();
  const closeToast = useCallback(() => setToast(undefined), []);
  const actions = useTaskActions(rows, setToast);
  const { claim, dialog: questionBeforeClaim } = useClaimThatAsksFirst(actions.claim);
  const { counts, mouseOverClosed } = usePrimaryFilterCounts(list, primaryFilter ?? defaultPrimaryFilter, totalElements);

  return (
    <ListSurface>
      <TaskTools selectedTasks={selectedTasks} actions={actions} claim={claim} />
      <ListGrid>
        <Table
          size="small"
          stickyHeader
          sx={{ '& th, & td': { whiteSpace: 'nowrap' } }}
          aria-label={texts(list === 'myTasks' ? 'lists.myTasks' : 'lists.allTasks')}
        >
          <TableHead>
            <TableRow>
              {columns.map(({ name, heading }) => (
                <TableCell key={name} data-column={name} sx={widthOf(name)}>
                  {name === 'candidateUsers' ? <CandidatesHeading /> : texts(heading)}
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {userTasks.map((userTask) => (
              <ListRow
                key={userTask.id}
                id={userTask.id}
                state={stateOf(userTask)}
                isUnread={!userTask.read}
                isSelected={selection.isSelected(userTask.id)}
              >
                {columns.map(({ name }) => (
                  <TableCell key={name} data-column={name} sx={widthOf(name)}>
                    <TaskCell column={name} userTask={userTask} selection={selection} actions={actions} claim={claim} />
                  </TableCell>
                ))}
              </ListRow>
            ))}
          </TableBody>
        </Table>
      </ListGrid>
      <StatusLine
        primaryFilter={
          <PrimaryFilter
            chosen={primaryFilter ?? defaultPrimaryFilter}
            counts={counts}
            choose={choosePrimaryFilter}
            mouseOverClosed={mouseOverClosed}
          />
        }
      />
      <ListError attempt={failedLoads} />
      <ActionToast message={toast} close={closeToast} />
      {questionBeforeClaim}
    </ListSurface>
  );
}
