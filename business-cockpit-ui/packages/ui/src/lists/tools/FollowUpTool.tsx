import { Button, TextField } from '@mui/material';
import { useState } from 'react';
import { useTexts } from '../../i18n/i18n';

function twoDigits(value: number) {
  return String(value).padStart(2, '0');
}

// The task comes back at the start of the chosen day, at 00:00 in the time zone of the browser.
// The server gets that moment in ISO 8601 with the offset of the time zone, for example
// `2026-12-01T00:00:00+01:00`.
export function startOfTheDay(day: string) {
  const [year, month, dayOfTheMonth] = day.split('-').map(Number);
  const start = new Date(year, month - 1, dayOfTheMonth);
  const minutesAheadOfUtc = -start.getTimezoneOffset();
  const sign = minutesAheadOfUtc < 0 ? '-' : '+';
  const offset = `${sign}${twoDigits(Math.floor(Math.abs(minutesAheadOfUtc) / 60))}:${twoDigits(Math.abs(minutesAheadOfUtc) % 60)}`;
  return `${day}T${twoDigits(start.getHours())}:${twoDigits(start.getMinutes())}:00${offset}`;
}

// The details of the tool "follow-up": the user picks a day, not a time, or deletes the date.
export function FollowUpDetails({ setFollowUp }: { setFollowUp: (timestamp: string | undefined) => void }) {
  const texts = useTexts();
  const [day, setDay] = useState('');
  return (
    <>
      <TextField
        type="date"
        label={texts('tools.followUpDay')}
        value={day}
        onChange={(event) => setDay(event.target.value)}
        autoFocus
        slotProps={{ inputLabel: { shrink: true } }}
      />
      <Button variant="contained" disabled={!day} onClick={() => setFollowUp(startOfTheDay(day))}>
        {texts('tools.setFollowUp')}
      </Button>
      <Button onClick={() => setFollowUp(undefined)}>{texts('tools.deleteFollowUp')}</Button>
    </>
  );
}
