import { Checkbox, Table, TableBody, TableCell, TableHead, TableRow } from '@mui/material';
import type { UserTask } from '../api/generated/official-gui-api';
import { textInLanguage, useLanguage, useTexts } from '../i18n/i18n';
import { fixedTaskColumnsShownFor, type FixedTaskColumnName } from '../lists/fixedColumns';
import { AssigneeCell } from '../lists/cells/AssigneeCell';
import { CandidatesCell, CandidatesHeading, widthOfTheCandidatesColumn } from '../lists/cells/CandidatesCell';
import { DateCell } from '../lists/cells/DateCell';
import { ListError } from '../lists/ListError';
import { ListGrid, ListRow } from '../lists/ListGrid';
import { stateOf } from '../lists/rowLook';
import { ListSurface } from '../lists/ListSurface';
import { defaultPrimaryFilter, PrimaryFilter } from '../lists/PrimaryFilter';
import { StatusLine } from '../lists/StatusLine';
import { useChosenPrimaryFilter } from './useChosenPrimaryFilter';
import { usePrimaryFilterCounts } from './usePrimaryFilterCounts';
import { TaskTitleLink } from './TaskTitleLink';
import { useTaskPage, type TaskListName } from './useTaskPage';

function TaskCell({ column, userTask }: { column: FixedTaskColumnName; userTask: UserTask }) {
  const texts = useTexts();
  const { language } = useLanguage();
  const title = textInLanguage(userTask.title, language) ?? userTask.id;
  switch (column) {
    case 'id':
      return <Checkbox size="small" slotProps={{ input: { 'aria-label': texts('columns.selectTask', { title }) } }} />;
    case 'businessId':
      return userTask.businessId ?? '';
    case 'caseKind':
      return textInLanguage(userTask.workflowTitle ?? {}, language) ?? '';
    case 'title':
      return <TaskTitleLink userTaskId={userTask.id} title={title} state={stateOf(userTask)} />;
    case 'due':
      return <DateCell value={userTask.dueDate} />;
    case 'assignee':
      return <AssigneeCell assignee={userTask.assignee} />;
    case 'candidateUsers':
      return <CandidatesCell candidates={userTask.candidateUsers ?? []} />;
    case 'notes':
      return userTask.note ?? '';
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
  const { userTasks, totalElements, failedLoads } = useTaskPage(list, primaryFilter);
  const { counts, mouseOverClosed } = usePrimaryFilterCounts(list, primaryFilter ?? defaultPrimaryFilter, totalElements);

  return (
    <ListSurface>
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
              <ListRow key={userTask.id} id={userTask.id} state={stateOf(userTask)} isUnread={!userTask.read}>
                {columns.map(({ name }) => (
                  <TableCell key={name} data-column={name} sx={widthOf(name)}>
                    <TaskCell column={name} userTask={userTask} />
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
    </ListSurface>
  );
}
