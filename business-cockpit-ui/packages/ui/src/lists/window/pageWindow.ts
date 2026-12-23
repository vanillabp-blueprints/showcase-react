import { MAX_LIST_ENTRIES, PAGE_SIZE } from '../listLimits';
import type { ChangeElsewhere } from '../listKind';
import type { ChangesSinceTheStart } from '../rowMarkers';
import { PageRequests } from './pageRequests';
import { ScrollSettle } from './scrollSettle';

// One page as the server answered it.
export interface AnsweredPage<Row> {
  rows: Row[];
  totalElements: number;
  // The moment the server put in for a request without a start timestamp.
  serverTimestamp?: string;
}

// Asks the server for one page. The first request of a list has no start timestamp; every further
// one sends the timestamp of the first answer, so the list does not move under the reader.
export type AskForAPage<Row> = (pageNumber: number, startedAt: string | undefined) => Promise<AnsweredPage<Row>>;

// Asks for the first `size` rows in the second form of the query: a row of `knownIds` comes back as
// a shell with its id, every other row in full.
export type AskForTheTop<Row> = (size: number, knownIds: string[], startedAt: string | undefined) => Promise<AnsweredPage<Row>>;

// A row of the second form that the list knows already carries only its id, and `version` 0.
const isAShell = (row: unknown) => (row as { version?: number }).version === 0;

// Every row of a list has an id. The window reads nothing else of a row.
const idOf = (row: unknown) => (row as { id: string }).id;

export interface PageWindowOptions<Row> {
  askForAPage: AskForAPage<Row>;
  askForTheTop?: AskForTheTop<Row>;
  // The sort and the filters of the list, as text. It is part of the key of each page on its way.
  queryKey: string;
  pageSize?: number;
  maxListEntries?: number;
  // How long the scrolling must pause before a range that left the window loads.
  pauseBeforeLoading?: number;
  // Takes a failed load. It answers true when it handled the failure itself, so the window does not
  // count it, for example a sort the server refused.
  whenALoadFails?: (error: unknown) => boolean;
}

// What the parts around the rows need: the counts, the toolbar and the status line. It changes
// rarely, so these parts do not draw again for every page that comes.
export interface WindowSummary {
  // The real number of entries, as the server counted it.
  totalElements?: number;
  // The number of rows the list has: the total, but at most the limit of the interview.
  length: number;
  isCapped: boolean;
  // The start timestamp of the list, from the first answer.
  startedAt?: string;
  isFirstLoadRunning: boolean;
  // Counts the loads that failed, so the list shows each failure.
  failedLoads: number;
}

// A row the server no longer returns. It stays in the list, marked as removed, but it is no row of
// the server: the pages hold only rows of the server, numbered as the server numbers them. So a page
// loaded later by scrolling lands at its right place, however many removed rows stand above it.
interface RemovedRow<Row> {
  row: Row;
  // The number of rows of the server above it, in the whole list.
  rowsOfTheServerAbove: number;
  // The page of the window it belongs to. It goes when this page leaves the window.
  page: number;
}

// A removed row at the place the list draws it.
export interface DrawnRemovedRow<Row> {
  index: number;
  row: Row;
  rowsOfTheServerAbove: number;
}

// What the rows draw from. It holds the pages of the window only, never a slot per entry of the
// list.
export interface WindowContent<Row> extends WindowSummary {
  pageSize: number;
  // The rows of the server, by the number of their page on the server.
  pages: ReadonlyMap<number, readonly Row[]>;
  // The removed rows, by the index the list draws them at, in their order.
  removedRows: ReadonlyArray<DrawnRemovedRow<Row>>;
  // What the markers of the rows are made of.
  changes: ChangesSinceTheStart;
}

// The row the list draws at `index`: a removed row, or else a row of the server, whose index on
// the server is smaller by the removed rows above it.
export function rowAt<Row>(content: WindowContent<Row>, index: number): Row | undefined {
  let removedAbove = 0;
  for (const removed of content.removedRows) {
    if (removed.index === index) return removed.row;
    if (removed.index > index) break;
    removedAbove += 1;
  }
  const indexOnTheServer = index - removedAbove;
  return content.pages.get(Math.floor(indexOnTheServer / content.pageSize))?.[indexOnTheServer % content.pageSize];
}

