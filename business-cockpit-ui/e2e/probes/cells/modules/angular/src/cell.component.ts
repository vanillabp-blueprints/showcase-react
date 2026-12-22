import { ChangeDetectionStrategy, Component, ViewEncapsulation, computed, input, signal } from '@angular/core';
import { lightOf } from '../../cell-look.js';
import { BUILD } from './build';

export interface RowOfACell {
  id: string;
  businessId?: string;
}

// One cell: a traffic light, the business id and a button. The state of the button is a signal, so
// zoneless change detection notices the click. The look comes from the sheet the entry adopts into
// the shadow root, so the component brings no style of its own.
@Component({
  selector: 'probe-cell',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="cell" [attr.data-cell-build]="build" [attr.data-cell-row]="row().id" data-cell-framework="angular">
    <span class="light" [class]="'light ' + light()"></span>
    <span>{{ row().businessId }}</span>
    <button type="button" [class.done]="isDone()" data-cell-button (click)="toggle($event)">{{ isDone() ? 'done' : 'OK' }}</button>
  </span>`,
})
export class CellComponent {
  readonly row = input.required<RowOfACell>();
  readonly isDone = signal(false);
  readonly light = computed(() => lightOf(this.row()));
  readonly build = BUILD;

  toggle(event: Event) {
    event.stopPropagation();
    this.isDone.update((done) => !done);
  }
}
