import { createTheme } from '@mui/material/styles';
import { colors, fonts, radii, spacingUnitInPixels } from '@acme/bc-theme';

// The same MUI theme as the cockpit's light look, made from the values of the theme library. MUI
// computes shades and contrast colours from plain values, so it takes these and not the custom
// properties. Both come from the same design system.
const themeColors = colors.light;

export const devShellTheme = createTheme({
  palette: {
    mode: 'light',
    primary: { main: themeColors.primary, dark: themeColors.primaryHover, contrastText: themeColors.onPrimary },
    secondary: { main: themeColors.accentText, contrastText: themeColors.background },
    background: { default: themeColors.background, paper: themeColors.background },
    text: { primary: themeColors.text, secondary: themeColors.textMuted },
    divider: themeColors.border,
  },
  typography: {
    fontFamily: fonts.body,
    fontWeightRegular: fonts.weightRegular,
    fontWeightMedium: fonts.weightBold,
    fontWeightBold: fonts.weightBold,
  },
  shape: { borderRadius: radii.small },
  spacing: 2 * spacingUnitInPixels,
});