// The rows of the window, in the order the list draws them.
export function rowsOf<Row>(content: WindowContent<Row>): Row[] {
  const rows: Row[] = [];
  let nextRemoved = 0;
  const takeTheRemovedRowsAbove = (indexOnTheServer: number) => {
    while (nextRemoved < content.removedRows.length && content.removedRows[nextRemoved].rowsOfTheServerAbove <= indexOnTheServer) {
      rows.push(content.removedRows[nextRemoved].row);
      nextRemoved += 1;
    }
  };
  for (const [pageNumber, rowsOfThePage] of [...content.pages.entries()].sort(([first], [second]) => first - second)) {
    rowsOfThePage.forEach((row, indexInThePage) => {
      takeTheRemovedRowsAbove(pageNumber * content.pageSize + indexInThePage);
      rows.push(row);
    });
  }
  takeTheRemovedRowsAbove(Number.POSITIVE_INFINITY);
  return rows;
}

const defaultPause = 100;

// The pages of a list around its visible area. The list tells the window which rows it draws. The
// window keeps the pages of these rows and one page ahead above and below, and drops every other
// page. So the memory of a list depends on the height of its area, not on the number of entries.
//
// A page to load goes into the queue of `PageRequests`, and the window sends each page once.
export class PageWindow<Row> {
  private readonly askForAPage: AskForAPage<Row>;
  private readonly askForTheTop?: AskForTheTop<Row>;
  private readonly queryKey: string;
  private readonly pageSize: number;
  private readonly maxListEntries: number;
  private readonly whenALoadFails?: (error: unknown) => boolean;

  private pages = new Map<number, readonly Row[]>();
  private wantedPages = new Set<number>();
  private readonly requests = new PageRequests();
  private totalElements?: number;
  private startedAt?: string;
  private isFirstLoadRunning = true;
  private failedLoads = 0;
  private changedByOthers: ReadonlySet<string> = new Set();
  // In the order the list draws them.
  private removedRows: Array<RemovedRow<Row>> = [];
  // The rows named by the update stream since the window last read itself again, each with whether
  // every change of it was the user's own.
  private changedSinceTheLastRead = new Map<string, boolean>();
  // A `RELOAD` of the update stream came: every row of the window is read again in full.
  private isAReloadWanted = false;
  // The user acknowledged the changes: the window starts again with a new start timestamp.
  private isAnAcknowledgeWanted = false;
  // Only one read of the window runs at a time. What comes meanwhile goes into the next read.
  private isReadingAgain = false;
  private readonly scrollSettle: ScrollSettle;
  // Answers to requests of an earlier opening are thrown away.
  private opening = 0;

  private readonly listeners = new Set<() => void>();
  private content: WindowContent<Row>;
  private summary: WindowSummary;

  constructor(options: PageWindowOptions<Row>) {
    this.askForAPage = options.askForAPage;
    this.askForTheTop = options.askForTheTop;
    this.queryKey = options.queryKey;
    this.pageSize = options.pageSize ?? PAGE_SIZE;
    this.maxListEntries = options.maxListEntries ?? MAX_LIST_ENTRIES;
    this.scrollSettle = new ScrollSettle(options.pauseBeforeLoading ?? defaultPause);
    this.whenALoadFails = options.whenALoadFails;
    this.content = this.contentNow();
    this.summary = summaryOf(this.content);
  }

  // For React's `useSyncExternalStore`.
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getContent = () => this.content;

  getSummary = () => this.summary;

  // Starts the list from the top: the first page loads at once.
  open() {
    this.close();
    this.isFirstLoadRunning = true;
    this.wantedPages = new Set([0]);
    this.askFor([0]);
    this.publish();
  }

  // Frees the rows of the list and forgets every request still on its way.
  close() {
    this.opening += 1;
    this.scrollSettle.cancel();
    this.pages = new Map();
    this.wantedPages = new Set();
    this.requests.forgetAll();
    this.totalElements = undefined;
    this.startedAt = undefined;
    this.isFirstLoadRunning = false;
    this.forgetTheChanges();
    this.publish();
  }

