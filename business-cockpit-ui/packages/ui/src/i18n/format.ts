// Numbers and dates in the form of the chosen language: `1,000,000` in English and `1.000.000` in
// German. The formatters of `Intl` know every language without data registered at the start, and
// one formatter is kept per language, so a switch of the language needs no reload.

const numberFormats = new Map<string, Intl.NumberFormat>();
const dateFormats = new Map<string, Intl.DateTimeFormat>();
const timeFormats = new Map<string, Intl.DateTimeFormat>();

function formatOf<T>(formats: Map<string, T>, language: string, create: () => T) {
  let format = formats.get(language);
  if (!format) {
    format = create();
    formats.set(language, format);
  }
  return format;
}

export function formatNumber(language: string, value: number) {
  return formatOf(numberFormats, language, () => new Intl.NumberFormat(language)).format(value);
}

// A date without the time, for example a due date.
export function formatDate(language: string, value: Date | string) {
  return formatOf(dateFormats, language, () => new Intl.DateTimeFormat(language, { dateStyle: 'medium' }))
    .format(new Date(value));
}

// A point in time, for example when a case was created: the date, a space and the time. Some
// languages put a comma or the word "at" between them, and the ISO form puts a `T` there. The list
// shows the same form in every place, so it builds it from both parts.
export function formatDateTime(language: string, value: Date | string) {
  return `${formatDate(language, value)} ${formatTime(language, value)}`;
}

// The hour and the minute of a point in time, for example a due date of today.
export function formatTime(language: string, value: Date | string) {
  return formatOf(timeFormats, language, () => new Intl.DateTimeFormat(language, { timeStyle: 'short' }))
    .format(new Date(value));
}

const timeWithSecondsFormats = new Map<string, Intl.DateTimeFormat>();

// The hour, the minute and the second, for the mouse-over of a time.
export function formatTimeWithSeconds(language: string, value: Date | string) {
  return formatOf(timeWithSecondsFormats, language, () => new Intl.DateTimeFormat(language, { timeStyle: 'medium' }))
    .format(new Date(value));
}
