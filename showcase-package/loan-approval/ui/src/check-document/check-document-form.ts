// Visual entry CheckDocumentForm: the form of the user task "Check document". It exports nothing.
// When the browser evaluates it, it defines the web component the data entry UserTaskForm names.
//
// The entry imports its own component and nothing else of the module's user interface, so the
// cockpit loads it only when somebody opens the task.

import { defineVueElement } from '@shared';
import { CHECK_DOCUMENT_ELEMENT } from '@loan-approval';
import CheckDocumentForm from './CheckDocumentForm.vue';

defineVueElement(CHECK_DOCUMENT_ELEMENT, CheckDocumentForm);
