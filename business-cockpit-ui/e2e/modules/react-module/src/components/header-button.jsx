// The button of the module in the header of the cockpit.
export function NewLoanButton({ currentUser, workflowModule }) {
  return (
    <button type="button" data-testid="header-button" title={`${workflowModule?.id} for ${currentUser?.id}`}>
      New loan
    </button>
  );
}
