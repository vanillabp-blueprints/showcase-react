import { TextField } from '@mui/material';
import { useEffect, useState } from 'react';
import type { UserTask } from '../api/generated/official-gui-api';
import { useTexts } from '../i18n/i18n';
import { mayActOn } from '../tasks/actionAvailability';

// The note of the task as a field in the header, visible at once. It is saved when the user leaves
// the field. Enter leaves it as well, so the note is saved once.
export function NoteField({ userTask, writeNote }: { userTask: UserTask; writeNote: (text: string) => void }) {
  const texts = useTexts();
  const noteOnTheServer = userTask.note ?? '';
  const [draft, setDraft] = useState(noteOnTheServer);
  useEffect(() => setDraft(noteOnTheServer), [noteOnTheServer]);
  const saveWhenChanged = () => {
    if (draft !== noteOnTheServer) writeNote(draft);
  };
  return (
    <TextField
      size="small"
      name="note"
      placeholder={texts('tools.note')}
      value={draft}
      disabled={!mayActOn(userTask, 'note')}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={saveWhenChanged}
      onKeyDown={(event) => {
        if (event.key === 'Enter') (event.target as HTMLInputElement).blur();
      }}
      slotProps={{ htmlInput: { 'aria-label': texts('tools.note') }, input: { sx: { backgroundColor: 'background.paper' } } }}
      sx={{ width: 240, flexShrink: 0 }}
    />
  );
}
