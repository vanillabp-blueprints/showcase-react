import { Box, Checkbox, LinearProgress, TableCell, TableRow, TableSortLabel } from '@mui/material';
import { memo, useCallback, useMemo, useState, type ReactNode } from 'react';
import type { Column } from '@acme/bc-module-kit';
import { textInLanguage, useLanguage, useTexts } from '../i18n/i18n';
import { useModuleHost } from '../modules/moduleHost';
import { ActionToast } from '../tasks/ActionToast';
import { AcknowledgeButton } from './AcknowledgeButton';
import { CandidatesHeading, widthOfTheCandidatesColumn } from './cells/CandidatesCell';
import { CellText } from './cells/CellText';
import { ModuleCell } from './cells/ModuleCell';
import { ColumnResizer, styleOfAColumnWidth, useColumnWidths, type ColumnWidths } from './ColumnResizer';
import { columnsOfTheList, filterPathOf, fixedColumnsShownFor, sortPathOf, type FixedColumn } from './fixedColumns';
import { selectionColumn, type ListKind, type RowOfAList } from './listKind';
import { ListError } from './ListError';
import { ListRow } from './ListGrid';
import { ListSurface } from './ListSurface';
import { useModuleColumns } from './moduleColumns';
import { PrimaryFilter } from './PrimaryFilter';
import { stateOf } from './rowLook';
import { markerOf, type RowMarker } from './rowMarkers';
import { ColumnFilter } from './search/ColumnFilter';
import { FullTextSearch } from './search/FullTextSearch';
import { ResetSearchesTool } from './search/ResetSearchesTool';
import { useListSearch, type ListSearch } from './search/searchState';
import { useListSorting, type ListSorting } from './search/sorting';
import { useSelection, type Selection } from './selection';
import { StatusLine } from './StatusLine';
import { useChosenPrimaryFilter } from './useChosenPrimaryFilter';
import { useListPage } from './useListPage';
import { usePrimaryFilterCounts } from './usePrimaryFilterCounts';
import { useRowsKeptUpToDate } from './useRowsKeptUpToDate';
import { CapNoticeRow } from './window/CapNotice';
import { rowAt, type PageWindow } from './window/pageWindow';
import { PlaceholderRow, VirtualRows } from './window/VirtualRows';
import { useRowsOfTheWindow, useWindowContent } from './window/windowHooks';

// A column of a list: a fixed one of the cockpit, or one a workflow module brings.
type ListColumn<Name extends string, Mode extends string> = FixedColumn<Name, Mode> | Column;

function isFixed<Name extends string, Mode extends string>(column: ListColumn<Name, Mode>): column is FixedColumn<Name, Mode> {
  return 'name' in column;
}

const keyOf = <Name extends string, Mode extends string>(column: ListColumn<Name, Mode>) => (isFixed(column) ? column.name : `module:${column.path}`);

// The checkbox of the selection and the icon of the candidates have a width of their own. A column of
// a module says itself whether the user may resize it.
const canBeResized = <Name extends string, Mode extends string>(column: ListColumn<Name, Mode>) =>
  isFixed(column) ? column.name !== selectionColumn && column.name !== 'candidateUsers' : column.resizeable;

// The width the user gave the column, else the width of its definition. The width of a module
// column is a CSS size, and the empty string takes the rest. A fixed column has no width of its
// own; the candidates have theirs in `lookOfTheColumn`.
function widthOfTheColumn<Name extends string, Mode extends string>(column: ListColumn<Name, Mode>, widths: ColumnWidths): string | number | undefined {
  const widthOfTheUser = canBeResized(column) ? widths.widthOf(column.path) : undefined;
  if (widthOfTheUser !== undefined) return widthOfTheUser;
  return isFixed(column) ? undefined : column.width || undefined;
}

// The icon of the candidates gets a narrow column, padding included.
const lookOfTheColumn = <Name extends string, Mode extends string>(column: ListColumn<Name, Mode>) =>
  isFixed(column) && column.name === 'candidateUsers' ? { width: widthOfTheCandidatesColumn, textAlign: 'center' } : undefined;

// The parts inside the list do not care which modes, fixed columns and actions the kind has. They
// pass them through unchanged, so `any` holds them.
type AnyListKind<Row extends RowOfAList> = ListKind<Row, any, any, any>;

