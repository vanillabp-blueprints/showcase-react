// The visual entry of the page of a rental case.
import { RentalActions, RentalBody, RentalInformation, RentalPageAll } from '../components/rental-page.js';
import { names, PROCESS } from '../element-names.js';
import { defineVueElement } from './vue-element.js';

defineVueElement(names.workflow(PROCESS, 'body'), RentalBody);
defineVueElement(names.workflow(PROCESS, 'information'), RentalInformation);
defineVueElement(names.workflow(PROCESS, 'actions'), RentalActions);
defineVueElement(names.workflow(PROCESS, 'page'), RentalPageAll);