  // Rows changed elsewhere, as the update stream named them: the window reads its rows again. A
  // change that was not the user's own marks the row as changed.
  readAgain(changes: ChangeElsewhere[]) {
    for (const { id, isOwn } of changes) {
      this.changedSinceTheLastRead.set(id, (this.changedSinceTheLastRead.get(id) ?? true) && isOwn);
    }
    this.readAgainWhenNoReadRuns();
  }

  // A `RELOAD` of the update stream: the window reads all its rows again, with the same start
  // timestamp, filters and sort. So the markers and the ended rows stay.
  reload() {
    this.isAReloadWanted = true;
    this.readAgainWhenNoReadRuns();
  }

  // The user acknowledges the changes: the window reads its pages again with a new start timestamp.
  // That drops the markers, the removed rows, and the ended rows a list of open rows still showed.
  // While another read runs, it waits for that read.
  acknowledge() {
    this.isAnAcknowledgeWanted = true;
    if (!this.isReadingAgain) {
      void this.readAgainWithANewTimestamp();
    }
  }

  // The list drew the rows from `firstRow` to `lastRow`, after a scroll or a change of its height.
  // The removed rows above are no rows of the server, so they do not count for its pages.
  drawnRangeChanged(firstDrawnRow: number, lastDrawnRow: number) {
    const firstRow = this.indexOnTheServer(Math.max(0, firstDrawnRow));
    const lastRow = this.indexOnTheServer(Math.max(firstDrawnRow, lastDrawnRow));
    const firstDrawnPage = Math.floor(firstRow / this.pageSize);
    const lastDrawnPage = Math.min(Math.floor(Math.max(firstRow, lastRow) / this.pageSize), this.lastPage());
    const drawnPages = numbersFrom(firstDrawnPage, lastDrawnPage);
    // A range next to the window, as after a turn of the mouse wheel, loads at once, so no
    // placeholder shows. A range far from the window, as after a jump or during a drag of the scroll
    // bar, waits until the scrolling pauses. Then only the pages where it stopped load.
    const isNextToTheWindow = drawnPages.some((pageNumber) => this.isInTheWindowOrOnItsWay(pageNumber));
    const pagesAhead = [firstDrawnPage - 1, lastDrawnPage + 1].filter((pageNumber) => pageNumber >= 0 && pageNumber <= this.lastPage());
    const wanted = [...drawnPages, ...pagesAhead];
    this.wantedPages = new Set(wanted);
    this.dropThePagesNotWanted();
    if (isNextToTheWindow) {
      this.scrollSettle.cancel();
      this.askFor(wanted);
      return;
    }
    this.scrollSettle.restart(() => this.askFor([...this.wantedPages]));
  }

  // Draws a change into the rows of the window, for example the effect of the user's own action.
  changeRows(isChanged: (row: Row) => boolean, change: (row: Row) => Row) {
    let anyChanged = false;
    const pages = new Map<number, readonly Row[]>();
    for (const [pageNumber, rows] of this.pages) {
      const hasAChange = rows.some(isChanged);
      anyChanged ||= hasAChange;
      pages.set(pageNumber, hasAChange ? rows.map((row) => (isChanged(row) ? change(row) : row)) : rows);
    }
    this.removedRows = this.removedRows.map((removed) => {
      if (!isChanged(removed.row)) return removed;
      anyChanged = true;
      return { ...removed, row: change(removed.row) };
    });
    if (anyChanged) {
      this.pages = pages;
      this.publish();
    }
  }

  private async readAgainWithANewTimestamp() {
    this.isAnAcknowledgeWanted = false;
    const pageNumbers = this.pageNumbersOfTheWindow();
    if (pageNumbers.length === 0) {
      return;
    }
    this.isReadingAgain = true;
    const opening = this.opening;
    try {
      const first = await this.askForAPage(pageNumbers[0], undefined);
      const others = await Promise.all(pageNumbers.slice(1).map((pageNumber) => this.askForAPage(pageNumber, first.serverTimestamp)));
      if (opening !== this.opening) {
        return;
      }
      this.changedByOthers = new Set();
      this.removedRows = [];
      this.startedAt = first.serverTimestamp;
      const answers = [first, ...others];
      this.totalElements = answers[answers.length - 1].totalElements;
      const pages = new Map<number, readonly Row[]>();
      pageNumbers.forEach((pageNumber, index) => {
        const rows = this.rowsBelowTheLimit(pageNumber, answers[index].rows);
        if (rows.length > 0) pages.set(pageNumber, rows);
      });
      this.pages = pages;
      this.publish();
    } catch (error) {
      if (opening === this.opening) {
        console.warn('The list could not be loaded again with a new start timestamp.', error);
      }
    } finally {
      this.whenTheReadIsOver(opening);
    }
  }

