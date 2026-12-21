// The form of the user task "check licence", as one Vue component for the whole page. A
// functional component gets every property of the cockpit as a prop.
import { h } from 'vue';

export const CheckLicenceForm = ({ userTask, area }) =>
  h('form', { 'data-testid': 'form', 'data-area': area }, [h('h2', { 'data-testid': 'task-title' }, userTask?.title?.en)]);
