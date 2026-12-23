// The button of the module in the header of the cockpit.
import { Component, input } from '@angular/core';
import type { BcElementProps } from '@acme/bc-module-kit';

@Component({
  selector: 'order-taxi-button',
  template: `<button type="button" data-testid="header-button" [title]="props().workflowModule?.id">Order a taxi</button>`,
})
export class OrderTaxiButton {
  readonly props = input.required<BcElementProps>();
}