  private forgetTheChanges() {
    this.changedByOthers = new Set();
    this.removedRows = [];
    this.changedSinceTheLastRead = new Map();
    this.isAReloadWanted = false;
    this.isAnAcknowledgeWanted = false;
    this.isReadingAgain = false;
  }

  private readAgainWhenNoReadRuns() {
    if (!this.isReadingAgain && this.startedAt !== undefined) {
      void this.readTheWindowAgain();
    }
  }

  private whenTheReadIsOver(opening: number) {
    if (opening !== this.opening) {
      return;
    }
    this.isReadingAgain = false;
    if (this.isAnAcknowledgeWanted) {
      void this.readAgainWithANewTimestamp();
    } else if (this.changedSinceTheLastRead.size > 0 || this.isAReloadWanted) {
      void this.readTheWindowAgain();
    }
  }

  private pageNumbersOfTheWindow() {
    return [...this.pages.keys()].sort((first, second) => first - second);
  }

  // Reads the rows of the window again, and only these. A window at the top of the list asks with the
  // second form for as many rows as it holds, plus one page, and leaves out the ids of the changed
  // rows, so exactly these come in full. A window further down, and every window after a `RELOAD`,
  // reads its pages again. The order of the answer counts: a new row stands where the sort puts it.
  // A row the server no longer returns stays in place and is marked as removed.
  private async readTheWindowAgain() {
    const changed = this.changedSinceTheLastRead;
    const isAReload = this.isAReloadWanted;
    this.changedSinceTheLastRead = new Map();
    this.isAReloadWanted = false;
    const pageNumbers = this.pageNumbersOfTheWindow();
    if (pageNumbers.length === 0) {
      return;
    }
    this.isReadingAgain = true;
    const opening = this.opening;
    const rowsBefore = rowsOf(this.content);
    try {
      const { rows, totalElements } = await this.askForTheRowsOfTheWindow(pageNumbers, rowsBefore, changed, isAReload);
      if (opening !== this.opening) {
        return;
      }
      const othersChanged = [...changed].filter(([, isOwn]) => !isOwn).map(([id]) => id);
      if (othersChanged.length > 0) {
        this.changedByOthers = new Set([...this.changedByOthers, ...othersChanged]);
      }
      this.totalElements = totalElements;
      this.takeTheRowsReadAgain(pageNumbers[0], pageNumbers.length, rows, rowsBefore);
    } catch (error) {
      if (opening === this.opening) {
        console.warn('The rows of a list could not be read again after a change.', error);
      }
    } finally {
      this.whenTheReadIsOver(opening);
    }
  }

  private async askForTheRowsOfTheWindow(pageNumbers: number[], rowsBefore: Row[], changed: ReadonlyMap<string, boolean>, isAReload: boolean) {
    if (pageNumbers[0] === 0 && this.askForTheTop && !isAReload) {
      const rowsOfTheServer = rowsBefore.filter((row) => !this.isRemoved(idOf(row)));
      const knownIds = rowsOfTheServer.map(idOf).filter((id) => !changed.has(id));
      const answer = await this.askForTheTop(rowsOfTheServer.length + this.pageSize, knownIds, this.startedAt);
      const knownRows = new Map(rowsBefore.map((row) => [idOf(row), row]));
      return { rows: answer.rows.map((row) => (isAShell(row) ? (knownRows.get(idOf(row)) ?? row) : row)), totalElements: answer.totalElements };
    }
    const answers = await Promise.all(pageNumbers.map((pageNumber) => this.askForAPage(pageNumber, this.startedAt)));
    return { rows: answers.flatMap((answer) => answer.rows), totalElements: answers[answers.length - 1].totalElements };
  }

