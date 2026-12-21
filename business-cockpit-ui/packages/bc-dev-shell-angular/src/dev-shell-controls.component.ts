// The dev shell's own controls: the drop-down of the user tasks and cases, the choice of the user
// and the choice of the language. They sit in the bar above the page, and none of their styles
// reach into a part.
import { Component, computed, effect, input, signal, untracked, viewChild, type Type } from '@angular/core';
import { MatAutocomplete, MatAutocompleteTrigger, type MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import { MatOption } from '@angular/material/core';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatSelect } from '@angular/material/select';
import { languagesOfTheCockpit, textOf, type DevShell, type DevShellState, type EntryChoice, type EntryKind } from './generated/shared';

type AngularDevShell = DevShell<Type<unknown>>;

const noUser = '---';
const moreEntries = 'more-entries';

@Component({
  selector: 'bc-dev-shell-entry-picker',
  imports: [MatButtonToggleGroup, MatButtonToggle, MatFormField, MatLabel, MatInput, MatAutocomplete, MatAutocompleteTrigger, MatOption],
  template: `
    <mat-button-toggle-group [value]="state().entryKind" (change)="shell().chooseEntryKind($event.value)" [hideSingleSelectionIndicator]="true">
      <mat-button-toggle value="userTask">{{ text('userTasks') }}</mat-button-toggle>
      <mat-button-toggle value="workflow">{{ text('cases') }}</mat-button-toggle>
    </mat-button-toggle-group>
    <mat-form-field data-testid="entry-picker" subscriptSizing="dynamic" class="entry-picker">
      <mat-label>{{ text('pickAnEntry') }}</mat-label>
      <input
        matInput
        [matAutocomplete]="entriesPanel"
        [value]="searchText()"
        (input)="searchText.set($any($event.target).value)"
        (focus)="isOpen.set(true)"
      />
      <mat-autocomplete #entriesPanel [displayWith]="showNothing" (optionSelected)="choose($event)" (opened)="isOpen.set(true)" (closed)="isOpen.set(false)">
        @for (entry of entries(); track entry.id) {
          <mat-option [value]="entry">{{ entry.title }}</mat-option>
        } @empty {
          <mat-option disabled>{{ text('noEntries') }}</mat-option>
        }
        @if (hasMore()) {
          <mat-option [value]="moreEntries">{{ text('more') }}</mat-option>
        }
      </mat-autocomplete>
    </mat-form-field>
  `,
  styles: `.entry-picker { width: 360px; }`,
})
export class EntryPickerComponent {
  readonly shell = input.required<AngularDevShell>();
  readonly state = input.required<DevShellState>();
  readonly isOpen = signal(false);
  readonly searchText = signal('');
  readonly entries = signal<EntryChoice[]>([]);
  readonly hasMore = signal(false);
  readonly moreEntries = moreEntries;
  // The field shows what the developer types, never the entry chosen.
  readonly showNothing = () => '';
  private readonly trigger = viewChild.required(MatAutocompleteTrigger);
  private readonly kind = computed(() => this.state().entryKind);
  private readonly chosenUserId = computed(() => this.state().chosenUserId);
  private readonly language = computed(() => this.state().language);
  private blockNumber = 0;
  private request = 0;
  // The panel closes on every choice, also on "More entries", and opens again for the next block.
  // That opening keeps the blocks loaded so far instead of starting with the first block again.
  private keepsTheBlocksAtTheNextOpening = false;

  constructor() {
    effect(() => {
      const isOpen = this.isOpen();
      const kind: EntryKind = this.kind();
      const text = this.searchText();
      const chosenUserId = this.chosenUserId();
      this.language();
      if (!isOpen || chosenUserId === undefined) return;
      if (this.keepsTheBlocksAtTheNextOpening) {
        this.keepsTheBlocksAtTheNextOpening = false;
        return;
      }
      const thisRequest = ++this.request;
      untracked(() =>
        this.shell()
          .findEntries(kind, text, 0)
          .then(
            (block) => {
              if (thisRequest !== this.request) return;
              this.entries.set(block.entries);
              this.hasMore.set(block.hasMore);
              this.blockNumber = 0;
            },
            (error: unknown) => console.error('The simulator does not list the entries', error),
          ),
      );
    });
  }

  text(name: Parameters<typeof textOf>[0]): string {
    return textOf(name, this.language());
  }

  choose(event: MatAutocompleteSelectedEvent) {
    const chosen = event.option.value as EntryChoice | typeof moreEntries;
    if (chosen === moreEntries) {
      void this.loadTheNextBlock();
      return;
    }
    this.searchText.set('');
    this.shell().openEntry(chosen);
  }

  private async loadTheNextBlock() {
    const block = await this.shell().findEntries(this.kind(), this.searchText(), this.blockNumber + 1);
    this.entries.update((loaded) => [...loaded, ...block.entries]);
    this.hasMore.set(block.hasMore);
    this.blockNumber += 1;
    this.keepsTheBlocksAtTheNextOpening = true;
    this.trigger().openPanel();
  }
}

@Component({
  selector: 'bc-dev-shell-user-choice',
  imports: [MatFormField, MatLabel, MatSelect, MatOption],
  template: `
    <div data-testid="user-choice">
      <mat-form-field subscriptSizing="dynamic">
        <mat-label>{{ text('user') }}</mat-label>
        <mat-select [value]="state().chosenUserId ?? noUser" (selectionChange)="choose($event.value)">
          <mat-option [value]="noUser">{{ text('noUser') }}</mat-option>
          @for (user of state().users; track user.id) {
            <mat-option [value]="user.id">{{ user.id }}</mat-option>
          }
        </mat-select>
      </mat-form-field>
    </div>
  `,
})
export class ChoiceOfUserComponent {
  readonly shell = input.required<AngularDevShell>();
  readonly state = input.required<DevShellState>();
  readonly noUser = noUser;

  text(name: Parameters<typeof textOf>[0]): string {
    return textOf(name, this.state().language);
  }

  choose(userId: string) {
    void this.shell().chooseUser(userId === noUser ? undefined : userId);
  }
}

@Component({
  selector: 'bc-dev-shell-language-choice',
  imports: [MatFormField, MatLabel, MatSelect, MatOption],
  template: `
    <div data-testid="language-choice">
      <mat-form-field subscriptSizing="dynamic" class="language">
        <mat-label>{{ text('language') }}</mat-label>
        <mat-select [value]="state().language" (selectionChange)="shell().chooseLanguage($event.value)">
          @for (language of languages; track language) {
            <mat-option [value]="language">{{ language }}</mat-option>
          }
        </mat-select>
      </mat-form-field>
    </div>
  `,
  styles: `.language { width: 120px; }`,
})
export class ChoiceOfLanguageComponent {
  readonly shell = input.required<AngularDevShell>();
  readonly state = input.required<DevShellState>();
  readonly languages = languagesOfTheCockpit;

  text(name: Parameters<typeof textOf>[0]): string {
    return textOf(name, this.state().language);
  }
}
