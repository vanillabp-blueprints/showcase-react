// Visual entry PortfolioReviewPage: the page of a portfolio review. It exports nothing. When the
// browser evaluates it, it defines the web components the data entry WorkflowPage names:
//
//   all          the whole page in one web component, for a cockpit without areas
//   information  the data of the portfolio review and its loans
//
// The page has no actions, so there is no web component for the area 'actions'.

import { defineVueElement } from '@shared';
import { PORTFOLIO_REVIEW_PAGE_ELEMENTS } from '@loan-maintenance';
import PortfolioReviewAllArea from './PortfolioReviewAllArea.vue';
import PortfolioReviewInformationArea from './PortfolioReviewInformationArea.vue';

defineVueElement(PORTFOLIO_REVIEW_PAGE_ELEMENTS.all, PortfolioReviewAllArea);
defineVueElement(PORTFOLIO_REVIEW_PAGE_ELEMENTS.information, PortfolioReviewInformationArea);
