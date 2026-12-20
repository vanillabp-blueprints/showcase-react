import { Button, Toolbar } from '@mui/material';
import { useState, type ReactNode } from 'react';
import { useTexts } from '../i18n/i18n';
import { ToolPopover } from './ToolPopover';

// The toolbar above the rows of a list. It holds the tools, which act on the selected rows, and it
// is always shown, so the user sees what the list offers before choosing a row.
export function ListToolbar({ children }: { children: ReactNode }) {
  const texts = useTexts();
  return (
    <Toolbar
      role="toolbar"
      aria-label={texts('tools.title')}
      variant="dense"
      disableGutters
      data-list-toolbar
      sx={{ gap: 1, paddingX: 1, borderBottom: 1, borderColor: 'divider', flexShrink: 0, flexWrap: 'wrap' }}
    >
      {children}
    </Toolbar>
  );
}

interface ToolProps {
  label: string;
  icon: ReactNode;
  isDisabled: boolean;
  onClick: (button: HTMLElement) => void;
}

// One tool of the toolbar. A tool that acts on the selection is disabled while it has nothing to
// act on.
export function Tool({ label, icon, isDisabled, onClick }: ToolProps) {
  return (
    <Button size="small" startIcon={icon} disabled={isDisabled} onClick={(event) => onClick(event.currentTarget)}>
      {label}
    </Button>
  );
}

interface ToolWithDetailsProps {
  label: string;
  icon: ReactNode;
  isDisabled: boolean;
  details: (close: () => void) => ReactNode;
}

// A tool which needs more input before it acts. A click shows its details over the list.
export function ToolWithDetails({ label, icon, isDisabled, details }: ToolWithDetailsProps) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const close = () => setAnchor(null);
  return (
    <>
      <Tool label={label} icon={icon} isDisabled={isDisabled} onClick={setAnchor} />
      <ToolPopover label={label} anchor={anchor} close={close}>
        {anchor && details(close)}
      </ToolPopover>
    </>
  );
}
