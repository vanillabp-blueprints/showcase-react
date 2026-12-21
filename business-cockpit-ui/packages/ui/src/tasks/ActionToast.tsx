import { Alert } from '@mui/material';
import { toastShownForMs, ToastAboveEveryDialog } from '../toasts/Toasts';

// The toast that tells the user what became of an action. It goes away by itself after a while.
export function ActionToast({ message, close }: { message: string | undefined; close: () => void }) {
  return (
    <ToastAboveEveryDialog open={message !== undefined} close={close} autoHideDuration={toastShownForMs} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
      <Alert severity="warning" variant="filled" onClose={close} data-action-toast>
        {message}
      </Alert>
    </ToastAboveEveryDialog>
  );
}
