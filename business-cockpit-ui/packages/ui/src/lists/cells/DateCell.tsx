import { Box, Tooltip } from '@mui/material';
import { useFormats } from '../../i18n/i18n';

function isToday(value: Date) {
  const now = new Date();
  return value.getFullYear() === now.getFullYear() && value.getMonth() === now.getMonth() && value.getDate() === now.getDate();
}

// A date of a row. A date of today shows the time, because the day is clear, and the date on
// mouse-over. Any other date shows the date, and the date with the time on mouse-over.
export function DateCell({ value }: { value?: string }) {
  const formats = useFormats();
  if (!value) {
    return null;
  }
  const date = new Date(value);
  const today = isToday(date);
  return (
    <Tooltip title={today ? formats.date(date) : formats.dateTime(date)}>
      <Box component="span" data-today={today}>
        {today ? formats.time(date) : formats.date(date)}
      </Box>
    </Tooltip>
  );
}
