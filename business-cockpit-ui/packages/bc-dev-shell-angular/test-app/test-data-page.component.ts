// The page of devShellPages of the tests: it shows the user and the language it gets.
import { Component, input } from '@angular/core';
import type { CurrentUser } from '@acme/bc-module-kit';

@Component({
  selector: 'test-data-page',
  template: `<section data-testid="test-data-page">
    <p data-testid="test-data-user">{{ currentUser()?.id ?? 'nobody' }}</p>
    <p data-testid="test-data-language">{{ language() }}</p>
  </section>`,
})
export class TestDataPage {
  readonly currentUser = input<CurrentUser | undefined>();
  readonly language = input.required<string>();
}
