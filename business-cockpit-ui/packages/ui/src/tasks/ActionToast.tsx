import { Alert, Snackbar, type SnackbarCloseReason } from '@mui/material';

// The toast that tells the user what became of an action. A click elsewhere in the page does not
// close it, only its own button or the time does.
export function ActionToast({ message, close }: { message: string | undefined; close: () => void }) {
  const closeUnlessClickedAway = (_event: unknown, reason?: SnackbarCloseReason) => {
    if (reason !== 'clickaway') {
      close();
    }
  };
  return (
    <Snackbar open={message !== undefined} onClose={closeUnlessClickedAway} autoHideDuration={8000} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
      <Alert severity="warning" variant="filled" onClose={close} data-action-toast>
        {message}
      </Alert>
    </Snackbar>
  );
}
