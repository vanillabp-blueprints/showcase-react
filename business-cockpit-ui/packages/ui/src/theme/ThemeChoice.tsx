// The look of the cockpit (`Q-THEME`). Without a choice of the user it follows the dark or light
// setting of the operating system. The switch in the menu may choose `light` or `dark` instead,
// and the choice is kept as the user setting `bc:theme`, so it follows the user into every browser.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { CssBaseline, ThemeProvider, useMediaQuery } from '@mui/material';
import { themeSetting } from '../settings/settingKeys';
import { settings } from '../settings/settingsService';
import { muiThemeFor, type Look } from './muiTheme';

export type ThemeChoice = 'system' | Look;

export const themeChoices: ThemeChoice[] = ['system', 'light', 'dark'];

const isAThemeChoice = (value: unknown): value is ThemeChoice => themeChoices.includes(value as ThemeChoice);

interface ChosenTheme {
  choice: ThemeChoice;
  // The user chooses the look in the menu. The page changes at once, without a reload.
  chooseTheme: (choice: ThemeChoice) => void;
  // The frame takes the look the user chose earlier, in this or another browser.
  takeTheStoredTheme: () => Promise<void>;
}

const ThemeChoiceContext = createContext<ChosenTheme>({
  choice: 'system',
  chooseTheme: () => {},
  takeTheStoredTheme: async () => {},
});

export function ThemeChoiceProvider({ children }: { children: ReactNode }) {
  const [choice, setChoice] = useState<ThemeChoice>('system');
  // Read at once, so a dark system does not see the light look for a moment first.
  const systemIsDark = useMediaQuery('(prefers-color-scheme: dark)', { noSsr: true });
  const systemLook: Look = systemIsDark ? 'dark' : 'light';
  const look: Look = choice === 'system' ? systemLook : choice;

  // The custom properties of the theme library, which the rows, the legend and the parts of the
  // modules read, switch on this attribute. `color-scheme` gives the scroll bars and the inputs
  // of the browser the same look.
  useEffect(() => {
    document.documentElement.dataset.bcTheme = look;
    document.documentElement.style.colorScheme = look;
  }, [look]);

  const chooseTheme = useCallback((chosen: ThemeChoice) => {
    setChoice(chosen);
    settings.write(themeSetting, chosen);
  }, []);
  const takeTheStoredTheme = useCallback(async () => {
    const stored = await settings.read<unknown>(themeSetting);
    if (isAThemeChoice(stored)) {
      setChoice(stored);
    }
  }, []);

  const chosenTheme = useMemo(() => ({ choice, chooseTheme, takeTheStoredTheme }), [choice, chooseTheme, takeTheStoredTheme]);
  const muiTheme = useMemo(() => muiThemeFor(look), [look]);
  return (
    <ThemeChoiceContext.Provider value={chosenTheme}>
      <ThemeProvider theme={muiTheme}>
        <CssBaseline />
        {children}
      </ThemeProvider>
    </ThemeChoiceContext.Provider>
  );
}

export function useThemeChoice() {
  return useContext(ThemeChoiceContext);
}
