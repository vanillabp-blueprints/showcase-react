// Visual entry CallCustomerForm: the form of the user task "Call customer". It exports nothing.
// When the browser evaluates it, it defines the web component the data entry UserTaskForm names.
//
// The entry imports its own component and nothing else of the module's user interface, so the
// cockpit loads it only when somebody opens the task. Vue goes into a chunk of its own, which
// the other entries share.

import { defineVueElement } from '@shared';
import { CALL_CUSTOMER_ELEMENT } from '@loan-approval';
import CallCustomerForm from './CallCustomerForm.vue';

defineVueElement(CALL_CUSTOMER_ELEMENT, CallCustomerForm);