function SelectionCheckbox<Row extends RowOfAList>({ kind, row, selection }: { kind: AnyListKind<Row>; row: Row; selection: Selection<Row> }) {
  const texts = useTexts();
  const { language } = useLanguage();
  const title = textInLanguage(row.title, language) ?? row.id;
  return (
    <Checkbox
      size="small"
      checked={selection.isSelected(row.id)}
      onChange={() => selection.toggle(row)}
      slotProps={{ input: { 'aria-label': texts(kind.selectLabel, { title }) } }}
    />
  );
}

interface OneRowProps<Row extends RowOfAList, Actions> {
  kind: AnyListKind<Row>;
  index: number;
  row: Row;
  marker: RowMarker;
  columns: Array<ListColumn<string, string>>;
  widths: ColumnWidths;
  failedModules: ReadonlySet<string>;
  isSelected: boolean;
  selection: Selection<Row>;
  actions: Actions;
}

// One row of the list. A row draws again only when its data, its selection or its columns change,
// not on every scroll of the list.
const OneRow = memo(
  function OneRow<Row extends RowOfAList, Actions>({ kind, index, row, marker, columns, widths, failedModules, isSelected, selection, actions }: OneRowProps<Row, Actions>) {
    const { Cell } = kind;
    return (
      <ListRow id={row.id} index={index} state={stateOf(row)} marker={marker} isUnread={kind.isUnread(row)} isSelected={isSelected}>
        {columns.map((column) => (
          <TableCell key={keyOf(column)} data-column={keyOf(column)} sx={lookOfTheColumn(column)} style={styleOfAColumnWidth(widthOfTheColumn(column, widths))}>
            {!isFixed(column) ? (
              <ModuleCell column={column} row={row} hasItsModuleFailed={failedModules.has(row.workflowModuleId)} />
            ) : column.name === selectionColumn ? (
              <SelectionCheckbox kind={kind} row={row} selection={selection} />
            ) : (
              <Cell column={column.name} row={row} actions={actions} />
            )}
          </TableCell>
        ))}
      </ListRow>
    );
  },
  (before, after) =>
    before.kind === after.kind &&
    before.row === after.row &&
    before.marker === after.marker &&
    before.index === after.index &&
    before.isSelected === after.isSelected &&
    before.columns === after.columns &&
    before.widths === after.widths &&
    before.failedModules === after.failedModules &&
    before.actions === after.actions,
) as <Row extends RowOfAList, Actions>(props: OneRowProps<Row, Actions>) => ReactNode;

interface RowsProps<Row extends RowOfAList, Actions> {
  kind: AnyListKind<Row>;
  pageWindow?: PageWindow<Row>;
  'aria-label': string;
  columns: Array<ListColumn<string, string>>;
  widths: ColumnWidths;
  failedModules: ReadonlySet<string>;
  head: ReactNode;
  selection: Selection<Row>;
  actions: Actions;
}

// The rows of the list. Only this part draws again when a page comes or goes, not the toolbar, the
// header or the status line.
function Rows<Row extends RowOfAList, Actions>({ kind, pageWindow, 'aria-label': ariaLabel, columns, widths, failedModules, head, selection, actions }: RowsProps<Row, Actions>) {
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
        const row = rowAt(content, index);
        return row ? (
          <OneRow
            key={row.id}
            kind={kind}
            index={index}
            row={row}
            marker={markerOf(row, content.changes)}
            columns={columns}
            widths={widths}
            failedModules={failedModules}
            isSelected={selection.isSelected(row.id)}
            selection={selection}
            actions={actions}
          />
        ) : (
          <PlaceholderRow key={`placeholder-${index}`} index={index} columns={columns.length} />
        );
      }}
    />
  );
}

// The title of a column of a module, in the language of the user.
function useTitleOfAModuleColumn() {
  const { language } = useLanguage();
  return (column: Column) => textInLanguage(column.title, language) ?? column.path;
}

// The content of a header cell. It is never wider than a width the column has, so a column can be
// made narrower than its heading, and the heading is cut with an ellipsis.
function HeadingWithinTheWidth({ children }: { children: ReactNode }) {
  return <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, minWidth: 0, maxWidth: 'var(--column-width, none)' }}>{children}</Box>;
}

