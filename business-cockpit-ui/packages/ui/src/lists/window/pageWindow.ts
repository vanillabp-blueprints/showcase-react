import { MAX_LIST_ENTRIES, PAGE_SIZE } from '../listLimits';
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

export interface PageWindowOptions<Row> {
  askForAPage: AskForAPage<Row>;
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
// A page to load goes into a queue, and the queue sends each page once. A value that keeps only its
// latest state would lose requests that come fast one after the other, and some rows would stay
// placeholders for good.
export class PageWindow<Row> {
  private readonly askForAPage: AskForAPage<Row>;
  private readonly queryKey: string;
  private readonly pageSize: number;
  private readonly maxListEntries: number;
  private readonly whenALoadFails?: (error: unknown) => boolean;

  private pages = new Map<number, readonly Row[]>();
  private wantedPages = new Set<number>();
  private readonly pagesToAsk: number[] = [];
  private readonly pagesOnTheirWay = new Set<string>();
  private totalElements?: number;
  private startedAt?: string;
  private isFirstLoadRunning = true;
  private failedLoads = 0;
  private readonly scrollSettle: ScrollSettle;
  // Answers to requests of an earlier opening are thrown away.
  private opening = 0;

  private readonly listeners = new Set<() => void>();
  private content: WindowContent<Row>;
  private summary: WindowSummary;

  constructor(options: PageWindowOptions<Row>) {
    this.askForAPage = options.askForAPage;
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
    this.pagesToAsk.push(0);
    this.askForTheQueuedPages();
    this.publish();
  }

  // Frees the rows of the list and forgets every request still on its way.
  close() {
    this.opening += 1;
    this.scrollSettle.cancel();
    this.pages = new Map();
    this.wantedPages = new Set();
    this.pagesToAsk.length = 0;
    this.pagesOnTheirWay.clear();
    this.totalElements = undefined;
    this.startedAt = undefined;
    this.isFirstLoadRunning = false;
    this.publish();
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

  private lastPage() {
    if (this.totalElements === undefined) {
      return 0;
    }
    const length = this.numberOfRows();
    return length === 0 ? 0 : Math.floor((length - 1) / this.pageSize);
  }

  private numberOfRows() {
    return Math.min(this.totalElements ?? 0, this.maxListEntries);
  }

  private keyOf(pageNumber: number) {
    return JSON.stringify([pageNumber, this.pageSize, this.queryKey, this.startedAt]);
  }

  private isInTheWindowOrOnItsWay(pageNumber: number) {
    return this.pages.has(pageNumber) || this.pagesOnTheirWay.has(this.keyOf(pageNumber));
  }

  private dropThePagesNotWanted() {
    const dropped = [...this.pages.keys()].filter((pageNumber) => !this.wantedPages.has(pageNumber));
    if (dropped.length === 0) {
      return;
    }
    const pages = new Map(this.pages);
    dropped.forEach((pageNumber) => pages.delete(pageNumber));
    this.pages = pages;
    this.publish();
  }

  private askFor(pageNumbers: number[]) {
    this.pagesToAsk.push(...pageNumbers);
    this.askForTheQueuedPages();
  }

  // Sends the queued pages that are still wanted, each one once. Until the first answer has brought
  // the start timestamp, only one request is on its way.
  private askForTheQueuedPages() {
    while (this.pagesToAsk.length > 0) {
      if (this.startedAt === undefined && this.pagesOnTheirWay.size > 0) {
        return;
      }
      const pageNumber = this.pagesToAsk.shift()!;
      if (this.wantedPages.has(pageNumber) && !this.isInTheWindowOrOnItsWay(pageNumber)) {
        this.ask(pageNumber);
      }
    }
  }

  private ask(pageNumber: number) {
    const key = this.keyOf(pageNumber);
    const opening = this.opening;
    this.pagesOnTheirWay.add(key);
    this.askForAPage(pageNumber, this.startedAt).then(
      (answer) => {
        if (opening !== this.opening) {
          return;
        }
        this.pagesOnTheirWay.delete(key);
        this.takeThePage(pageNumber, answer);
      },
      (error: unknown) => {
        if (opening !== this.opening) {
          return;
        }
        this.pagesOnTheirWay.delete(key);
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
