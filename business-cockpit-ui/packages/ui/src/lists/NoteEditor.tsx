import { Button, TextField } from '@mui/material';
import { useState } from 'react';
import { useTexts } from '../i18n/i18n';

// The server takes at most this many characters, so the field stops the user there.
const longestNote = 10000;

// The field of a note and its button. An empty note clears the note.
export function NoteEditor({ note, save }: { note: string; save: (text: string) => void }) {
  const texts = useTexts();
  const [text, setText] = useState(note);
  return (
    <>
      <TextField
        label={texts('notes.label')}
        value={text}
        onChange={(event) => setText(event.target.value)}
        multiline
        minRows={2}
        autoFocus
        slotProps={{ htmlInput: { maxLength: longestNote } }}
      />
      <Button variant="contained" onClick={() => save(text.trim())}>
        {texts('notes.save')}
      </Button>
    </>
  );
}
