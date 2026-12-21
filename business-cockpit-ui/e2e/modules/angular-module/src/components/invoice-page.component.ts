// The page of a taxi invoice, in two areas. The body tells the actions with a message when the
// invoice is checked, and the actions then let the user approve it.
import { Component, DestroyRef, inject, input, signal, afterNextRender } from '@angular/core';
import type { BcElementProps } from '@acme/bc-module-kit';

@Component({
  selector: 'invoice-body',
  template: `<section data-testid="case-page" [attr.data-area]="props().area">
    <h2>{{ props().workflow?.title?.['en'] }}</h2>
    <button type="button" data-testid="complete" (click)="tellTheActions()">Checked</button>
  </section>`,
})
export class InvoiceBody {
  readonly props = input.required<BcElementProps>();

  tellTheActions() {
    void this.props().sendTo('actions', { complete: true });
  }
}

@Component({
  selector: 'invoice-actions',
  template: `<button type="button" data-testid="approve" [attr.data-area]="props().area" [disabled]="!isComplete()">Approve</button>`,
})
export class InvoiceActions {
  readonly props = input.required<BcElementProps>();
  readonly isComplete = signal(false);

  constructor() {
    const destroyRef = inject(DestroyRef);
    // The properties are there once the component is drawn; one subscription lasts its life.
    afterNextRender(() => {
      const subscription = this.props().receiveMessage((message) => this.isComplete.set(Boolean((message as { complete?: boolean } | undefined)?.complete)));
      destroyRef.onDestroy(() => void subscription.unsubscribe().catch(() => undefined));
    });
  }
}
