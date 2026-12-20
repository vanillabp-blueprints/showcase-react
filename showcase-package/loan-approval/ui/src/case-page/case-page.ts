// Visual entry LoanApprovalPage: the page of a loan request. It exports nothing. When the browser
// evaluates it, it defines the web components the data entry WorkflowPage names:
//
//   all          the whole page in one web component, for a cockpit without areas
//   information  the data of the loan request
//   body         the open tasks of the case and its process, drawn with bpmn-js
//   actions      the actions on the whole case
//
// The entry imports its own components and nothing else of the module's user interface, so the
// cockpit loads the page only when it shows a case. The process loads bpmn-js with import() when
// it draws, so bpmn-js is a chunk of its own.

import { defineVueElement } from '@shared';
import { CASE_PAGE_ELEMENTS } from '@loan-approval';
import ActionsArea from './ActionsArea.vue';
import AllArea from './AllArea.vue';
import BodyArea from './BodyArea.vue';
import InformationArea from './InformationArea.vue';

defineVueElement(CASE_PAGE_ELEMENTS.all, AllArea);
defineVueElement(CASE_PAGE_ELEMENTS.information, InformationArea);
defineVueElement(CASE_PAGE_ELEMENTS.actions, ActionsArea);
defineVueElement(CASE_PAGE_ELEMENTS.body, BodyArea);
