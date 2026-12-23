import { Alert, Snackbar } from '@mui/material';
import { useEffect, useState } from 'react';
import { useTexts } from '../i18n/i18n';

// The toast that says a list could not be loaded. It names no status code and no text of the
// server, which would mean nothing to the user. `attempt` counts the failed loads, so each new
// failure shows the toast again, also after the user closed the last one.
export function ListError({ attempt }: { attempt: number }) {
  const texts = useTexts();
  const [isOpen, setOpen] = useState(false);
  useEffect(() => {
    setOpen(attempt > 0);
  }, [attempt]);
  const close = () => setOpen(false);
  return (
    <Snackbar open={isOpen} onClose={close} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
      <Alert severity="error" variant="filled" onClose={close}>
        {texts('lists.notLoaded')}
      </Alert>
    </Snackbar>
  );
}
