// Visual entry AssessRiskForm: the form of the user task "Assess risk". It exports nothing.
// When the browser evaluates it, it defines the web component the data entry UserTaskForm names.
//
// The entry imports its own component and nothing else of the module's user interface, so the
// cockpit loads it only when somebody opens the task.

import { defineVueElement } from '@shared';
import { ASSESS_RISK_ELEMENT } from '@loan-approval';
import AssessRiskForm from './AssessRiskForm.vue';

defineVueElement(ASSESS_RISK_ELEMENT, AssessRiskForm);
