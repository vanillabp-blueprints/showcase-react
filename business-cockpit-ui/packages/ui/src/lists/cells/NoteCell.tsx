import { Box, IconButton } from '@mui/material';
import EditNoteIcon from '@mui/icons-material/EditNote';
import { useState } from 'react';
import { useTexts } from '../../i18n/i18n';
import { NoteEditor } from '../NoteEditor';
import { ToolPopover } from '../ToolPopover';

interface NoteCellProps {
  note?: string;
  taskTitle: string;
  mayWrite: boolean;
  writeNote: (text: string) => void;
}

// The note of one row, and the button that writes it. The field lies over the list.
export function NoteCell({ note, taskTitle, mayWrite, writeNote }: NoteCellProps) {
  const texts = useTexts();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const label = texts('notes.writeFor', { title: taskTitle });
  const close = () => setAnchor(null);
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
      <IconButton size="small" aria-label={label} disabled={!mayWrite} onClick={(event) => setAnchor(event.currentTarget)}>
        <EditNoteIcon fontSize="small" />
      </IconButton>
      <Box component="span" data-note sx={{ overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '20em' }}>
        {note}
      </Box>
      <ToolPopover label={label} anchor={anchor} close={close}>
        <NoteEditor
          note={note ?? ''}
          save={(text) => {
            close();
            writeNote(text);
          }}
        />
      </ToolPopover>
    </Box>
  );
}