  // Puts the rows read again into the pages of the window, from its first page on. A row of the
  // window the answer no longer holds stays behind the row that stood before it, as a removed row.
  private takeTheRowsReadAgain(firstPage: number, numberOfPages: number, rowsOfTheServer: Row[], rowsBefore: Row[]) {
    const firstIndex = firstPage * this.pageSize;
    const indexInTheAnswer = new Map(rowsOfTheServer.map((row, index) => [idOf(row), index]));
    const removedRows: Array<RemovedRow<Row>> = [];
    rowsBefore.forEach((row, index) => {
      if (indexInTheAnswer.has(idOf(row))) return;
      const rowBefore = rowsBefore
        .slice(0, index)
        .reverse()
        .find((earlier) => indexInTheAnswer.has(idOf(earlier)));
      const indexOfTheRowBefore = rowBefore === undefined ? undefined : firstIndex + indexInTheAnswer.get(idOf(rowBefore))!;
      removedRows.push({
        row,
        rowsOfTheServerAbove: indexOfTheRowBefore === undefined ? firstIndex : indexOfTheRowBefore + 1,
        page: indexOfTheRowBefore === undefined ? firstPage : Math.floor(indexOfTheRowBefore / this.pageSize),
      });
    });
    // New rows may fill more pages than the window had. Every full page stays, and the window wants
    // it. A part of a page stays only at the end of the list; elsewhere its page loads in full when
    // the user scrolls to it.
    const reachesTheEnd = firstIndex + rowsOfTheServer.length >= Math.min(this.totalElements ?? 0, this.maxListEntries);
    const pages = new Map<number, readonly Row[]>();
    for (let page = 0; page * this.pageSize < rowsOfTheServer.length; page += 1) {
      const rowsOfThePage = rowsOfTheServer.slice(page * this.pageSize, (page + 1) * this.pageSize);
      if (page < numberOfPages || rowsOfThePage.length === this.pageSize || reachesTheEnd) {
        pages.set(firstPage + page, this.rowsBelowTheLimit(firstPage + page, rowsOfThePage));
        this.wantedPages.add(firstPage + page);
      }
    }
    this.pages = pages;
    // A stable sort keeps removed rows with the same place in the order they had.
    this.removedRows = removedRows.filter(({ page }) => pages.has(page)).sort((first, second) => first.rowsOfTheServerAbove - second.rowsOfTheServerAbove);
    this.publish();
  }

  private isRemoved(id: string) {
    return this.removedRows.some(({ row }) => idOf(row) === id);
  }

  // The index on the server of the row the list draws at `index`. A removed row there counts as
  // the row of the server after it.
  private indexOnTheServer(index: number) {
    let removedAbove = 0;
    this.removedRows.forEach(({ rowsOfTheServerAbove }, order) => {
      if (rowsOfTheServerAbove + order < index) removedAbove += 1;
    });
    return index - removedAbove;
  }

  private lastPage() {
    if (this.totalElements === undefined) {
      return 0;
    }
    const length = this.numberOfRowsOfTheServer();
    return length === 0 ? 0 : Math.floor((length - 1) / this.pageSize);
  }

  private numberOfRowsOfTheServer() {
    return Math.min(this.totalElements ?? 0, this.maxListEntries);
  }

  private keyOf(pageNumber: number) {
    return JSON.stringify([pageNumber, this.pageSize, this.queryKey, this.startedAt]);
  }

  private isInTheWindowOrOnItsWay(pageNumber: number) {
    return this.pages.has(pageNumber) || this.requests.isOnItsWay(this.keyOf(pageNumber));
  }

  private dropThePagesNotWanted() {
    const dropped = [...this.pages.keys()].filter((pageNumber) => !this.wantedPages.has(pageNumber));
    if (dropped.length === 0) {
      return;
    }
    const pages = new Map(this.pages);
    dropped.forEach((pageNumber) => pages.delete(pageNumber));
    this.pages = pages;
    // A removed row goes when its page leaves the window.
    this.removedRows = this.removedRows.filter(({ page }) => pages.has(page));
    this.publish();
  }

