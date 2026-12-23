// The text of a cell on the page of the columns, the same as the cockpit draws a column of a module
// by its `type`. The dev shell has no list, so it draws the text without the list's own looks.
import type { Column } from '@acme/bc-module-kit';
import { textOf, translated } from './texts';

/** A cell of the page of the columns: its text, or a cell whose path found no value. */
export type CellOfAColumn = { text: string } | { hasNoValue: true };

/** The value at the path of a column, with dots as separators, for example `details.customer.name`. */
export function valueAtThePath(row: object, path: string): unknown {
  return path
    .split('.')
    .reduce<unknown>((value, key) => (value !== null && typeof value === 'object' ? (value as Record<string, unknown>)[key] : undefined), row);
}

interface Person {
  id: string;
  displayShort?: string;
  email?: string;
}

const isAPerson = (value: unknown): value is Person => value !== null && typeof value === 'object' && typeof (value as Person).id === 'string';

const aDate = /^(\d{4})-(\d{2})-(\d{2})$/;
const aTime = /^(\d{2}):(\d{2})(?::(\d{2}))?/;

function dateText(language: string, value: Date) {
  return new Intl.DateTimeFormat(language, { dateStyle: 'medium' }).format(value);
}

function timeText(language: string, value: Date) {
  return new Intl.DateTimeFormat(language, { timeStyle: 'short' }).format(value);
}

function textOfTheType(value: unknown, column: Column, language: string): string {
  switch (column.type ?? 'value') {
    case 'i18n':
      return value !== null && typeof value === 'object' ? translated(value as Record<string, string>, language) : '';
    case 'person':
      return (Array.isArray(value) ? value : [value])
        .filter(isAPerson)
        .map((person) => person.displayShort || person.email || person.id)
        .join(', ');
    case 'date': {
      const [, year, month, day] = typeof value === 'string' ? (aDate.exec(value) ?? []) : [];
      // A date means that day wherever the user is, so it is read in the browser's time zone.
      return year === undefined ? '' : dateText(language, new Date(Number(year), Number(month) - 1, Number(day)));
    }
    case 'date-time':
      return typeof value === 'string' && !Number.isNaN(Date.parse(value)) ? `${dateText(language, new Date(value))} ${timeText(language, new Date(value))}` : '';
    case 'time': {
      const [, hours, minutes] = typeof value === 'string' ? (aTime.exec(value) ?? []) : [];
      if (hours === undefined) return '';
      const time = new Date();
      time.setHours(Number(hours), Number(minutes), 0, 0);
      return timeText(language, time);
    }
    default:
      if (typeof value === 'number') return new Intl.NumberFormat(language).format(value);
      if (typeof value === 'boolean') return textOf(value ? 'yes' : 'no', language);
      // An object needs a type, as the cockpit says too.
      if (typeof value === 'object') return textOf('needsAType', language);
      return String(value);
  }
}

export function cellOf(row: object, column: Column, language: string): CellOfAColumn {
  const value = valueAtThePath(row, column.path);
  if (value === undefined || value === null || value === '') {
    return { hasNoValue: true };
  }
  return { text: textOfTheType(value, column, language) };
}
