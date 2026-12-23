import { TextField } from '@mui/material';
import { useEffect, useRef, useState } from 'react';
import { useTexts } from '../i18n/i18n';

interface NoteFieldProps {
  // The note as the server has it now.
  note: string | undefined;
  isDisabled: boolean;
  writeNote: (text: string) => void;
}

// The note of the open task or case as a field in the header, visible at once. It is saved when the
// user leaves the field. Enter leaves it as well, so the note is saved once. While the user is in
// the field, a new note from the server does not replace what the user types.
export function NoteField({ note, isDisabled, writeNote }: NoteFieldProps) {
  const texts = useTexts();
  const noteOnTheServer = note ?? '';
  const [draft, setDraft] = useState(noteOnTheServer);
  // A ref and no state: leaving the field must not put the old note back before the save answers.
  const isTyping = useRef(false);
  useEffect(() => {
    if (!isTyping.current) setDraft(noteOnTheServer);
  }, [noteOnTheServer]);
  const saveWhenChanged = () => {
    isTyping.current = false;
    if (draft !== noteOnTheServer) writeNote(draft);
  };
  return (
    <TextField
      size="small"
      name="note"
      placeholder={texts('tools.note')}
      value={draft}
      disabled={isDisabled}
      onChange={(event) => setDraft(event.target.value)}
      onFocus={() => (isTyping.current = true)}
      onBlur={saveWhenChanged}
      onKeyDown={(event) => {
        if (event.key === 'Enter') (event.target as HTMLInputElement).blur();
      }}
      slotProps={{ htmlInput: { 'aria-label': texts('tools.note') }, input: { sx: { backgroundColor: 'background.paper' } } }}
      sx={{ width: 240, flexShrink: 0 }}
    />
  );
}
