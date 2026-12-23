// The texts of the user interface. Every text a user reads comes from a language file, one file per
// language, and never from the code. A component asks for a text by its key with `useTexts`.
import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { AppInformation } from '../api/generated/cockpit-gui-api';
import de from './de.json';
import en from './en.json';
import es from './es.json';
import fr from './fr.json';
import { languageSetting } from '../settings/settingKeys';
import { settings } from '../settings/settingsService';
import { formatDate, formatDateTime, formatNumber, formatTime } from './format';

export type TextKey = keyof typeof en;
type Texts = Partial<Record<TextKey, string>>;

// The default language of the interview (`Q-LANGUAGE-DEFAULT`).
export const defaultLanguage = 'en';

const textsOfEachLanguage: Record<string, Texts> = { en, de, fr, es };

// The languages on offer come from the backend, as one string in `additionalProperties` of
// `GET /app/info`, for example `en,de`. Without it only the default language is offered.
export function languagesOffered(appInformation: AppInformation): string[] {
  const languages = appInformation.additionalProperties?.languages;
  const offered = typeof languages === 'string' ? languages.split(',').map((language) => language.trim()).filter(Boolean) : [];
  return offered.length > 0 ? offered : [defaultLanguage];
}

// Puts the values into the placeholders of a text, for example `{count}`.
function fillIn(text: string, values: Record<string, string | number>) {
  return text.replace(/\{(\w+)\}/g, (placeholder, name: string) => (name in values ? String(values[name]) : placeholder));
}

// The one rule for a text that misses in the chosen language: take the default language, and if
// that is missing too, the first language there is. A header, a cell and the title of a row take
// their text from a map of languages with this function as well, so all of them behave the same.
export function textInLanguage(translations: Record<string, string | undefined>, language: string): string | undefined {
  return translations[language]
    ?? translations[defaultLanguage]
    ?? Object.values(translations).find((text) => text !== undefined);
}

export function translate(language: string, key: TextKey, values: Record<string, string | number> = {}) {
  const translations = Object.fromEntries(
    Object.entries(textsOfEachLanguage).map(([someLanguage, texts]) => [someLanguage, texts[key]]));
  return fillIn(textInLanguage(translations, language) ?? key, values);
}

interface ChosenLanguage {
  language: string;
  // The user chooses a language in the menu. The choice is kept as a setting of the user.
  chooseLanguage: (language: string) => void;
  // The frame takes the language the user chose earlier, in this or another browser.
  takeTheStoredLanguage: (offered: string[]) => Promise<void>;
}

const LanguageContext = createContext<ChosenLanguage>({
  language: defaultLanguage,
  chooseLanguage: () => {},
  takeTheStoredLanguage: async () => {},
});

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState(defaultLanguage);
  // Screen readers and the spelling of the browser follow the language of the page.
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  const chooseLanguage = useCallback((chosen: string) => {
    setLanguage(chosen);
    settings.write(languageSetting, chosen);
  }, []);
  const takeTheStoredLanguage = useCallback(async (offered: string[]) => {
    const stored = await settings.read<string>(languageSetting);
    if (stored && offered.includes(stored)) {
      setLanguage(stored);
    }
  }, []);
  const chosenLanguage = useMemo(
    () => ({ language, chooseLanguage, takeTheStoredLanguage }),
    [language, chooseLanguage, takeTheStoredLanguage],
  );
  return createElement(LanguageContext.Provider, { value: chosenLanguage }, children);
}

export function useLanguage() {
  return useContext(LanguageContext);
}

// Numbers and dates in the form of the language the user works in.
export function useFormats() {
  const { language } = useLanguage();
  return useMemo(() => ({
    number: (value: number) => formatNumber(language, value),
    date: (value: Date | string) => formatDate(language, value),
    dateTime: (value: Date | string) => formatDateTime(language, value),
    time: (value: Date | string) => formatTime(language, value),
  }), [language]);
}

// Returns a function that gives the text of a key in the language the user works in.
export function useTexts() {
  const { language } = useLanguage();
  return useMemo(
    () => (key: TextKey, values?: Record<string, string | number>) => translate(language, key, values),
    [language],
  );
}
