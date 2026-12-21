// The dev shell in Angular with Angular Material: a bar with the dev shell's own controls, the
// header with the buttons of the module, and the page of the address.
import { Component, DestroyRef, computed, effect, inject, signal, untracked, type Type } from '@angular/core';
import { NgComponentOutlet, NgTemplateOutlet } from '@angular/common';
import { MAT_DIALOG_DATA, MatDialog, MatDialogContent, type MatDialogRef } from '@angular/material/dialog';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { MAT_SNACK_BAR_DATA, MatSnackBar, MatSnackBarAction, MatSnackBarActions, MatSnackBarLabel, MatSnackBarRef } from '@angular/material/snack-bar';
import { MatToolbar } from '@angular/material/toolbar';
import { DevShell, textOf, translated, type DevShellState, type PartsOfThePage, type DevShellToast, type PartPlace, type PartProperties } from './generated/shared';
import { createAngularRenderer } from './angularRenderer';
import { DEV_SHELL_OPTIONS } from './options';
import { ChoiceOfLanguageComponent, ChoiceOfUserComponent, EntryPickerComponent } from './dev-shell-controls.component';
import { PartBoxComponent } from './part-box.component';
import { ColumnsPageComponent } from './columns-page.component';
import { StartPageComponent } from './start-page.component';

type AngularDevShell = DevShell<Type<unknown>>;

type Area = 'all' | 'body' | 'information' | 'actions';

/** The toast of a part, drawn in the snack bar of Angular Material. */
@Component({
  selector: 'bc-dev-shell-toast',
  imports: [MatSnackBarLabel, MatSnackBarActions, MatSnackBarAction],
  template: `<span matSnackBarLabel data-testid="dev-shell-toast" [attr.data-level]="data.toast.level" [attr.data-sticky]="data.toast.sticky">{{ data.toast.text }}</span>
    <span matSnackBarActions><button matSnackBarAction type="button" (click)="snackBar.dismissWithAction()">{{ data.closeText }}</button></span>`,
})
class ToastComponent {
  readonly data = inject<{ toast: DevShellToast; closeText: string }>(MAT_SNACK_BAR_DATA);
  readonly snackBar = inject(MatSnackBarRef);
}

/** The dialog a part opens, drawn in the dialog of Angular Material. */
@Component({
  selector: 'bc-dev-shell-dialog',
  imports: [MatDialogContent, PartBoxComponent],
  template: `<mat-dialog-content data-testid="dev-shell-dialog">
    <section bc-dev-shell-part [shell]="shell" [name]="name" [properties]="properties" [place]="place"></section>
  </mat-dialog-content>`,
})
class DialogOfAPartComponent {
  readonly shell: AngularDevShell;
  readonly name: string;
  readonly properties: PartProperties;
  readonly place: PartPlace;

  constructor() {
    const handedOver = inject<{ shell: AngularDevShell; name: string; properties: PartProperties; place: PartPlace }>(MAT_DIALOG_DATA);
    this.shell = handedOver.shell;
    this.name = handedOver.name;
    this.properties = handedOver.properties;
    this.place = handedOver.place;
  }
}

