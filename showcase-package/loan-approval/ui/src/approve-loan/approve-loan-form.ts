// Visual entry ApproveLoanForm: the form of the user task "Approve loan". It exports nothing.
// When the browser evaluates it, it defines the web component the data entry UserTaskForm names.
//
// The entry imports its own component and nothing else of the module's user interface, so the
// cockpit loads it only when somebody opens the task.

import { defineVueElement } from '@shared';
import { APPROVE_LOAN_ELEMENT } from '@loan-approval';
import ApproveLoanForm from './ApproveLoanForm.vue';

defineVueElement(APPROVE_LOAN_ELEMENT, ApproveLoanForm);
