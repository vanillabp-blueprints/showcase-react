// Waits until the scrolling pauses. Each scroll event starts the wait again, so a drag of the scroll
// bar loads nothing while it goes on, and only the place where it stops loads. Without the pause a
// drag to the end of a long list asked for every page it passed, and the pages at the end waited
// behind all the others, because a browser opens only six connections per host.
export class ScrollSettle {
  private timer?: ReturnType<typeof setTimeout>;

  constructor(private readonly pause: number) {}

  // Runs `whenSettled` once the scrolling has paused for the whole pause, unless another scroll
  // event comes first.
  restart(whenSettled: () => void) {
    this.cancel();
    this.timer = setTimeout(() => {
      this.timer = undefined;
      whenSettled();
    }, this.pause);
  }

  cancel() {
    clearTimeout(this.timer);
    this.timer = undefined;
  }
}
