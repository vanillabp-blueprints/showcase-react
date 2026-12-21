import { textInLanguage, useLanguage } from '../../i18n/i18n';
import { CellText } from './CellText';

// A text per language: the text in the language of the user interface, or else in the default
// language, as every other text of the cockpit.
export function I18nCell({ value }: { value: unknown }) {
  const { language } = useLanguage();
  if (value === null || typeof value !== 'object') {
    return null;
  }
  const text = textInLanguage(value as Record<string, string | undefined>, language);
  return text === undefined ? null : <CellText text={text} />;
}
