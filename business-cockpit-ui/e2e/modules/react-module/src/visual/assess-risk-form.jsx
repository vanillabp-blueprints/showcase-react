// The visual entry of the user task "assess risk": it defines a web component per area.
import { AssessRiskActions, AssessRiskForm, AssessRiskInformation } from '../components/assess-risk.jsx';
import { names, PROCESS, TASK } from '../element-names.js';
import { defineReactElement } from './react-element.jsx';

defineReactElement(names.userTask(PROCESS, TASK, 'form'), AssessRiskForm);
defineReactElement(names.userTask(PROCESS, TASK, 'information'), AssessRiskInformation);
defineReactElement(names.userTask(PROCESS, TASK, 'actions'), AssessRiskActions);
