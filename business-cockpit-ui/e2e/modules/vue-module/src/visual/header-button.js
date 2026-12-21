import { names } from '../element-names.js';
import { defineVueElement } from './vue-element.js';

defineVueElement(names.custom('new-rental'), (h, { workflowModule }) =>
  h('button', { type: 'button', 'data-testid': 'header-button', title: workflowModule?.id }, 'New rental'),
);
