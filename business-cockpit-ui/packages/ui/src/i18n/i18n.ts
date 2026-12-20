// The texts of the user interface. Every text a user reads comes from a language file, one file per
// language, and never from the code. A component asks for a text by its key with `useTexts`.
import { createContext, createElement, useContext, useMemo, useState, type ReactNode } from 'react';
import en from './en.json';

export type TextKey = keyof typeof en;
type Texts = Partial<Record<TextKey, string>>;

// The default language of the interview (`Q-LANGUAGE-DEFAULT`).
export const defaultLanguage = 'en';

const textsOfEachLanguage: Record<string, Texts> = { en };

// Puts the values into the placeholders of a text, for example `{count}`.
function fillIn(text: string, values: Record<string, string | number>) {
  return text.replace(/\{(\w+)\}/g, (placeholder, name: string) => (name in values ? String(values[name]) : placeholder));
}

export function translate(language: string, key: TextKey, values: Record<string, string | number> = {}) {
  const text = textsOfEachLanguage[language]?.[key] ?? textsOfEachLanguage[defaultLanguage]?.[key] ?? key;
  return fillIn(text, values);
}

interface ChosenLanguage {
  language: string;
  chooseLanguage: (language: string) => void;
}

const LanguageContext = createContext<ChosenLanguage>({ language: defaultLanguage, chooseLanguage: () => {} });

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, chooseLanguage] = useState(defaultLanguage);
  const chosenLanguage = useMemo(() => ({ language, chooseLanguage }), [language]);
  return createElement(LanguageContext.Provider, { value: chosenLanguage }, children);
}

export function useLanguage() {
  return useContext(LanguageContext);
}

// Returns a function that gives the text of a key in the language the user works in.
export function useTexts() {
  const { language } = useLanguage();
  return useMemo(
    () => (key: TextKey, values?: Record<string, string | number>) => translate(language, key, values),
    [language],
  );
}
