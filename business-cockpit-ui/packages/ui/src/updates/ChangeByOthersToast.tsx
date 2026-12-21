import { Alert, Snackbar } from '@mui/material';

// The toast that tells the user that somebody else changed what is open. It stays until the user
// clicks it away: neither the time nor a click elsewhere closes it.
export function ChangeByOthersToast({ message, close }: { message: string | undefined; close: () => void }) {
  return (
    <Snackbar open={message !== undefined} anchorOrigin={{ vertical: 'top', horizontal: 'center' }}>
      <Alert severity="warning" variant="filled" onClose={close} data-change-by-others>
        {message}
      </Alert>
    </Snackbar>
  );
}
