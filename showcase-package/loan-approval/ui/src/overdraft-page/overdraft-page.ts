// Visual entry OverdraftPage: the page of an overdraft request. It exports nothing. When the
// browser evaluates it, it defines the web components the data entry WorkflowPage names:
//
//   all          the whole page in one web component, for a cockpit without areas
//   information  the data of the overdraft request
//
// The page has no actions, so there is no web component for the area 'actions'.

import { defineVueElement } from '@shared';
import { OVERDRAFT_PAGE_ELEMENTS } from '@loan-approval';
import OverdraftAllArea from './OverdraftAllArea.vue';
import OverdraftInformationArea from './OverdraftInformationArea.vue';

defineVueElement(OVERDRAFT_PAGE_ELEMENTS.all, OverdraftAllArea);
defineVueElement(OVERDRAFT_PAGE_ELEMENTS.information, OverdraftInformationArea);
