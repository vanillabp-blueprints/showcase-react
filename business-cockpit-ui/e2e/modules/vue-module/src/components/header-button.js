// The button of the module in the header of the cockpit.
import { h } from 'vue';

export const NewRentalButton = ({ workflowModule }) =>
  h('button', { type: 'button', 'data-testid': 'header-button', title: workflowModule?.id }, 'New rental');
