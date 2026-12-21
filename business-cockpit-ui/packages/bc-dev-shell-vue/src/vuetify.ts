import { createVuetify } from 'vuetify';
import { colors, fonts } from '@acme/bc-theme';

// Vuetify with the colours of the cockpit's light look, from the values of the theme library.
// The dev shell imports each component it uses, so nothing is registered globally.
const themeColors = colors.light;

export const devShellVuetify = createVuetify({
  theme: {
    defaultTheme: 'cockpit',
    themes: {
      cockpit: {
        dark: false,
        colors: {
          background: themeColors.background,
          surface: themeColors.background,
          primary: themeColors.primary,
          secondary: themeColors.accentText,
          'on-primary': themeColors.onPrimary,
          'on-surface': themeColors.text,
          'on-background': themeColors.text,
        },
      },
    },
  },
  defaults: {
    global: { style: { fontFamily: fonts.body } },
  },
});