// The dev shell starts in a <div>, as the cockpit starts in its <div id="root">, so every part
// has the same chain of elements up to <html> in both.
@Component({
  selector: 'div[bc-dev-shell]',
  imports: [NgComponentOutlet, NgTemplateOutlet, MatToolbar, MatProgressSpinner, PartBoxComponent, EntryPickerComponent, ChoiceOfUserComponent, ChoiceOfLanguageComponent, StartPageComponent, ColumnsPageComponent],
  template: `
    @if (state().stopNote; as stopNote) {
      <p role="alert" data-testid="dev-shell-stopped">{{ stopNote }}</p>
    } @else {
    <div class="bc-dev-shell-frame">
      <mat-toolbar data-testid="dev-shell-bar" class="dev-shell-bar">
        <a href="/" data-testid="dev-shell-start" (click)="$event.preventDefault(); shell.navigate('/')">{{ text('startPage') }}</a>
        <bc-dev-shell-entry-picker [shell]="shell" [state]="state()" />
        <bc-dev-shell-user-choice [shell]="shell" [state]="state()" />
        <bc-dev-shell-language-choice [shell]="shell" [state]="state()" />
      </mat-toolbar>
      <header class="bc-dev-shell-app-header" data-testid="cockpit-header">
        <div class="bc-dev-shell-toolbar">
          <span class="bc-dev-shell-title">{{ shell.options.workflowModuleId }}</span>
          <div class="bc-dev-shell-page-header-place" data-testid="page-header-place">{{ titleOfThePage() }}</div>
          <div class="bc-dev-shell-header-parts">
            @for (button of headerButtons(); track button.element) {
              <section bc-dev-shell-part [shell]="shell" [name]="button.element" [properties]="headerProperties()" [place]="headerPlace"></section>
            }
          </div>
          <span>{{ currentUser()?.displayShort ?? currentUser()?.id }}</span>
        </div>
      </header>
      <div class="bc-dev-shell-content">
        <main class="bc-dev-shell-page" data-testid="dev-shell-page" [attr.data-page]="state().route.page">
          @switch (state().route.page) {
            @case ('start') {
              <bc-dev-shell-start-page [shell]="shell" [state]="state()" />
            }
            @case ('columns') {
              <bc-dev-shell-columns-page [state]="state()" />
            }
            @case ('devShellPage') {
              @if (devShellPage(); as page) {
                <ng-container *ngComponentOutlet="page.component; inputs: { currentUser: currentUser(), language: state().language }" />
              } @else {
                <p role="status">{{ text('notFound') }}</p>
              }
            }
            @case ('userTask') {
              <ng-container *ngTemplateOutlet="pageOfAnEntry" />
            }
            @case ('workflow') {
              <ng-container *ngTemplateOutlet="pageOfAnEntry" />
            }
          }
        </main>
      </div>
    </div>
    }
    <ng-template #pageOfAnEntry>
      @let page = state().page;
      @if (!page || page.status === 'loading') {
        <mat-progress-spinner mode="indeterminate" aria-label="loading" />
      } @else if (page.status === 'no-user') {
        <p role="status">{{ text('chooseAUser') }}</p>
      } @else if (page.status === 'missing') {
        <p role="status">{{ text('notFound') }}</p>
      } @else if (page.problems.length > 0) {
        @for (problem of page.problems; track problem) {
          <p role="alert" data-testid="dev-shell-note">{{ problem }}</p>
        }
      } @else if (page.parts.form === 'none') {
        <p role="status">{{ text('notTheModules') }}</p>
      } @else {
        <div class="bc-dev-shell-areas" data-testid="dev-shell-areas">
          @for (area of areasOf(page.parts); track area.area) {
            <section bc-dev-shell-part [shell]="shell" [name]="area.name" [properties]="pageProperties()[area.area]" [place]="pagePlaces()[area.area]"></section>
          }
        </div>
      }
    </ng-template>
  `,
  styles: `
    :host { display: block; }
    .dev-shell-bar { display: flex; gap: 16px; flex-wrap: wrap; height: auto; padding: 8px 16px; }
  `,
})
export class DevShellComponent {
  readonly shell: AngularDevShell;
  readonly state = signal<DevShellState>(undefined as unknown as DevShellState);
  readonly headerPlace: PartPlace = { area: 'all' };
  private readonly language = computed(() => this.state().language);
  readonly currentUser = computed(() => this.state().currentUser);
  private readonly page = computed(() => this.state().page);
  readonly headerButtons = computed(() => this.state().headerButtons);
  readonly headerProperties = computed(() => ({ workflowModule: this.state().workflowModule, currentUser: this.currentUser(), language: this.language() }));
  private readonly messages = computed(() => {
    const page = this.page();
    const areas = page?.status === 'ready' && page.parts.form === 'laid-out' ? Object.keys(page.parts.areas) : ['all'];
    return this.shell.messagesOfAPage(areas);
  });
  readonly pageProperties = computed(() => {
    const page = this.page();
    const data = page?.status === 'ready' ? (page.kind === 'userTask' ? { userTask: page.userTask } : { workflow: page.workflow }) : {};
    const of = (area: string): PartProperties => ({ ...data, area, language: this.language(), currentUser: this.currentUser() });
    return { all: of('all'), body: of('body'), information: of('information'), actions: of('actions') };
  });
  readonly pagePlaces = computed(() => {
    const messages = this.messages();
    const of = (area: string): PartPlace => ({ area, messages });
    return { all: of('all'), body: of('body'), information: of('information'), actions: of('actions') };
  });

