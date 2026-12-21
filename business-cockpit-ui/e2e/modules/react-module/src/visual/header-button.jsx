import { names } from '../element-names.js';
import { defineReactElement } from './react-element.jsx';

function NewLoanButton({ currentUser, workflowModule }) {
  return (
    <button type="button" data-testid="header-button" title={`${workflowModule?.id} for ${currentUser?.id}`}>
      New loan
    </button>
  );
}

defineReactElement(names.custom('new-loan'), NewLoanButton);
