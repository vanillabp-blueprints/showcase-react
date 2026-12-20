// What the other parts of this module take from src/shared, imported as '@shared'. The client of
// the module API is not here: it has an alias of its own, '@gui-client', see src/shared/api.ts.

export { defineVueElement } from './vue-element.ts';
export { STYLE } from './style.ts';
export {
  assessLoanAtRiskTextsOf,
  portfolioReviewTextsOf,
  startReviewTextsOf,
  textsOf,
  type AssessLoanAtRiskTexts,
  type PortfolioReviewTexts,
  type StartReviewTexts,
} from './texts.ts';
