// The form of the user task "confirm ride", one component for the whole page.
import { Component, input } from '@angular/core';
import type { BcElementProps } from '@acme/bc-module-kit';

@Component({
  selector: 'confirm-ride-form',
  template: `<form data-testid="form" [attr.data-area]="props().area">
    <h2 data-testid="task-title">{{ props().userTask?.title?.['en'] }}</h2>
  </form>`,
  styles: `h2 { color: var(--bc-color-accent-text); }`,
})
export class ConfirmRideForm {
  readonly props = input.required<BcElementProps>();
}
