// The visual entry of the page of a loan case.
import { LoanPage } from '../components/loan-page.jsx';
import { names, PROCESS } from '../element-names.js';
import { defineReactElement } from './react-element.jsx';

defineReactElement(names.workflow(PROCESS, 'page'), LoanPage);
