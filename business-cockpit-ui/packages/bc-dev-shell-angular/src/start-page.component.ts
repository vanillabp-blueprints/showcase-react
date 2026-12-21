// The start page of the dev shell: the choice of the workflow module, a way to each part, each
// extension point, each page of `devShellPages` and the page of the columns.
import { Component, computed, input, type Type } from '@angular/core';
import { MatOption } from '@angular/material/core';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatList, MatListItem } from '@angular/material/list';
import { MatSelect } from '@angular/material/select';
import { extensionPointsOf, textOf, titleOfThePage, type DevShell, type DevShellState, type ExtensionPoint } from './generated/shared';

type AngularDevShell = DevShell<Type<unknown>>;

interface Way {
  label: string;
  path?: string;
}

@Component({
  selector: 'bc-dev-shell-start-page',
  imports: [MatFormField, MatLabel, MatSelect, MatOption, MatList, MatListItem],
  template: `
    <div>
      @if (state().chosenUserId === undefined) {
        <p role="status">{{ text('chooseAUser') }}</p>
      } @else if (modules(); as modules) {
        @if (modules.length === 0) {
          <p role="status" data-testid="no-module-seen">{{ text('noModuleSeen') }}</p>
        } @else {
          <div data-testid="module-choice">
            <mat-form-field subscriptSizing="dynamic">
              <mat-label>{{ text('workflowModule') }}</mat-label>
              <!-- The choice is empty while the chosen module is not one the user sees. -->
              <mat-select [value]="chosenModuleIfSeen()" (selectionChange)="shell().chooseModule($event.value)">
                @for (id of moduleIds(); track id) {
                  <mat-option [value]="id">{{ id }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
          </div>
        }
      }
      <h2>{{ text('partsOfTheModule') }}</h2>
      <mat-list data-testid="parts-of-the-module">
        @for (part of waysToTheParts(); track part.name) {
          <mat-list-item [attr.data-part]="part.name">
            @if (part.way.path) {
              <a [href]="part.way.path" (click)="$event.preventDefault(); shell().navigate(part.way.path)">{{ part.way.label }}</a>
            } @else {
              <span>{{ part.way.label }}</span>
            }
          </mat-list-item>
        }
      </mat-list>
      <h2>{{ text('extensionPoints') }}</h2>
      <mat-list data-testid="extension-points">
        @for (point of waysToTheExtensionPoints(); track point.point) {
          <mat-list-item [attr.data-extension-point]="point.point">
            @if (point.way.path) {
              <a [href]="point.way.path" (click)="$event.preventDefault(); shell().navigate(point.way.path)">{{ point.way.label }}</a>
            } @else {
              <span>{{ point.way.label }}</span>
            }
          </mat-list-item>
        }
      </mat-list>
      @if (devShellPages().length > 0) {
        <h2>{{ text('pagesOfTheDevShell') }}</h2>
        <mat-list data-testid="dev-shell-pages">
          @for (page of devShellPages(); track page.path) {
            <mat-list-item>
              <a [href]="page.path" (click)="$event.preventDefault(); shell().navigate(page.path)">{{ page.title }}</a>
            </mat-list-item>
          }
        </mat-list>
      }
      <a href="/columns" data-testid="link-to-the-columns" (click)="$event.preventDefault(); shell().navigate('/columns')">{{ text('columnsOfTheLists') }}</a>
    </div>
  `,
})
export class StartPageComponent {
  readonly shell = input.required<AngularDevShell>();
  readonly state = input.required<DevShellState>();
  readonly modules = computed(() => this.state().startPage?.modules);
  readonly moduleIds = computed(() => (this.modules() ?? []).map((module) => module.id));
  readonly chosenModuleIfSeen = computed(() => (this.moduleIds().includes(this.state().chosenModuleId) ? this.state().chosenModuleId : undefined));
  readonly waysToTheParts = computed(() =>
    Object.keys(this.shell().options.componentsByName).map((name): { name: string; way: Way } => {
      const way = this.state().startPage?.waysToTheParts[name];
      if (way?.kind === 'page') return { name, way: { label: name, path: way.path } };
      if (!way) return { name, way: { label: name } };
      return { name, way: { label: `${name}: ${this.text(way.kind === 'header' ? 'partInTheHeader' : 'partNotShown')}` } };
    }),
  );
  readonly waysToTheExtensionPoints = computed(() =>
    extensionPointsOf(this.shell().options).map((point: ExtensionPoint): { point: ExtensionPoint; way: Way } => {
      const startPage = this.state().startPage;
      const path = point === 'userTaskPage' ? startPage?.newestUserTaskPath : point === 'workflowPage' ? startPage?.newestWorkflowPath : undefined;
      return { point, way: { label: this.text(point), path } };
    }),
  );
  readonly devShellPages = computed(() =>
    (this.shell().options.devShellPages ?? []).map((page) => ({ path: `/dev-shell-pages/${page.id}`, title: titleOfThePage(page, this.state().language) })),
  );

  text(name: Parameters<typeof textOf>[0]): string {
    return textOf(name, this.state().language);
  }
}
