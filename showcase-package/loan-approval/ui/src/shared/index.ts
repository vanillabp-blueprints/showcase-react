// What the other parts of this module take from src/shared, imported as '@shared'. The client of
// the module API is not here: it has an alias of its own, '@gui-client', see src/shared/api.ts.

export { defineVueElement } from './vue-element.ts';
export { STYLE } from './style.ts';
export {
  approveLoanTextsOf,
  assessRiskTextsOf,
  callCustomerTextsOf,
  caseTextsOf,
  checkContractTextsOf,
  checkDocumentTextsOf,
  creditCheckTextsOf,
  overdraftFormTextsOf,
  overdraftTextsOf,
  rateManuallyTextsOf,
  startFormTextsOf,
  textsOf,
  withdrawTextsOf,
  type ApproveLoanTexts,
  type AssessRiskTexts,
  type CallCustomerTexts,
  type CaseTexts,
  type CheckContractTexts,
  type CheckDocumentTexts,
  type CreditCheckTexts,
  type OverdraftFormTexts,
  type OverdraftTexts,
  type RateManuallyTexts,
  type StartFormTexts,
  type WithdrawTexts,
} from './texts.ts';