interface ColumnHeadingProps {
  column: FixedColumn<string, string>;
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
      sx={{ minWidth: 0 }}
    >
      <CellText text={texts(column.heading)} />
    </TableSortLabel>
  ) : (
    <CellText text={texts(column.heading)} />
  );
  const filterPath = filterPathOf(column, language);
  return (
    <HeadingWithinTheWidth>
      {heading}
      {column.filterable && (
        <ColumnFilter
          heading={texts(column.heading)}
          term={search.termOfColumn[filterPath]}
          filter={(term) => search.filterColumn(filterPath, term)}
        />
      )}
    </HeadingWithinTheWidth>
  );
}

// What a header that sorts says to a screen reader.
function ariaSortOf(column: string, sorting: ListSorting) {
  if (sorting.chosen?.column !== column) {
    return undefined;
  }
  return sorting.chosen.isAscending ? 'ascending' : 'descending';
}

// The sort the list sends for the chosen column. A text per language sorts in the language of the
// user, a person by the field the application builds for sorting.
function useSortOfTheList(fixedColumns: Array<FixedColumn<string, string>>, sorting: ListSorting) {
  const { language } = useLanguage();
  const column = fixedColumns.find(({ name }) => name === sorting.chosen?.column);
  if (!column || !sorting.chosen) {
    return {};
  }
  return { sort: sortPathOf(column, language), sortAscending: sorting.chosen.isAscending };
}

// The words the server suggests for the full-text search of a list. They keep to the filters of
// the columns, but not to the full-text search, which the new search replaces. They send the start
// timestamp of the list, like every further request of the same list.
function useSuggestionsOfTheList<Row extends RowOfAList>(kind: AnyListKind<Row>, columnSearchQueries: ListSearch['columnSearchQueries'], startedAt?: string) {
  const searchesAsText = JSON.stringify(columnSearchQueries);
  return useCallback((query: string) => kind.suggest(query, JSON.parse(searchesAsText), startedAt), [kind, searchesAsText, startedAt]);
}

// The selected rows for the tools. A selected row in the window is taken as the window holds it
// now, for example after the update stream changed it. One that left the window is taken as the
// list showed it last. Only the window is searched, never the whole list.
function useSelectedRows<Row extends RowOfAList>(pageWindow: PageWindow<Row> | undefined, selection: Selection<Row>) {
  const { isSelected, selectedRows } = selection;
  const isSelectedRow = useCallback(({ id }: Row) => isSelected(id), [isSelected]);
  const selectedInTheWindow = useRowsOfTheWindow(pageWindow, isSelectedRow);
  return useMemo(() => {
    const asTheWindowHoldsThem = new Map(selectedInTheWindow.map((row) => [row.id, row]));
    return [...selectedRows.values()].map((row) => asTheWindowHoldsThem.get(row.id) ?? row);
  }, [selectedInTheWindow, selectedRows]);
}

