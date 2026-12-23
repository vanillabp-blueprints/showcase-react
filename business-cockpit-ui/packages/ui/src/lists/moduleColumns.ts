// The columns the workflow modules bring for the rows of a list. A module exports one function for
// its list part, which takes one row and returns the columns of this row. The columns of a list are
// the union over the rows in the window of loaded rows, so they grow as pages load and shrink as far
// pages are dropped.
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import type { ModuleHost } from '@acme/bc-module-host';
import type { Column } from '@acme/bc-module-kit';
import { isThePageLeaving } from '../shell/pageIsLeaving';
import { PAGE_SIZE } from './listLimits';
import { rowsOf, type PageWindow, type WindowContent } from './window/pageWindow';

interface RowOfAModule {
  workflowModuleId: string;
}

export interface ModuleColumns {
  /** Merged by path. Title and fields come from the first row in the window that has the column. */
  columns: Column[];
  /** The modules whose list part did not load. Their rows show a note in the columns of the modules. */
  failedModules: ReadonlySet<string>;
  /**
   * False until the columns of the first rows are known. The list waits for them, so it does not
   * first show the fixed columns alone and then jump.
   */
  isReady: boolean;
}

/** Merges the columns of the rows by path, in the order of the rows. The first row with a path wins. */
export function mergeByPath(columnsOfEachRow: Array<Column[] | undefined>): Column[] {
  const byPath = new Map<string, Column>();
  for (const columns of columnsOfEachRow) {
    for (const column of columns ?? []) {
      if (!byPath.has(column.path)) byPath.set(column.path, column);
    }
  }
  return [...byPath.values()];
}

const noColumns: ModuleColumns = { columns: [], failedModules: new Set(), isReady: false };

function areTheSameColumns(first: Column[], second: Column[]) {
  return first.length === second.length && first.every((column, index) => column === second[index]);
}

/**
 * Follows the window of one list. It asks the list part of each module once per row, and tells its
 * listeners only when the merged columns change, so the list does not draw again for every page.
 */
class ColumnsOfTheWindow<Row extends RowOfAModule> {
  private readonly columnsOfRow = new WeakMap<Row, Column[] | undefined>();
  private readonly askedRows = new WeakSet<Row>();
  private readonly failedModules = new Set<string>();
  private readonly listeners = new Set<() => void>();
  private state: ModuleColumns = noColumns;
  private stopFollowing?: () => void;

  constructor(
    private readonly pageWindow: PageWindow<Row>,
    private readonly askTheModule: (row: Row) => Promise<unknown>,
  ) {}

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getState = () => this.state;

  follow() {
    this.stopFollowing = this.pageWindow.subscribe(() => this.takeTheContent(this.pageWindow.getContent()));
    this.takeTheContent(this.pageWindow.getContent());
  }

  stop() {
    this.stopFollowing?.();
  }

  private takeTheContent(content: WindowContent<Row>) {
    const rows = rowsOf(content);
    for (const row of rows) {
      if (!this.askedRows.has(row) && !this.failedModules.has(row.workflowModuleId)) {
        this.askedRows.add(row);
        this.askTheModule(row).then(
          (answer) => {
            this.columnsOfRow.set(row, Array.isArray(answer) ? (answer as Column[]) : undefined);
            this.takeTheContent(this.pageWindow.getContent());
          },
          (error: unknown) => {
            // A page that the browser leaves stops its requests, which is no fault of the module.
            if (!this.failedModules.has(row.workflowModuleId) && !isThePageLeaving()) {
              console.error(`The columns of the workflow module ${row.workflowModuleId} could not be loaded.`, error);
              this.failedModules.add(row.workflowModuleId);
            }
            this.takeTheContent(this.pageWindow.getContent());
          },
        );
      }
    }
    this.publish(content, rows);
  }

  private hasItsAnswer(row: Row) {
    return this.columnsOfRow.has(row) || this.failedModules.has(row.workflowModuleId);
  }

  private publish(content: WindowContent<Row>, rows: Row[]) {
    // The first rows, about one screen, give the starting columns.
    const firstRows = content.pages.get(0)?.slice(0, PAGE_SIZE);
    const areTheFirstRowsKnown = firstRows !== undefined ? firstRows.every((row) => this.hasItsAnswer(row)) : !content.isFirstLoadRunning;
    const isReady = this.state.isReady || areTheFirstRowsKnown;
    if (!isReady) return;
    const answered = mergeByPath(rows.filter((row) => this.columnsOfRow.has(row)).map((row) => this.columnsOfRow.get(row)));
    // A live update reads the rows of the window again, as new objects, and their modules answer a
    // moment later. Until then the list keeps its columns. Otherwise every column of a module would
    // leave the list and come back, and the cells would be drawn anew.
    const isARowWaitingForItsAnswer = rows.some((row) => !this.hasItsAnswer(row));
    const merged = isARowWaitingForItsAnswer ? mergeByPath([answered, this.state.columns]) : answered;
    const columns = areTheSameColumns(merged, this.state.columns) ? this.state.columns : merged;
    const failedModules = this.failedModules.size === this.state.failedModules.size ? this.state.failedModules : new Set(this.failedModules);
    if (columns === this.state.columns && failedModules === this.state.failedModules && isReady === this.state.isReady) return;
    this.state = { columns, failedModules, isReady };
    this.listeners.forEach((listener) => listener());
  }
}

function subscribeToNothing() {
  return () => {};
}

/**
 * The columns of the modules for the rows in the window. `listEntry` is the data entry of the list
 * part, `UserTaskList` or `WorkflowList`.
 */
export function useModuleColumns<Row extends RowOfAModule>(
  moduleHost: ModuleHost,
  pageWindow: PageWindow<Row> | undefined,
  listEntry: string,
): ModuleColumns {
  const columnsOfTheWindow = useMemo(
    () => pageWindow && new ColumnsOfTheWindow(pageWindow, (row: Row) => moduleHost.ask(row.workflowModuleId, listEntry, [row])),
    [moduleHost, pageWindow, listEntry],
  );
  useEffect(() => {
    columnsOfTheWindow?.follow();
    return () => columnsOfTheWindow?.stop();
  }, [columnsOfTheWindow]);
  return useSyncExternalStore(columnsOfTheWindow?.subscribe ?? subscribeToNothing, columnsOfTheWindow?.getState ?? (() => noColumns));
}
