import { Alert, Box, Dialog, Snackbar, type SnackbarCloseReason } from '@mui/material';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router';
import { useTexts } from '../i18n/i18n';
import { cockpitSurface, type ModuleNotification, type WaitingDialogFrame } from './cockpitSurface';

// A toast that does not stay goes away after this time, as the toasts of the cockpit itself do.
const notificationShownForMs = 8000;

function NotificationOfAModule({ notification }: { notification: ModuleNotification }) {
  const remove = () => cockpitSurface.removeNotification(notification.id);
  // A click elsewhere in the page does not close a toast, only its own button or the time does.
  const closeUnlessClickedAway = (_event: unknown, reason?: SnackbarCloseReason) => reason !== 'clickaway' && remove();
  return (
    <Snackbar
      open
      onClose={closeUnlessClickedAway}
      autoHideDuration={notification.sticky ? null : notificationShownForMs}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
    >
      <Alert severity={notification.level} variant="filled" onClose={remove} data-module-notification={notification.level}>
        {notification.text}
      </Alert>
    </Snackbar>
  );
}

// The modal frame of one dialog. React draws no children into the container, so the web component
// the host puts there and the tree of React never mix.
function DialogFrameOfAModule({ frame }: { frame: WaitingDialogFrame }) {
  const texts = useTexts();
  const handOver = useRef(frame.takeTheContainer);
  const container = (element: HTMLDivElement | null) => {
    if (element) handOver.current(element);
  };
  return (
    <Dialog open onClose={frame.whenDismissed} aria-label={texts('parts.dialog', { module: frame.moduleId })} maxWidth="md">
      <Box ref={container} data-testid="module-dialog" sx={{ padding: 2 }} />
    </Dialog>
  );
}

// The dialogs and the toasts the parts of the modules ask for, through the module host. It also
// hands the router to the host, so a part can move to another screen.
export function ModuleDialogs() {
  const navigate = useNavigate();
  const { notifications, dialogFrames } = useSyncExternalStore(cockpitSurface.subscribe, cockpitSurface.whatIsShown);

  useEffect(() => {
    cockpitSurface.takeTheRouter((path) => void navigate(path));
    return () => cockpitSurface.takeTheRouter(undefined);
  }, [navigate]);

  return (
    <>
      {dialogFrames.map((frame) => (
        <DialogFrameOfAModule key={frame.id} frame={frame} />
      ))}
      {notifications.map((notification) => (
        <NotificationOfAModule key={notification.id} notification={notification} />
      ))}
    </>
  );
}
