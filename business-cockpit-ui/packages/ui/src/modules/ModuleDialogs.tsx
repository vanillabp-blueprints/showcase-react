import { Box, Dialog } from '@mui/material';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router';
import { useTexts } from '../i18n/i18n';
import { usePaths } from '../routes/useLocalisedAddress';
import { ModuleToasts } from '../toasts/Toasts';
import { cockpitSurface, type WaitingDialogFrame } from './cockpitSurface';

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
  const paths = usePaths();
  const { dialogFrames } = useSyncExternalStore(cockpitSurface.subscribe, cockpitSurface.whatIsShown);

  useEffect(() => {
    cockpitSurface.takeTheRouter({ navigate: (path) => void navigate(path), paths });
    return () => cockpitSurface.takeTheRouter(undefined);
  }, [navigate, paths]);

  return (
    <>
      {dialogFrames.map((frame) => (
        <DialogFrameOfAModule key={frame.id} frame={frame} />
      ))}
      <ModuleToasts />
    </>
  );
}
