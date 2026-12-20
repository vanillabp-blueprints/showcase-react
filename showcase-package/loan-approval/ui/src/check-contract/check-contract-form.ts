// Visual entry CheckContractForm: the form of the user task "Check contract". It exports nothing.
// When the browser evaluates it, it defines the web component the data entry UserTaskForm names.
//
// The entry imports its own component and nothing else of the module's user interface, so the
// cockpit loads it only when somebody opens the task.

import { defineVueElement } from '@shared';
import { CHECK_CONTRACT_ELEMENT } from '@loan-approval';
import CheckContractForm from './CheckContractForm.vue';

defineVueElement(CHECK_CONTRACT_ELEMENT, CheckContractForm);
