import { Component, input } from '@angular/core';
import type { BcElementProps } from '@acme/bc-module-kit';
import { names } from '../element-names';
import { defineAngularElement } from './angular-element';

@Component({
  selector: 'order-taxi-button',
  template: `<button type="button" data-testid="header-button" [title]="props().workflowModule?.id">Order a taxi</button>`,
})
class OrderTaxiButton {
  readonly props = input.required<BcElementProps>();
}

defineAngularElement(names.custom('order-taxi'), OrderTaxiButton);
