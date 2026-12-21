import { names, PROCESS, TASK } from '../element-names.js';
import { defineVueElement } from './vue-element.js';

defineVueElement(names.userTask(PROCESS, TASK, 'page'), (h, { userTask, area }) =>
  h('form', { 'data-testid': 'form', 'data-area': area }, [h('h2', { 'data-testid': 'task-title' }, userTask?.title?.en)]),
);
