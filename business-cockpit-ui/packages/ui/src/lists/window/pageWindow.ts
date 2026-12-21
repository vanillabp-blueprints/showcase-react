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

// What the rows draw from. It holds the pages of the window only, never a slot per entry of the
// list.
export interface WindowContent<Row> extends WindowSummary {
  pages: ReadonlyMap<number, readonly Row[]>;
  // What the markers of the rows are made of.
  changes: ChangesSinceTheStart;
}

export function rowAt<Row>(content: WindowContent<Row>, index: number, pageSize = PAGE_SIZE): Row | undefined {
  return content.pages.get(Math.floor(index / pageSize))?.[index % pageSize];
}

// The rows of the window, in their order.
export function rowsOf<Row>(content: WindowContent<Row>): Row[] {
  return [...content.pages.entries()].sort(([first], [second]) => first - second).flatMap(([, rows]) => rows);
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
  private removed: ReadonlySet<string> = new Set();
  // The rows named by the update stream since the window last read itself again, each with whether
  // every change of it was the user's own.
  private changedSinceTheLastRead = new Map<string, boolean>();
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

  // Tells whether a row is in the window, for example to read it again after a change.
  holds(isTheRow: (row: Row) => boolean) {
    return [...this.pages.values()].some((rows) => rows.some(isTheRow));
  }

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
    this.changedByOthers = new Set();
    this.removed = new Set();
    this.changedSinceTheLastRead = new Map();
    this.isReadingAgain = false;
    this.publish();
  }

  // Rows changed elsewhere, as the update stream named them: the window reads its rows again. A
  // change that was not the user's own marks the row as changed. Changes that come while the window
  // reads go into the next read.
  readAgain(changes: ChangeElsewhere[]) {
    for (const { id, isOwn } of changes) {
      this.changedSinceTheLastRead.set(id, (this.changedSinceTheLastRead.get(id) ?? true) && isOwn);
    }
    if (!this.isReadingAgain && this.startedAt !== undefined) {
      void this.readTheWindowAgain();
    }
  }

  // The list drew the rows from `firstRow` to `lastRow`, after a scroll or a change of its height.
  drawnRangeChanged(firstRow: number, lastRow: number) {
    const firstDrawnPage = Math.floor(Math.max(0, firstRow) / this.pageSize);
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
    if (anyChanged) {
      this.pages = pages;
      this.publish();
    }
  }

  // Reads the rows of the window again, and only these. A window at the top of the list asks with the
  // second form for as many rows as it holds, plus one page, and leaves out the ids of the changed
  // rows, so exactly these come in full. A window further down reads its pages again. The order of
  // the answer counts: a new row stands where the sort puts it. A row the server no longer returns
  // stays in place and is marked as removed.
  private async readTheWindowAgain() {
    const changed = this.changedSinceTheLastRead;
    this.changedSinceTheLastRead = new Map();
    const pageNumbers = [...this.pages.keys()].sort((first, second) => first - second);
    if (pageNumbers.length === 0) {
      return;
    }
    this.isReadingAgain = true;
    const opening = this.opening;
    const rowsBefore = pageNumbers.flatMap((pageNumber) => this.pages.get(pageNumber)!);
    try {
      const { rows, totalElements } = await this.askForTheRowsOfTheWindow(pageNumbers, rowsBefore, changed);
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
      if (opening === this.opening) {
        this.isReadingAgain = false;
        if (this.changedSinceTheLastRead.size > 0) {
          void this.readTheWindowAgain();
        }
      }
    }
  }

  private async askForTheRowsOfTheWindow(pageNumbers: number[], rowsBefore: Row[], changed: ReadonlyMap<string, boolean>) {
    if (pageNumbers[0] === 0 && this.askForTheTop) {
      const rowsOfTheServer = rowsBefore.filter((row) => !this.removed.has(idOf(row)));
      const knownIds = rowsOfTheServer.map(idOf).filter((id) => !changed.has(id));
      const answer = await this.askForTheTop(rowsOfTheServer.length + this.pageSize, knownIds, this.startedAt);
      const knownRows = new Map(rowsBefore.map((row) => [idOf(row), row]));
      return { rows: answer.rows.map((row) => (isAShell(row) ? (knownRows.get(idOf(row)) ?? row) : row)), totalElements: answer.totalElements };
    }
    const answers = await Promise.all(pageNumbers.map((pageNumber) => this.askForAPage(pageNumber, this.startedAt)));
    return { rows: answers.flatMap((answer) => answer.rows), totalElements: answers[answers.length - 1].totalElements };
  }

  // Puts the rows read again into the pages of the window, from its first page on. A row of the
  // window the answer no longer holds keeps its place behind the row that stood before it.
  private takeTheRowsReadAgain(firstPage: number, numberOfPages: number, rowsOfTheServer: Row[], rowsBefore: Row[]) {
    const returned = new Set(rowsOfTheServer.map(idOf));
    const rows = [...rowsOfTheServer];
    const removedNow: string[] = [];
    rowsBefore.forEach((row, index) => {
      if (returned.has(idOf(row))) return;
      removedNow.push(idOf(row));
      const idsNow = rows.map(idOf);
      const idBefore = rowsBefore.slice(0, index).map(idOf).reverse().find((id) => idsNow.includes(id));
      rows.splice(idBefore === undefined ? 0 : idsNow.indexOf(idBefore) + 1, 0, row);
    });
    if (removedNow.some((id) => !this.removed.has(id))) {
      this.removed = new Set([...this.removed, ...removedNow]);
    }
    // New rows and kept rows may fill more pages than the window had. Every full page stays, and the
    // window wants it. A part of a page stays only at the end of the list; elsewhere its page loads
    // in full when the user scrolls to it.
    const reachesTheEnd = firstPage * this.pageSize + rows.length >= this.numberOfRows();
    const pages = new Map<number, readonly Row[]>();
    for (let page = 0; page * this.pageSize < rows.length; page += 1) {
      const rowsOfThePage = rows.slice(page * this.pageSize, (page + 1) * this.pageSize);
      if (page < numberOfPages || rowsOfThePage.length === this.pageSize || reachesTheEnd) {
        pages.set(firstPage + page, rowsOfThePage);
        this.wantedPages.add(firstPage + page);
      }
    }
    this.pages = pages;
    this.publish();
  }

  private lastPage() {
    if (this.totalElements === undefined) {
      return 0;
    }
    const length = this.numberOfRows();
    return length === 0 ? 0 : Math.floor((length - 1) / this.pageSize);
  }

  // The rows marked as removed stay in the list, so they count as well.
  private numberOfRows() {
    return Math.min(this.totalElements ?? 0, this.maxListEntries) + this.removed.size;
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
    // A row marked as removed goes when its page leaves the window.
    const removedInTheWindow = [...this.removed].filter((id) => this.holds((row) => idOf(row) === id));
    if (removedInTheWindow.length < this.removed.size) {
      this.removed = new Set(removedInTheWindow);
    }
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

  // Keeps a page that is still wanted. The page that crosses the limit of the list is cut at the
  // limit. The answer starts no other request; only pages that waited for the start timestamp go
  // out now.
  private takeThePage(pageNumber: number, answer: AnsweredPage<Row>) {
    this.startedAt ??= answer.serverTimestamp;
    this.totalElements = answer.totalElements;
    this.isFirstLoadRunning = false;
    if (this.wantedPages.has(pageNumber)) {
      const rowsBelowTheLimit = Math.max(0, this.maxListEntries - pageNumber * this.pageSize);
      const pages = new Map(this.pages);
      pages.set(pageNumber, answer.rows.slice(0, rowsBelowTheLimit));
      this.pages = pages;
    }
    this.publish();
    this.askForTheQueuedPages();
  }

  private contentNow(): WindowContent<Row> {
    const length = this.numberOfRows();
    return {
      pages: this.pages,
      totalElements: this.totalElements,
      length,
      isCapped: (this.totalElements ?? 0) > this.maxListEntries,
      startedAt: this.startedAt,
      isFirstLoadRunning: this.isFirstLoadRunning,
      failedLoads: this.failedLoads,
      changes: { startedAt: this.startedAt, changedByOthers: this.changedByOthers, removed: this.removed },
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
