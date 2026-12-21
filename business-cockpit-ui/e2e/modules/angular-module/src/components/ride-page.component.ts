// The page of a ride case.
import { Component, input } from '@angular/core';
import type { BcElementProps } from '@acme/bc-module-kit';

@Component({
  selector: 'ride-page',
  template: `<article data-testid="case-page" [attr.data-area]="props().area">{{ props().workflow?.title?.['en'] }}</article>`,
})
export class RidePage {
  readonly props = input.required<BcElementProps>();
}