  private askFor(pageNumbers: number[]) {
    this.requests.add(pageNumbers);
    this.askForTheQueuedPages();
  }

  // Sends the queued pages that are still wanted, each one once. Until the first answer has brought
  // the start timestamp, only one request is on its way.
  private askForTheQueuedPages() {
    while (this.requests.hasQueued()) {
      if (this.startedAt === undefined && this.requests.numberOnTheirWay() > 0) {
        return;
      }
      const pageNumber = this.requests.takeTheNext()!;
      if (this.wantedPages.has(pageNumber) && !this.isInTheWindowOrOnItsWay(pageNumber)) {
        this.ask(pageNumber);
      }
    }
  }

  private ask(pageNumber: number) {
    const key = this.keyOf(pageNumber);
    const opening = this.opening;
    this.requests.sent(key);
    this.askForAPage(pageNumber, this.startedAt).then(
      (answer) => {
        if (opening !== this.opening) {
          return;
        }
        this.requests.answered(key);
        this.takeThePage(pageNumber, answer);
      },
      (error: unknown) => {
        if (opening !== this.opening) {
          return;
        }
        this.requests.answered(key);
        if (!this.whenALoadFails?.(error)) {
          console.warn(`Page ${pageNumber} of a list could not be loaded.`, error);
          this.failedLoads += 1;
        }
        this.isFirstLoadRunning = false;
        this.publish();
        this.askForTheQueuedPages();
      },
    );
  }

  // The page that crosses the limit of the list is cut at the limit.
  private rowsBelowTheLimit(pageNumber: number, rows: readonly Row[]) {
    return rows.slice(0, Math.max(0, this.maxListEntries - pageNumber * this.pageSize));
  }

  // Keeps a page that is still wanted. The answer starts no other request; only pages that waited
  // for the start timestamp go out now. A row of the page that the window kept as removed was not
  // removed after all, only moved by a change of its sorted value. So it shows at its new place.
  private takeThePage(pageNumber: number, answer: AnsweredPage<Row>) {
    this.startedAt ??= answer.serverTimestamp;
    this.totalElements = answer.totalElements;
    this.isFirstLoadRunning = false;
    if (this.wantedPages.has(pageNumber)) {
      const pages = new Map(this.pages);
      const rows = this.rowsBelowTheLimit(pageNumber, answer.rows);
      pages.set(pageNumber, rows);
      this.pages = pages;
      const idsOfThePage = new Set(rows.map(idOf));
      this.removedRows = this.removedRows.filter(({ row }) => !idsOfThePage.has(idOf(row)));
    }
    this.publish();
    this.askForTheQueuedPages();
  }

  private contentNow(): WindowContent<Row> {
    const removedRows = this.removedRows.map(({ row, rowsOfTheServerAbove }, order) => ({ row, rowsOfTheServerAbove, index: rowsOfTheServerAbove + order }));
    return {
      pageSize: this.pageSize,
      pages: this.pages,
      removedRows,
      totalElements: this.totalElements,
      // The removed rows stay in the list, so they count as rows as well.
      length: this.numberOfRowsOfTheServer() + removedRows.length,
      isCapped: (this.totalElements ?? 0) > this.maxListEntries,
      startedAt: this.startedAt,
      isFirstLoadRunning: this.isFirstLoadRunning,
      failedLoads: this.failedLoads,
      changes: { startedAt: this.startedAt, changedByOthers: this.changedByOthers, removed: new Set(removedRows.map(({ row }) => idOf(row))) },
    };
  }

  private publish() {
    this.content = this.contentNow();
    const summary = summaryOf(this.content);
    if (Object.entries(summary).some(([field, value]) => this.summary[field as keyof WindowSummary] !== value)) {
      this.summary = summary;
    }
    this.listeners.forEach((listener) => listener());
  }
}

function summaryOf({ totalElements, length, isCapped, startedAt, isFirstLoadRunning, failedLoads }: WindowSummary): WindowSummary {
  return { totalElements, length, isCapped, startedAt, isFirstLoadRunning, failedLoads };
}

function numbersFrom(first: number, last: number) {
  return Array.from({ length: Math.max(0, last - first + 1) }, (_, index) => first + index);
}
