import type { ComponentType, ReactNode } from 'react';
import type { EndReason, SearchQuery } from '../api/generated/official-gui-api';
import type { TextKey } from '../i18n/i18n';
import type { ListOfSettings } from '../settings/settingKeys';
import type { NameOfAnEvent } from '../updates/updateStream';
import type { FixedColumn } from './fixedColumns';

// What every row of a list has, a user task as well as a case.
export interface RowOfAList {
  id: string;
  title: Record<string, string>;
  workflowModuleId: string;
  createdAt: string;
  endedAt?: string;
  endReason?: EndReason;
  suspendedAt?: string;
}

// One page as the server answers it, whatever the kind of its rows.
export interface PageOfAList<Row> {
  rows: Row[];
  totalElements: number;
  serverTimestamp: string;
}

// The request for one page. User tasks and cases take the same fields, only their modes differ.
export interface ListPageRequest<Mode extends string> {
  pageNumber: number;
  pageSize: number;
  mode: Mode;
  searchQueries?: SearchQuery[];
  sort?: string;
  sortAscending?: boolean;
}

// The request of the second form of the query. It has the filters and the sort of the pages, and
// in place of a page the number of rows and the ids the list knows already.
export interface ListTopRequest<Mode extends string> extends Omit<ListPageRequest<Mode>, 'pageNumber' | 'pageSize'> {
  size: number;
  knownIds: string[];
}

// A row that changed elsewhere, and whether the change was the user's own. That comes from the event
// of the update stream, never from the row read again.
export interface ChangeElsewhere {
  id: string;
  isOwn: boolean;
}

export interface CountFilter<Mode extends string> {
  key: string;
  mode: Mode;
  searchQueries?: SearchQuery[];
}

// The primary filters a list offers, in their order, and the one it starts with.
export interface PrimaryFilters<Mode extends string> {
  offered: Mode[];
  default: Mode;
  labelOf: Partial<Record<Mode, TextKey>>;
  // The name of the group of buttons, for a screen reader.
  title: TextKey;
  // A filter whose count grows without end and is rarely needed. Its count is asked only while the
  // mouse is over its button.
  countedOnMouseOver?: Mode;
}

// What the actions need of the list: a way to draw the effect into the rows.
export interface RowsOfTheList<Row> {
  changeRows: (ids: string[], change: (row: Row) => Row) => void;
}

// The name of the fixed column that holds the checkbox of the selection.
export const selectionColumn = 'id';

// The kind of the rows of a list: user tasks or cases. One list component draws both kinds. The
// kind names only what differs between them: the endpoints of the GUI API, the fixed columns, the
// primary filters, the actions of a row and the updates. Everything else exists once.
export interface ListKind<Row extends RowOfAList, Mode extends string, ColumnName extends string, Actions> {
  // The name under which the list keeps its settings.
  settings: ListOfSettings;
  // The name of the table, for a screen reader.
  name: TextKey;
  primaryFilters: PrimaryFilters<Mode>;
  // Every fixed column, in the order of the interview. Some show only for some primary filters.
  fixedColumns: Array<FixedColumn<ColumnName, Mode>>;
  // The data entry of the list part of a workflow module, `UserTaskList` or `WorkflowList`.
  moduleListEntry: string;
  // The label of the checkbox that selects a row.
  selectLabel: TextKey;
  askForAPage: (request: ListPageRequest<Mode>, initialTimestamp: string | undefined) => Promise<PageOfAList<Row>>;
  count: (filters: Array<CountFilter<Mode>>) => Promise<Array<{ key: string; count: number }>>;
  // The words the server suggests for the full-text search.
  suggest: (query: string, searchQueries: SearchQuery[], startedAt: string | undefined) => Promise<string[]>;
  // Only a user task can be unread. A case has no read marker.
  isUnread: (row: Row) => boolean;
  // Asks for the first rows of the list in the second form of the query (`PUT`): rows of `knownIds`
  // come back as a shell, every other row in full. Without it, the list reads its pages again.
  askForTheTop?: (request: ListTopRequest<Mode>, initialTimestamp: string | undefined) => Promise<PageOfAList<Row>>;
  // The name of the events of the update stream for this kind.
  updates: NameOfAnEvent;
  // Calls back with the id of each row the user changed in another tab of the browser, and returns
  // how to stop. Such a change is read at once, without waiting for the update stream.
  listenToOtherTabs?: (changed: (id: string) => void) => () => void;
  // The actions on the rows. `dialogs` are the questions the actions may ask.
  useActions: (rows: RowsOfTheList<Row>, tellTheUser: (text: string) => void) => { actions: Actions; dialogs?: ReactNode };
  // The content of a fixed cell, apart from the checkbox of the selection.
  Cell: ComponentType<{ column: ColumnName; row: Row; actions: Actions }>;
  // The tools of the toolbar that act on the selected rows. The tools of the search follow them.
  Tools: ComponentType<{ selectedRows: Row[]; actions: Actions; searchTools: ReactNode }>;
}
