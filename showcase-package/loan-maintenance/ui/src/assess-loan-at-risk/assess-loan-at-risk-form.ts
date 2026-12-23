// Visual entry AssessLoanAtRiskForm: the form of the user task "Assess loan at risk". It exports
// nothing. When the browser evaluates it, it defines the web component the data entry UserTaskForm
// names.
//
// The entry imports its own component and nothing else of the module's user interface, so the
// cockpit loads it only when somebody opens the task.

import { defineVueElement } from '@shared';
import { ASSESS_LOAN_AT_RISK_ELEMENT } from '@loan-maintenance';
import AssessLoanAtRiskForm from './AssessLoanAtRiskForm.vue';

defineVueElement(ASSESS_LOAN_AT_RISK_ELEMENT, AssessLoanAtRiskForm);
