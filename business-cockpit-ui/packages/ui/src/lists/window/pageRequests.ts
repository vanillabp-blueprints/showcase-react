// The requests for pages of one list: a queue of the pages to ask for, and the pages on their way.
// A request is an event, not a state. A value that keeps only its latest state would lose requests
// that come fast one after the other, and some rows would stay placeholders for good. So every
// request waits in the queue until it goes out.
//
// A page on its way is known by its key: page number, page size, sort, filters and start
// timestamp. The key goes when the answer comes, and also when the request fails.
export class PageRequests {
  private readonly queue: number[] = [];
  private readonly onTheirWay = new Set<string>();

  add(pageNumbers: number[]) {
    this.queue.push(...pageNumbers);
  }

  // The next page of the queue, or undefined when the queue is empty.
  takeTheNext() {
    return this.queue.shift();
  }

  hasQueued() {
    return this.queue.length > 0;
  }

  isOnItsWay(key: string) {
    return this.onTheirWay.has(key);
  }

  numberOnTheirWay() {
    return this.onTheirWay.size;
  }

  sent(key: string) {
    this.onTheirWay.add(key);
  }

  answered(key: string) {
    this.onTheirWay.delete(key);
  }

  forgetAll() {
    this.queue.length = 0;
    this.onTheirWay.clear();
  }
}
