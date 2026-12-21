// The visual entry of the user task "check licence".
import { CheckLicenceForm } from '../components/check-licence.js';
import { names, PROCESS, TASK } from '../element-names.js';
import { defineVueElement } from './vue-element.js';

defineVueElement(names.userTask(PROCESS, TASK, 'page'), CheckLicenceForm);
