// The visual entry of the button in the header.
import { NewRentalButton } from '../components/header-button.js';
import { names } from '../element-names.js';
import { defineVueElement } from './vue-element.js';

defineVueElement(names.custom('new-rental'), NewRentalButton);
