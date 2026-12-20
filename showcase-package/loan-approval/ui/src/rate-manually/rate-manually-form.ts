// Visual entry RateManuallyForm: the form of the user task "Rate customer manually". It exports
// nothing. When the browser evaluates it, it defines the web component the data entry UserTaskForm
// names.
//
// The entry imports its own component and nothing else of the module's user interface, so the
// cockpit loads it only when somebody opens the task.

import { defineVueElement } from '@shared';
import { RATE_MANUALLY_ELEMENT } from '@loan-approval';
import RateManuallyForm from './RateManuallyForm.vue';

defineVueElement(RATE_MANUALLY_ELEMENT, RateManuallyForm);