  constructor() {
    const options = inject(DEV_SHELL_OPTIONS);
    this.shell = new DevShell(options, createAngularRenderer());
    this.state.set(this.shell.state);
    const stopListening = this.shell.subscribe(() => this.state.set(this.shell.state));
    inject(DestroyRef).onDestroy(stopListening);
    this.showTheToasts();
    this.showTheDialog();
    void this.shell.start();
  }

  // A page of devShellPages is drawn by the dev shell itself and not in a shadow root: it is a tool
  // of the developer. It gets the user chosen and the language.
  readonly devShellPage = computed(() => {
    const route = this.state().route;
    return route.page === 'devShellPage' ? this.shell.options.devShellPages?.find(({ id }) => id === route.pageId) : undefined;
  });

  readonly titleOfThePage = computed(() => {
    const page = this.page();
    if (page?.status !== 'ready') return '';
    return translated(page.kind === 'userTask' ? page.userTask.title : page.workflow.title, this.language());
  });

  areasOf(parts: PartsOfThePage): { area: Area; name: string }[] {
    if (parts.form === 'all-in-one') return [{ area: 'all', name: parts.name }];
    if (parts.form === 'none') return [];
    return (Object.entries(parts.areas) as [Area, string | undefined][]).filter((entry): entry is [Area, string] => entry[1] !== undefined).map(([area, name]) => ({ area, name }));
  }

  text(name: Parameters<typeof textOf>[0]): string {
    return textOf(name, this.language());
  }

  // The snack bar of Angular Material shows one toast at a time, so the toasts wait in turn.
  private showTheToasts() {
    const snackBar = inject(MatSnackBar);
    let shown: { toast: DevShellToast; ref: MatSnackBarRef<ToastComponent> } | undefined;
    effect(() => {
      const first = this.state().toasts[0];
      untracked(() => {
        if (shown && shown.toast.id === first?.id) return;
        shown?.ref.dismiss();
        shown = undefined;
        if (!first) return;
        const ref = snackBar.openFromComponent(ToastComponent, { data: { toast: first, closeText: this.text('close') }, panelClass: `dev-shell-toast-${first.level}` });
        ref.afterDismissed().subscribe(({ dismissedByAction }) => dismissedByAction && this.shell.dismissToast(first.id));
        shown = { toast: first, ref };
      });
    });
  }

  private showTheDialog() {
    const dialogs = inject(MatDialog);
    let shown: { id: number; ref: MatDialogRef<DialogOfAPartComponent> } | undefined;
    effect(() => {
      const dialog = this.state().dialog;
      untracked(() => {
        if (shown && shown.id === dialog?.id) return;
        shown?.ref.close();
        shown = undefined;
        if (!dialog) return;
        const properties: PartProperties = { data: dialog.data, language: this.language(), currentUser: this.currentUser() };
        const place: PartPlace = { area: 'dialog', dialogId: dialog.id };
        const ref = dialogs.open(DialogOfAPartComponent, { ariaModal: true, data: { shell: this.shell, name: dialog.name, properties, place } });
        ref.afterClosed().subscribe(() => {
          if (this.shell.state.dialog?.id === dialog.id) this.shell.dismissDialog();
        });
        shown = { id: dialog.id, ref };
      });
    });
  }
}
