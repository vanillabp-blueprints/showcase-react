import { Box, Checkbox, LinearProgress, TableCell, TableRow, TableSortLabel } from '@mui/material';
import { memo, useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { USER_TASK_LIST, type Column } from '@acme/bc-module-kit';
import type { UserTask } from '../api/generated/official-gui-api';
import { textInLanguage, useLanguage, useTexts } from '../i18n/i18n';
import { columnsOfTheList, filterPathOf, fixedTaskColumns, fixedTaskColumnsShownFor, sortPathOf, type FixedColumn, type FixedTaskColumnName } from '../lists/fixedColumns';
import { useModuleColumns } from '../lists/moduleColumns';
import { ModuleCell } from '../lists/cells/ModuleCell';
import { useModuleHost } from '../modules/moduleHost';
import { AssigneeCell } from '../lists/cells/AssigneeCell';
import { CandidatesCell, CandidatesHeading, widthOfTheCandidatesColumn } from '../lists/cells/CandidatesCell';
import { DateCell } from '../lists/cells/DateCell';
import { NoteCell } from '../lists/cells/NoteCell';
import { ListError } from '../lists/ListError';
import { ListRow } from '../lists/ListGrid';
import { rowAt, type PageWindow } from '../lists/window/pageWindow';
import { useRowsOfTheWindow, useWindowContent } from '../lists/window/windowHooks';
import { CapNoticeRow } from '../lists/window/CapNotice';
import { PlaceholderRow, VirtualRows } from '../lists/window/VirtualRows';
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
import { canBeOpenedHere, UnknownUiUriType } from '../lists/UnknownUiUriType';
import { tasklistOf, useTaskPage, type TaskListName } from './useTaskPage';

// A column of the task list: a fixed one of the cockpit, or one a workflow module brings.
type FixedTaskColumn = FixedColumn<FixedTaskColumnName>;
type TaskColumn = FixedTaskColumn | Column;

const isFixed = (column: TaskColumn): column is FixedTaskColumn => 'name' in column;
const keyOf = (column: TaskColumn) => (isFixed(column) ? column.name : `module:${column.path}`);

interface TaskCellProps {
  column: FixedTaskColumnName;
  userTask: UserTask;
  selection: Selection<UserTask>;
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
          onChange={() => selection.toggle(userTask)}
          slotProps={{ input: { 'aria-label': texts('columns.selectTask', { title }) } }}
        />
      );
    case 'businessId':
      return userTask.businessId ?? '';
    case 'caseKind':
      return textInLanguage(userTask.workflowTitle ?? {}, language) ?? '';
    case 'title':
      return canBeOpenedHere(userTask.uiUriType) ? (
        <TaskTitleLink userTaskId={userTask.id} title={title} state={stateOf(userTask)} />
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

interface TaskRowProps {
  index: number;
  userTask: UserTask;
  columns: TaskColumn[];
  failedModules: ReadonlySet<string>;
  isSelected: boolean;
  selection: Selection<UserTask>;
  actions: TaskActions;
  claim: (userTasks: UserTask[]) => void;
}

// One row of the task list. A row draws again only when its task, its selection or its columns
// change, not on every scroll of the list.
const TaskRow = memo(
  function TaskRow({ index, userTask, columns, failedModules, isSelected, selection, actions, claim }: TaskRowProps) {
    return (
      <ListRow id={userTask.id} index={index} state={stateOf(userTask)} isUnread={!userTask.read} isSelected={isSelected}>
        {columns.map((column) =>
          isFixed(column) ? (
            <TableCell key={column.name} data-column={column.name} sx={widthOf(column.name)}>
              <TaskCell column={column.name} userTask={userTask} selection={selection} actions={actions} claim={claim} />
            </TableCell>
          ) : (
            <TableCell key={keyOf(column)} data-column={keyOf(column)} sx={widthOfAModuleColumn(column)}>
              <ModuleCell column={column} row={userTask} hasItsModuleFailed={failedModules.has(userTask.workflowModuleId)} />
            </TableCell>
          ),
        )}
      </ListRow>
    );
  },
  (before, after) =>
    before.userTask === after.userTask &&
    before.index === after.index &&
    before.isSelected === after.isSelected &&
    before.columns === after.columns &&
    before.failedModules === after.failedModules &&
    before.actions === after.actions &&
    before.claim === after.claim,
);

interface TaskRowsProps {
  pageWindow?: PageWindow<UserTask>;
  'aria-label': string;
  columns: TaskColumn[];
  failedModules: ReadonlySet<string>;
  head: ReactNode;
  selection: Selection<UserTask>;
  actions: TaskActions;
  claim: (userTasks: UserTask[]) => void;
}

// The rows of the task list. Only this part draws again when a page comes or goes, not the toolbar,
// the header or the status line.
function TaskRows({ pageWindow, 'aria-label': ariaLabel, columns, failedModules, head, selection, actions, claim }: TaskRowsProps) {
  const content = useWindowContent(pageWindow);
  const drawnRangeChanged = useCallback(
    (firstRow: number, lastRow: number) => pageWindow?.drawnRangeChanged(firstRow, lastRow),
    [pageWindow],
  );
  return (
    <VirtualRows
      length={content.length}
      aria-label={ariaLabel}
      pagesInTheWindow={[...content.pages.keys()]}
      drawnRangeChanged={drawnRangeChanged}
      head={head}
      rowAfterTheLast={content.isCapped ? <CapNoticeRow columns={columns.length} /> : undefined}
      drawRow={(index) => {
        const userTask = rowAt(content, index);
        return userTask ? (
          <TaskRow
            key={userTask.id}
            index={index}
            userTask={userTask}
            columns={columns}
            failedModules={failedModules}
            isSelected={selection.isSelected(userTask.id)}
            selection={selection}
            actions={actions}
            claim={claim}
          />
        ) : (
          <PlaceholderRow key={`placeholder-${index}`} index={index} columns={columns.length} />
        );
      }}
    />
  );
}

function widthOf(column: FixedTaskColumnName) {
  return column === 'candidateUsers' ? { width: widthOfTheCandidatesColumn, textAlign: 'center' } : undefined;
}

// The width of a column of a module is a CSS size. The empty string takes the rest.
function widthOfAModuleColumn({ width }: Column) {
  return width ? { width } : undefined;
}

// The header of a column of a module: its title in the language of the user.
function ModuleColumnHeading({ column }: { column: Column }) {
  const { language } = useLanguage();
  return textInLanguage(column.title, language) ?? column.path;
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

// The selected tasks for the tools. A selected task in the window is taken as the window holds it
// now, for example after the update stream changed it. One that left the window is taken as the
// list showed it last. Only the window is searched, never the whole list.
function useSelectedTasks(pageWindow: PageWindow<UserTask> | undefined, selection: Selection<UserTask>) {
  const { isSelected, selectedRows } = selection;
  const isSelectedTask = useCallback(({ id }: UserTask) => isSelected(id), [isSelected]);
  const selectedInTheWindow = useRowsOfTheWindow(pageWindow, isSelectedTask);
  return useMemo(() => {
    const asTheWindowHoldsThem = new Map(selectedInTheWindow.map((userTask) => [userTask.id, userTask]));
    return [...selectedRows.values()].map((userTask) => asTheWindowHoldsThem.get(userTask.id) ?? userTask);
  }, [selectedInTheWindow, selectedRows]);
}

// A task list: one row per user task the backend gives this list, with the fixed columns of the
// interview.
export function TaskList({ list }: { list: TaskListName }) {
  const texts = useTexts();
  const moduleHost = useModuleHost();
  const [primaryFilter, choosePrimaryFilter] = useChosenPrimaryFilter(list);
  const fixedColumns = useMemo(() => fixedTaskColumnsShownFor(primaryFilter ?? defaultPrimaryFilter), [primaryFilter]);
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
  const { totalElements, failedLoads } = rows;
  const moduleColumns = useModuleColumns(moduleHost, rows.pageWindow, USER_TASK_LIST);
  const columns = useMemo(() => columnsOfTheList<TaskColumn, Column>(fixedColumns, moduleColumns.columns), [fixedColumns, moduleColumns.columns]);
  useRowsKeptUpToDate(rows.pageWindow, rows.changeRows);
  const selection = useSelection<UserTask>();
  const selectedTasks = useSelectedTasks(rows.pageWindow, selection);
  // The rows draw again only when their own task changes. So the actions and the claim they get stay
  // the same while pages come and go. An action changes the rows of the window and the kept copies
  // of selected rows outside it.
  const { changeRows: changeTheSelectedRows } = selection;
  const rowsForTheActions = useMemo(
    () => ({
      changeRows: (userTaskIds: string[], change: (userTask: UserTask) => UserTask) => {
        rows.changeRows(userTaskIds, change);
        changeTheSelectedRows(userTaskIds, change);
      },
    }),
    [rows.changeRows, changeTheSelectedRows],
  );
  const actions = useTaskActions(rowsForTheActions, setToast);
  const { claim: claimThatAsksFirst, dialog: questionBeforeClaim } = useClaimThatAsksFirst(actions.claim);
  const latestClaim = useRef(claimThatAsksFirst);
  latestClaim.current = claimThatAsksFirst;
  const claim = useCallback((userTasks: UserTask[]) => latestClaim.current(userTasks), []);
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
      {(rows.isFirstLoadRunning || !moduleColumns.isReady) && <LinearProgress aria-label={texts('lists.loading')} sx={{ marginBottom: '-4px', zIndex: 3 }} />}
      {/* The rows wait for the columns of the first rows, so the list does not change its columns right after it shows. */}
      <TaskRows
        pageWindow={moduleColumns.isReady ? rows.pageWindow : undefined}
        aria-label={texts(list === 'myTasks' ? 'lists.myTasks' : 'lists.allTasks')}
        columns={columns}
        failedModules={moduleColumns.failedModules}
        head={
          <TableRow>
            {columns.map((column) =>
              isFixed(column) ? (
                <TableCell key={column.name} data-column={column.name} sx={widthOf(column.name)} aria-sort={ariaSortOf(column.name, sorting)}>
                  <ColumnHeading column={column} search={search} sorting={sorting} />
                </TableCell>
              ) : (
                <TableCell key={keyOf(column)} data-column={keyOf(column)} sx={widthOfAModuleColumn(column)}>
                  <ModuleColumnHeading column={column} />
                </TableCell>
              ),
            )}
          </TableRow>
        }
        selection={selection}
        actions={actions}
        claim={claim}
      />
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
