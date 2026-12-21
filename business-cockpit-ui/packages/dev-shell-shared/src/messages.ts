// Carries the messages between the areas of one page, as the cockpit does: `sendTo` of one area
// reaches the subscribed part of the area named as target. A message for an area of the page that
// has not subscribed yet is kept until it does.
import { MESSAGE_EVENT, type BcMessage } from '@acme/bc-module-kit';

interface Subscription {
  area: string;
  host: HTMLElement;
}

let subscriptionsSoFar = 0;

export class PageMessages {
  readonly #subscriptions = new Map<string, Subscription>();
  readonly #keptForArea = new Map<string, Array<{ from: string; message: unknown }>>();
  readonly #areasOfThePage: ReadonlySet<string>;

  constructor(areasOfThePage: string[]) {
    this.#areasOfThePage = new Set(areasOfThePage);
  }

  isAreaOfThePage(area: string): boolean {
    return this.#areasOfThePage.has(area);
  }

  subscribe(area: string, host: HTMLElement): string {
    subscriptionsSoFar += 1;
    const subscriptionId = `dev-shell-subscription-${subscriptionsSoFar}`;
    this.#subscriptions.set(subscriptionId, { area, host });
    const kept = this.#keptForArea.get(area) ?? [];
    this.#keptForArea.delete(area);
    // The part learns its subscription id from the answer first, so the kept messages follow later.
    setTimeout(() => kept.forEach(({ from, message }) => this.#deliver(subscriptionId, from, message)));
    return subscriptionId;
  }

  unsubscribe(subscriptionId: string): void {
    this.#subscriptions.delete(subscriptionId);
  }

  sendTo(from: string, target: string, message: unknown): void {
    const receivers = [...this.#subscriptions].filter(([, { area }]) => area === target);
    if (receivers.length === 0) {
      const kept = this.#keptForArea.get(target) ?? [];
      kept.push({ from, message });
      this.#keptForArea.set(target, kept);
      return;
    }
    for (const [subscriptionId] of receivers) {
      this.#deliver(subscriptionId, from, message);
    }
  }

  #deliver(subscriptionId: string, from: string, message: unknown) {
    const host = this.#subscriptions.get(subscriptionId)?.host;
    const detail: BcMessage = { subscriptionId, from, message };
    host?.dispatchEvent(new CustomEvent(MESSAGE_EVENT, { detail }));
  }
}
