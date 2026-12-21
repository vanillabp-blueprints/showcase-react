// A box of the page with one part of the module in it. The dev shell puts the host element into
// the box itself, so Angular never touches what the part draws.
import { Component, ElementRef, afterRenderEffect, input, signal, untracked, viewChild, type Type } from '@angular/core';
import type { DevShell, DrawnPart, PartPlace, PartProperties } from './generated/shared';

@Component({
  selector: 'bc-dev-shell-part',
  template: `@if (note(); as text) {
      <p class="dev-shell-note" role="alert" data-testid="dev-shell-note">{{ text }}</p>
    }
    <div #box [attr.data-dev-shell-part]="name()"></div>`,
  styles: `:host { display: contents; } .dev-shell-note { color: #b00020; }`,
})
export class PartBoxComponent {
  readonly shell = input.required<DevShell<Type<unknown>>>();
  readonly name = input.required<string>();
  readonly properties = input.required<PartProperties>();
  readonly place = input.required<PartPlace>();
  readonly note = signal<string | undefined>(undefined);
  private readonly box = viewChild.required<ElementRef<HTMLElement>>('box');
  private drawn: DrawnPart | undefined;

  constructor() {
    // The part is drawn once per name and place; a change of the data updates its properties.
    afterRenderEffect((onCleanup) => {
      const result = this.shell().drawPart(this.box().nativeElement, this.name(), untracked(this.properties), this.place());
      if (typeof result === 'string') {
        this.note.set(result);
        return;
      }
      this.note.set(undefined);
      this.drawn = result;
      onCleanup(() => {
        result.remove();
        this.drawn = undefined;
      });
    });
    afterRenderEffect(() => {
      const properties = this.properties();
      untracked(() => this.drawn?.update(properties));
    });
  }
}
