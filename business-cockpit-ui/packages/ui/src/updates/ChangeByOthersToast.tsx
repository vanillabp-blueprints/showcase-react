import { Alert } from '@mui/material';
import { ToastAboveEveryDialog } from '../toasts/Toasts';

// The toast that tells the user that somebody else changed what is open. It stays until the user
// clicks it away: neither the time nor a click elsewhere closes it.
export function ChangeByOthersToast({ message, close }: { message: string | undefined; close: () => void }) {
  return (
    <ToastAboveEveryDialog open={message !== undefined} close={close} anchorOrigin={{ vertical: 'top', horizontal: 'center' }}>
      <Alert severity="warning" variant="filled" onClose={close} data-change-by-others>
        {message}
      </Alert>
    </ToastAboveEveryDialog>
  );
}
