// The visual entry of the button in the header.
import { NewLoanButton } from '../components/header-button.jsx';
import { names } from '../element-names.js';
import { defineReactElement } from './react-element.jsx';

defineReactElement(names.custom('new-loan'), NewLoanButton);
