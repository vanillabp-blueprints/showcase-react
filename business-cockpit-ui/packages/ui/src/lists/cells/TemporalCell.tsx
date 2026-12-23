import { Box, Tooltip } from '@mui/material';
import { useLanguage } from '../../i18n/i18n';
import { formatDate, formatDateTime, formatTime, formatTimeWithSeconds } from '../../i18n/format';

const datePattern = /^(\d{4})-(\d{2})-(\d{2})$/;
const timePattern = /^(\d{2}):(\d{2})(?::(\d{2}))?/;

// A date without a time means that day wherever the user is, so it is read as a day of the
// browser's own time zone, not as midnight in UTC.
function dayOf(value: string) {
  const [, year, month, day] = datePattern.exec(value) ?? [];
  return year === undefined ? undefined : new Date(Number(year), Number(month) - 1, Number(day));
}

function timeOfToday(value: string) {
  const [, hours, minutes, seconds] = timePattern.exec(value) ?? [];
  if (hours === undefined) return undefined;
  const time = new Date();
  time.setHours(Number(hours), Number(minutes), Number(seconds ?? 0), 0);
  return { time, hasSeconds: seconds !== undefined };
}

// A date of a column of a module, `YYYY-MM-DD`: the date in the form of the language.
export function DateValueCell({ value }: { value: unknown }) {
  const { language } = useLanguage();
  const day = typeof value === 'string' ? dayOf(value) : undefined;
  return day ? formatDate(language, day) : null;
}

// A point in time of a column of a module: the date, a space and the hour and minute, never the `T`
// of the ISO value. On mouse-over the same with the seconds.
export function DateTimeValueCell({ value }: { value: unknown }) {
  const { language } = useLanguage();
  if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) {
    return null;
  }
  return (
    <Tooltip title={`${formatDate(language, value)} ${formatTimeWithSeconds(language, value)}`}>
      <Box component="span" data-temporal="date-time">
        {formatDateTime(language, value)}
      </Box>
    </Tooltip>
  );
}

// A time of a column of a module, `hh:mm[:ss]`: the hour and the minute in the form of the
// language, and on mouse-over the seconds, if the value has them.
export function TimeValueCell({ value }: { value: unknown }) {
  const { language } = useLanguage();
  const parsed = typeof value === 'string' ? timeOfToday(value) : undefined;
  if (!parsed) {
    return null;
  }
  const shown = (
    <Box component="span" data-temporal="time">
      {formatTime(language, parsed.time)}
    </Box>
  );
  return parsed.hasSeconds ? <Tooltip title={formatTimeWithSeconds(language, parsed.time)}>{shown}</Tooltip> : shown;
}
