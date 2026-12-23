// The form of the user task "confirm ride", one component for the whole page. Besides the title,
// the form has a few buttons which try the functions of the cockpit: a toast, a claim, a dialog of
// the module and a request nobody answers.
import { Component, input, signal } from '@angular/core';
import type { BcElementProps } from '@acme/bc-module-kit';
import { secondOpinionDialog } from '../element-names';

@Component({
  selector: 'confirm-ride-form',
  template: `<form data-testid="form" [attr.data-area]="props().area">
    <h2 data-testid="task-title">{{ props().userTask?.title?.['en'] }}</h2>
    <output data-testid="language">{{ props().language }}</output>
    <output data-testid="current-user">{{ currentUser() }}</output>
    <button type="button" data-testid="notify-sticky" (click)="warnAndStay()">Warn and stay</button>
    <button type="button" data-testid="notify-briefly" (click)="tellBriefly()">Tell briefly</button>
    <button type="button" data-testid="claim" (click)="props().userTask?.claim()">Claim</button>
    <button type="button" data-testid="unknown-action" (click)="askForSomethingNobodyKnows()">Ask for something nobody knows</button>
    <output data-testid="unknown-action-outcome">{{ refusal() }}</output>
    <button type="button" data-testid="second-opinion" (click)="askForASecondOpinion()">Ask for a second opinion</button>
    <output data-testid="opinion">{{ opinion() }}</output>
  </form>`,
  styles: `h2 { color: var(--bc-color-accent-text); }`,
})
export class ConfirmRideForm {
  readonly props = input.required<BcElementProps>();
  readonly opinion = signal<string | undefined>(undefined);
  readonly refusal = signal<string | undefined>(undefined);

  currentUser() {
    const user = this.props().currentUser;
    return user ? `${user.id}: ${user.groups?.join(', ')}` : '';
  }

  warnAndStay() {
    void this.props().showNotification({ level: 'warning', text: 'Check the pick-up address.', sticky: true });
  }

  tellBriefly() {
    void this.props().showNotification({ level: 'success', text: 'Saved.' });
  }

  askForSomethingNobodyKnows() {
    this.props()
      .request('acme.unknown')
      .then(
        () => this.refusal.set('none'),
        (error: { code: string }) => this.refusal.set(error.code),
      );
  }

  async askForASecondOpinion() {
    const answer = (await this.props().openDialog(secondOpinionDialog, { question: 'Is the ride fine?' })) as { agreed?: boolean } | undefined;
    this.opinion.set(answer?.agreed === undefined ? 'none' : answer.agreed ? 'agreed' : 'disagreed');
  }
}
