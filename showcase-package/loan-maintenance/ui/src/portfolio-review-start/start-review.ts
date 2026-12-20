// Visual entry StartReview: the button "Start portfolio review" for the header of the cockpit, and
// the dialog it opens. It exports nothing. When the browser evaluates it, it defines the two web
// components:
//
//   button  the button in the header. The data entry Header names it
//   form    the dialog. The button asks the cockpit to show it in a modal dialog
//
// A review which does not exist yet has no case page, so the button opens the dialog with
// openDialog(). The dialog calls the module API, and the module starts the process. Then the
// dialog closes itself with closeDialog() and hands over the number of the new review.
//
// The entry imports its own components and nothing else of the module's user interface. So the
// cockpit loads them only when it draws its header.

import { defineVueElement } from '@shared';
import { START_REVIEW_ELEMENTS } from '@loan-maintenance';
import StartReviewButton from './StartReviewButton.vue';
import StartReviewForm from './StartReviewForm.vue';

defineVueElement(START_REVIEW_ELEMENTS.button, StartReviewButton);
defineVueElement(START_REVIEW_ELEMENTS.form, StartReviewForm);
