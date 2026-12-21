import { names, PROCESS } from '../element-names.js';
import { defineVueElement } from './vue-element.js';

const section = (testId) => (h, { workflow, area }) => h('section', { 'data-testid': testId, 'data-area': area }, workflow?.title?.en);

defineVueElement(names.workflow(PROCESS, 'body'), section('case-page'));
defineVueElement(names.workflow(PROCESS, 'information'), section('information'));
defineVueElement(names.workflow(PROCESS, 'actions'), section('actions'));
defineVueElement(names.workflow(PROCESS, 'page'), section('case-page-all'));