// The one list of the cockpit: the task lists and the case list. It gets the kind of its rows, and
// the kind names only what differs. Paging, the window of loaded rows, the search, the filters, the
// sorting, the toolbar, the selection, the status line and the updates exist once, here.
export function RowList<Row extends RowOfAList, Mode extends string, ColumnName extends string, Actions>({
  kind,
}: {
  kind: ListKind<Row, Mode, ColumnName, Actions>;
}) {
  const texts = useTexts();
  const moduleHost = useModuleHost();
  const [chosenPrimaryFilter, choosePrimaryFilter] = useChosenPrimaryFilter(kind.settings, kind.primaryFilters);
  const primaryFilter = chosenPrimaryFilter ?? kind.primaryFilters.default;
  // Past the choice by the primary filter, the list reads only the name, the path and the rules of a
  // fixed column, so the names and modes of the kind no longer matter.
  const fixedColumns = useMemo(
    () => fixedColumnsShownFor(kind.fixedColumns, primaryFilter) as unknown as Array<FixedColumn<string, string>>,
    [kind, primaryFilter],
  );
  const search = useListSearch();
  const sorting = useListSorting();
  const orderOfTheRows = useSortOfTheList(kind.fixedColumns as unknown as Array<FixedColumn<string, string>>, sorting);
  const [toast, setToast] = useState<string>();
  const closeToast = useCallback(() => setToast(undefined), []);
  const goBackToTheDefaultOrder = useCallback(
    (textOfTheServer: string) => {
      sorting.backToTheDefaultOrder();
      setToast(textOfTheServer);
    },
    [sorting],
  );
  const rows = useListPage(kind, chosenPrimaryFilter, { searchQueries: search.searchQueries, ...orderOfTheRows }, goBackToTheDefaultOrder);
  const suggest = useSuggestionsOfTheList(kind, search.columnSearchQueries, rows.startedAt);
  const { totalElements, failedLoads } = rows;
  const moduleColumns = useModuleColumns(moduleHost, rows.pageWindow, kind.moduleListEntry);
  const columns = useMemo(
    () => columnsOfTheList<ListColumn<string, string>, Column>(fixedColumns, moduleColumns.columns),
    [fixedColumns, moduleColumns.columns],
  );
  const widths = useColumnWidths(
    kind.settings,
    columns.filter(canBeResized).map(({ path }) => path),
  );
  const titleOf = useTitleOfAModuleColumn();
  useRowsKeptUpToDate(kind, rows.pageWindow);
  const selection = useSelection<Row>();
  const selectedRows = useSelectedRows(rows.pageWindow, selection);
  // The rows draw again only when their own data changes. So the actions they get stay the same
  // while pages come and go. An action changes the rows of the window and the kept copies of
  // selected rows outside it.
  const { changeRows: changeTheSelectedRows } = selection;
  const rowsForTheActions = useMemo(
    () => ({
      changeRows: (ids: string[], change: (row: Row) => Row) => {
        rows.changeRows(ids, change);
        changeTheSelectedRows(ids, change);
      },
    }),
    [rows.changeRows, changeTheSelectedRows],
  );
  const { actions, dialogs } = kind.useActions(rowsForTheActions, setToast);
  const { counts, mouseOver } = usePrimaryFilterCounts(kind, primaryFilter, search.searchQueries, totalElements);
  const { Tools } = kind;

  return (
    <ListSurface>
      <Tools
        selectedRows={selectedRows}
        actions={actions}
        searchTools={
          <>
            <ResetSearchesTool search={search} />
            <FullTextSearch searchedText={search.fullText} search={search.searchFullText} suggest={suggest} />
          </>
        }
      />
      {(rows.isFirstLoadRunning || !moduleColumns.isReady) && <LinearProgress aria-label={texts('lists.loading')} sx={{ marginBottom: '-4px', zIndex: 3 }} />}
      {/* The rows wait for the columns of the first rows, so the list does not change its columns right after it shows. */}
      <Rows
        kind={kind}
        pageWindow={moduleColumns.isReady ? rows.pageWindow : undefined}
        aria-label={texts(kind.name)}
        columns={columns}
        widths={widths}
        failedModules={moduleColumns.failedModules}
        head={
          <TableRow>
            {columns.map((column) => (
              <TableCell
                key={keyOf(column)}
                data-column={keyOf(column)}
                sx={lookOfTheColumn(column)}
                style={styleOfAColumnWidth(widthOfTheColumn(column, widths))}
                aria-sort={isFixed(column) ? ariaSortOf(column.name, sorting) : undefined}
              >
                {isFixed(column) ? (
                  <ColumnHeading column={column} search={search} sorting={sorting} />
                ) : (
                  <HeadingWithinTheWidth>
                    <CellText text={titleOf(column)} />
                  </HeadingWithinTheWidth>
                )}
                {canBeResized(column) && (
                  <ColumnResizer
                    heading={isFixed(column) ? texts(column.heading) : titleOf(column)}
                    resize={(width) => widths.resize(column.path, width)}
                  />
                )}
              </TableCell>
            ))}
          </TableRow>
        }
        selection={selection}
        actions={actions}
      />
      <StatusLine
        primaryFilter={
          <PrimaryFilter filters={kind.primaryFilters} chosen={primaryFilter} counts={counts} choose={choosePrimaryFilter} mouseOver={mouseOver} />
        }
        acknowledge={<AcknowledgeButton pageWindow={rows.pageWindow} />}
      />
      <ListError attempt={failedLoads} />
      <ActionToast message={toast} close={closeToast} />
      {dialogs}
    </ListSurface>
  );
}
