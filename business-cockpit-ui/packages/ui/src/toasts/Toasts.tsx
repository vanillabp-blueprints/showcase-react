import { Alert, Portal, Snackbar, type SnackbarCloseReason, type SnackbarOrigin } from '@mui/material';
import type { ReactElement } from 'react';
import { useSyncExternalStore } from 'react';
import { useTexts } from '../i18n/i18n';
import { cockpitSurface, type ModuleNotification } from '../modules/cockpitSurface';
import { noteOf } from '../modules/PartStatus';

// A toast that does not stay goes away after this time, as the toasts of the cockpit itself do.
export const toastShownForMs = 8000;

interface ToastAboveEveryDialogProps {
  open: boolean;
  /** Called by the close button of the toast, and when its time is up. */
  close: () => void;
  /** undefined: the toast stays until the user clicks it away. */
  autoHideDuration?: number;
  anchorOrigin: SnackbarOrigin;
  /** One element that takes a ref, such as an Alert, as the transition of the Snackbar needs it. */
  children: ReactElement;
}

// Every toast of the cockpit lies above every modal dialog, and the user can click it away while the
// dialog is open. A MUI Snackbar is drawn where React draws it, inside the page. An open MUI Dialog
// marks the page with aria-hidden and lies above it. So the toast is drawn into the body through a
// Portal: a toast that comes while a dialog is open is a sibling of the dialog, and its z-index
// lies above the dialog. Neither a click elsewhere in the page nor the Escape key closes a toast,
// only its own button or the time does. Escape belongs to the dialog.
export function ToastAboveEveryDialog({ open, close, autoHideDuration, anchorOrigin, children }: ToastAboveEveryDialogProps) {
  const closeWhenTheTimeIsUp = (_event: unknown, reason?: SnackbarCloseReason) => reason === 'timeout' && close();
  return (
    <Portal>
      <Snackbar open={open} onClose={closeWhenTheTimeIsUp} autoHideDuration={autoHideDuration ?? null} anchorOrigin={anchorOrigin}>
        {children}
      </Snackbar>
    </Portal>
  );
}

function NotificationOfAModule({ notification }: { notification: ModuleNotification }) {
  const texts = useTexts();
  const remove = () => cockpitSurface.removeNotification(notification.id);
  return (
    <ToastAboveEveryDialog
      open
      close={remove}
      autoHideDuration={notification.sticky ? undefined : toastShownForMs}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
    >
      <Alert severity={notification.level} variant="filled" onClose={remove} data-module-notification={notification.level}>
        {notification.problem ? noteOf(notification.problem, texts) : notification.text}
      </Alert>
    </ToastAboveEveryDialog>
  );
}

// The toasts the parts of the modules ask for with `cockpit.showNotification`, through the module
// host, and the notes about dialogs of the modules the cockpit could not show.
export function ModuleToasts() {
  const { notifications } = useSyncExternalStore(cockpitSurface.subscribe, cockpitSurface.whatIsShown);
  return (
    <>
      {notifications.map((notification) => (
        <NotificationOfAModule key={notification.id} notification={notification} />
      ))}
    </>
  );
}
