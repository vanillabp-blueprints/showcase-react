import { Component, input } from '@angular/core';
import type { BcElementProps } from '@acme/bc-module-kit';
import { names, PROCESS, TASK } from '../element-names';
import { defineAngularElement } from './angular-element';

@Component({
  selector: 'confirm-ride-form',
  template: `<form data-testid="form" [attr.data-area]="props().area">
    <h2 data-testid="task-title">{{ props().userTask?.title?.['en'] }}</h2>
  </form>`,
  styles: `h2 { color: var(--bc-color-accent-text); }`,
})
class ConfirmRideForm {
  readonly props = input.required<BcElementProps>();
}

defineAngularElement(names.userTask(PROCESS, TASK, 'page'), ConfirmRideForm);
