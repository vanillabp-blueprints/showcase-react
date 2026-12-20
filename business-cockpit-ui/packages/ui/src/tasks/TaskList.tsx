import { Box, Checkbox, Table, TableBody, TableCell, TableHead, TableRow, TableSortLabel } from '@mui/material';
import { useCallback, useState } from 'react';
import type { UserTask } from '../api/generated/official-gui-api';
import { textInLanguage, useLanguage, useTexts } from '../i18n/i18n';
import { filterPathOf, fixedTaskColumns, fixedTaskColumnsShownFor, sortPathOf, type FixedColumn, type FixedTaskColumnName } from '../lists/fixedColumns';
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
import { ColumnFilter } from '../lists/search/ColumnFilter';
import { FullTextSearch } from '../lists/search/FullTextSearch';
import { ResetSearchesTool } from '../lists/search/ResetSearchesTool';
import { useListSearch, type ListSearch } from '../lists/search/searchState';
import { useListSorting, type ListSorting } from '../lists/search/sorting';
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
import { tasklistOf, useTaskPage, type TaskListName } from './useTaskPage';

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

interface ColumnHeadingProps {
  column: FixedColumn<FixedTaskColumnName>;
  search: ListSearch;
  sorting: ListSorting;
}

// The header of a column. It offers a sort and a filter only when the column allows them.
function ColumnHeading({ column, search, sorting }: ColumnHeadingProps) {
  const texts = useTexts();
  const { language } = useLanguage();
  if (column.name === 'candidateUsers') {
    return <CandidatesHeading />;
  }
  const isSortedByIt = sorting.chosen?.column === column.name;
  const heading = column.sortable ? (
    <TableSortLabel
      active={isSortedByIt}
      direction={isSortedByIt && !sorting.chosen?.isAscending ? 'desc' : 'asc'}
      onClick={() => sorting.clickOnHeader(column.name)}
    >
      {texts(column.heading)}
    </TableSortLabel>
  ) : (
    texts(column.heading)
  );
  if (!column.filterable) {
    return heading;
  }
  const filterPath = filterPathOf(column, language);
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
      {heading}
      <ColumnFilter
        heading={texts(column.heading)}
        term={search.termOfColumn[filterPath]}
        filter={(term) => search.filterColumn(filterPath, term)}
      />
    </Box>
  );
}

// What a header that sorts says to a screen reader.
function ariaSortOf(column: FixedTaskColumnName, sorting: ListSorting) {
  if (sorting.chosen?.column !== column) {
    return undefined;
  }
  return sorting.chosen.isAscending ? 'ascending' : 'descending';
}

// The sort the list sends for the chosen column. A text per language sorts in the language of the
// user, a person by the field the application builds for sorting.
function useSortOfTheList(sorting: ListSorting) {
  const { language } = useLanguage();
  const column = fixedTaskColumns.find(({ name }) => name === sorting.chosen?.column);
  if (!column || !sorting.chosen) {
    return {};
  }
  return { sort: sortPathOf(column, language), sortAscending: sorting.chosen.isAscending };
}

// The words the server suggests for the full-text search of a task list. They keep to the filters
// of the columns, but not to the full-text search, which the new search replaces. They send the
// start timestamp of the list, like every further request of the same list.
function useSuggestionsOfTheList(list: TaskListName, columnSearchQueries: ListSearch['columnSearchQueries'], startedAt?: string) {
  const searchesAsText = JSON.stringify(columnSearchQueries);
  return useCallback(
    (query: string) =>
      tasklistOf[list]
        .getUserTaskKwicResults({ query, initialTimestamp: startedAt, kwicRequest: { searchQueries: JSON.parse(searchesAsText) } })
        .then((answer) => answer.result.map(({ item }) => item)),
    [list, searchesAsText, startedAt],
  );
}

// A task list: one row per user task the backend gives this list, with the fixed columns of the
// interview.
export function TaskList({ list }: { list: TaskListName }) {
  const texts = useTexts();
  const [primaryFilter, choosePrimaryFilter] = useChosenPrimaryFilter(list);
  const columns = fixedTaskColumnsShownFor(primaryFilter ?? defaultPrimaryFilter);
  const search = useListSearch();
  const sorting = useListSorting();
  const orderOfTheRows = useSortOfTheList(sorting);
  const [toast, setToast] = useState<string>();
  const closeToast = useCallback(() => setToast(undefined), []);
  const goBackToTheDefaultOrder = useCallback(
    (textOfTheServer: string) => {
      sorting.backToTheDefaultOrder();
      setToast(textOfTheServer);
    },
    [sorting],
  );
  const rows = useTaskPage(list, primaryFilter, { searchQueries: search.searchQueries, ...orderOfTheRows }, goBackToTheDefaultOrder);
  const suggest = useSuggestionsOfTheList(list, search.columnSearchQueries, rows.startedAt);
  const { userTasks, totalElements, failedLoads } = rows;
  useRowsKeptUpToDate(userTasks, rows.changeRows);
  const selection = useSelection();
  const selectedTasks = userTasks.filter(({ id }) => selection.isSelected(id));
  const actions = useTaskActions(rows, setToast);
  const { claim, dialog: questionBeforeClaim } = useClaimThatAsksFirst(actions.claim);
  const { counts, mouseOverClosed } = usePrimaryFilterCounts(
    list,
    primaryFilter ?? defaultPrimaryFilter,
    search.searchQueries,
    totalElements,
  );

  return (
    <ListSurface>
      <TaskTools
        selectedTasks={selectedTasks}
        actions={actions}
        claim={claim}
        searchTools={
          <>
            <ResetSearchesTool search={search} />
            <FullTextSearch searchedText={search.fullText} search={search.searchFullText} suggest={suggest} />
          </>
        }
      />
      <ListGrid>
        <Table
          size="small"
          stickyHeader
          sx={{ '& th, & td': { whiteSpace: 'nowrap' } }}
          aria-label={texts(list === 'myTasks' ? 'lists.myTasks' : 'lists.allTasks')}
        >
          <TableHead>
            <TableRow>
              {columns.map((column) => (
                <TableCell key={column.name} data-column={column.name} sx={widthOf(column.name)} aria-sort={ariaSortOf(column.name, sorting)}>
                  <ColumnHeading column={column} search={search} sorting={sorting} />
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
