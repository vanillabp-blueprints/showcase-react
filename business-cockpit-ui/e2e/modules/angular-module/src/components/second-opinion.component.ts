// A dialog of the module. It shows the question it was opened with and closes with the answer.
// When closeDialog resolves, the dialog notes whether it was still on the page, so a test can see
// that the promise resolves before the dialog closes.
import { Component, input } from '@angular/core';
import type { BcElementProps } from '@acme/bc-module-kit';

@Component({
  selector: 'second-opinion',
  template: `<section data-testid="second-opinion-dialog">
    <p data-testid="question">{{ question() }}</p>
    <button type="button" data-testid="agree" (click)="answer(true)">Agree</button>
    <button type="button" data-testid="disagree" (click)="answer(false)">Disagree</button>
  </section>`,
})
export class SecondOpinion {
  readonly props = input.required<BcElementProps>();

  question() {
    return (this.props().data as { question?: string } | undefined)?.question;
  }

  answer(agreed: boolean) {
    const element = this.props().element;
    void this.props()
      .closeDialog({ agreed })
      .then(() => {
        document.body.dataset['closeDialogResolvedWhileOpen'] = String(element.isConnected);
      });
  }
}
