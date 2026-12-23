// Visual entry OverdraftForm: the button "Request an overdraft" for the header of the cockpit, and
// the start form it opens. It exports nothing. When the browser evaluates it, it defines the two
// web components:
//
//   button  the button in the header. The data entry Header names it
//   form    the start form. The button asks the cockpit to show it in a modal dialog
//
// An overdraft request which does not exist yet has no case page, so the button opens the form
// with openDialog(), like the button "Request a loan" does. The form calls the module API, and the
// module starts the process. Then the form closes the dialog with closeDialog() and hands over the
// number of the new overdraft request.
//
// The entry imports its own components and nothing else of the module's user interface. So the
// cockpit loads them only when it draws its header.

import { defineVueElement } from '@shared';
import { OVERDRAFT_FORM_ELEMENTS } from '@loan-approval';
import RequestOverdraftButton from './RequestOverdraftButton.vue';
import RequestOverdraftForm from './RequestOverdraftForm.vue';

defineVueElement(OVERDRAFT_FORM_ELEMENTS.button, RequestOverdraftButton);
defineVueElement(OVERDRAFT_FORM_ELEMENTS.form, RequestOverdraftForm);
