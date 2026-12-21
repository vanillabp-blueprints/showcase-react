// The page `/columns`: the columns the module returns for the first block of user tasks and of
// cases, one table each. Nothing else draws them in the dev shell, so a wrong `path` shows here
// as a marked empty cell and not first in the cockpit.
import { Component, computed, input } from '@angular/core';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { textOf, type ColumnsOfAKind, type DevShellState } from './generated/shared';

@Component({
  selector: 'bc-dev-shell-columns-of-a-kind',
  template: `
    @let columns = this.columns();
    @if (columns.status === 'no-function') {
      <p role="status" [attr.data-testid]="testId()">{{ text(noFunction()) }}</p>
    } @else {
      <table class="columns-of-a-kind" [attr.data-testid]="testId()">
        <thead>
          <tr>
            <th>{{ text('titleOfTheEntry') }}</th>
            @for (column of columns.table.columns; track column.path) {
              <th [attr.data-path]="column.path">{{ column.title }} ({{ column.path }})</th>
            }
          </tr>
        </thead>
        <tbody>
          @for (row of columns.table.rows; track row.id) {
            <tr [attr.data-entry]="row.id">
              <th scope="row">{{ row.title }}</th>
              @if (row.cells === undefined) {
                <td [attr.colspan]="columns.table.columns.length || 1" data-no-columns="true">{{ text('noColumnsForTheEntry') }}</td>
              } @else {
                @for (cell of row.cells; track $index) {
                  @if ('text' in cell) {
                    <td>{{ cell.text }}</td>
                  } @else {
                    <td class="has-no-value" data-has-no-value="true">{{ text('noValue') }}</td>
                  }
                }
              }
            </tr>
          }
        </tbody>
      </table>
    }
  `,
  styles: `
    .columns-of-a-kind { border-collapse: collapse; margin-bottom: 16px; }
    .columns-of-a-kind th, .columns-of-a-kind td { text-align: left; padding: 4px 12px; border-bottom: 1px solid var(--bc-color-border); }
    .has-no-value { font-style: italic; opacity: 0.7; }
  `,
})
export class ColumnsOfAKindComponent {
  readonly columns = input.required<ColumnsOfAKind>();
  readonly testId = input.required<string>();
  readonly language = input.required<string>();
  readonly noFunction = input.required<'noUserTaskList' | 'noWorkflowList'>();

  text(name: Parameters<typeof textOf>[0]): string {
    return textOf(name, this.language());
  }
}

@Component({
  selector: 'bc-dev-shell-columns-page',
  imports: [MatProgressSpinner, ColumnsOfAKindComponent],
  template: `
    @let page = this.page();
    @if (!page || page.status === 'loading') {
      <mat-progress-spinner mode="indeterminate" aria-label="loading" />
    } @else if (page.status === 'no-user') {
      <p role="status">{{ text('chooseAUser') }}</p>
    } @else {
      <h2>{{ text('userTasks') }}</h2>
      <bc-dev-shell-columns-of-a-kind [columns]="page.userTasks" testId="columns-of-user-tasks" [language]="state().language" noFunction="noUserTaskList" />
      <h2>{{ text('cases') }}</h2>
      <bc-dev-shell-columns-of-a-kind [columns]="page.workflows" testId="columns-of-cases" [language]="state().language" noFunction="noWorkflowList" />
    }
  `,
})
export class ColumnsPageComponent {
  readonly state = input.required<DevShellState>();
  readonly page = computed(() => this.state().columnsPage);

  text(name: Parameters<typeof textOf>[0]): string {
    return textOf(name, this.state().language);
  }
}
