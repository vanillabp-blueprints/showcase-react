import { Box } from '@mui/material';
import { useLanguage, useTexts } from '../../i18n/i18n';
import { CellText } from './CellText';

// The room for the decimal mark and the digits after it. Intl shows at most three digits after the
// mark by default, so every number of a column fits, and an integer keeps the same room empty.
const roomForTheFraction = '4ch';

const numberFormats = new Map<string, Intl.NumberFormat>();

function partsOfTheNumber(language: string, value: number) {
  let format = numberFormats.get(language);
  if (!format) {
    format = new Intl.NumberFormat(language);
    numberFormats.set(language, format);
  }
  const parts = format.formatToParts(value);
  const indexOfTheMark = parts.findIndex(({ type }) => type === 'decimal');
  const before = indexOfTheMark < 0 ? parts : parts.slice(0, indexOfTheMark);
  const after = indexOfTheMark < 0 ? [] : parts.slice(indexOfTheMark + 1);
  return {
    integer: before.map(({ value: text }) => text).join(''),
    mark: indexOfTheMark < 0 ? '' : parts[indexOfTheMark].value,
    fraction: after.map(({ value: text }) => text).join(''),
  };
}

// A number, right-aligned. The digits after the decimal mark sit in a room of the same width in
// every row, so the decimal marks of a column stand one below the other.
function NumberValue({ value }: { value: number }) {
  const { language } = useLanguage();
  const { integer, mark, fraction } = partsOfTheNumber(language, value);
  return (
    <Box component="span" data-value-kind="number" sx={{ display: 'block', textAlign: 'right', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
      {integer}
      <Box component="span" sx={{ display: 'inline-block', width: roomForTheFraction, textAlign: 'left' }}>
        {mark && <span data-decimal-mark>{mark}</span>}
        {fraction}
      </Box>
    </Box>
  );
}

// A single value of a column of a module, in the form of the user's language: a number with the
// separators of the language, a boolean as "Yes" or "No". Text stands left, every other value right.
export function ValueCell({ value }: { value: unknown }) {
  const texts = useTexts();
  if (value === undefined || value === null || value === '') {
    return null;
  }
  if (typeof value === 'number') {
    return <NumberValue value={value} />;
  }
  if (typeof value === 'boolean') {
    return (
      <Box component="span" data-value-kind="boolean" sx={{ display: 'block', textAlign: 'right' }}>
        {texts(value ? 'cells.yes' : 'cells.no')}
      </Box>
    );
  }
  return (
    <Box component="span" data-value-kind="text" sx={{ display: 'block', textAlign: 'left' }}>
      <CellText text={String(value)} />
    </Box>
  );
}
