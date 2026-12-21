import { Component, input } from '@angular/core';
import type { BcElementProps } from '@acme/bc-module-kit';
import { names, PROCESS } from '../element-names';
import { defineAngularElement } from './angular-element';

@Component({
  selector: 'ride-page',
  template: `<article data-testid="case-page" [attr.data-area]="props().area">{{ props().workflow?.title?.['en'] }}</article>`,
})
class RidePage {
  readonly props = input.required<BcElementProps>();
}

defineAngularElement(names.workflow(PROCESS, 'page'), RidePage);
