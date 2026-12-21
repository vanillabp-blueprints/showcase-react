// The page of a ride case, with the open user tasks of the case the current user may work on. The
// page asks for them with `getUserTasks`.
import { Component, effect, input, signal } from '@angular/core';
import type { BcElementProps, BcUserTask } from '@acme/bc-module-kit';

@Component({
  selector: 'ride-page',
  template: `<article data-testid="case-page" [attr.data-area]="props().area">
    <h2>{{ props().workflow?.title?.['en'] }}</h2>
    <ul data-testid="tasks-of-the-case" [attr.aria-busy]="tasks() === undefined">
      @for (userTask of tasks() ?? []; track userTask.id) {
        <li [attr.data-user-task-id]="userTask.id">{{ userTask.title?.['en'] }}</li>
      }
    </ul>
  </article>`,
})
export class RidePage {
  readonly props = input.required<BcElementProps>();
  readonly tasks = signal<BcUserTask[] | undefined>(undefined);
  private askedForWorkflowId: string | undefined;

  constructor() {
    // Each update brings a new wrapper of the same case, so the tasks are asked once per case.
    effect(() => {
      const workflow = this.props().workflow;
      if (!workflow?.id || workflow.id === this.askedForWorkflowId) return;
      this.askedForWorkflowId = workflow.id;
      workflow.getUserTasks(true, true).then(
        (userTasks) => this.tasks.set(userTasks),
        () => this.tasks.set([]),
      );
    });
  }
}
