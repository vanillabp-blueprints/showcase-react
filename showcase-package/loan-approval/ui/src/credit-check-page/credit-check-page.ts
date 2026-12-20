// Visual entry CreditCheckPage: the page of a credit check. It exports nothing. When the browser
// evaluates it, it defines the web components the data entry WorkflowPage names:
//
//   all          the whole page in one web component, for a cockpit without areas
//   information  the data of the credit check
//
// The page has no actions, so there is no web component for the area 'actions'.

import { defineVueElement } from '@shared';
import { CREDIT_CHECK_PAGE_ELEMENTS } from '@loan-approval';
import CreditCheckAllArea from './CreditCheckAllArea.vue';
import CreditCheckInformationArea from './CreditCheckInformationArea.vue';

defineVueElement(CREDIT_CHECK_PAGE_ELEMENTS.all, CreditCheckAllArea);
defineVueElement(CREDIT_CHECK_PAGE_ELEMENTS.information, CreditCheckInformationArea);
