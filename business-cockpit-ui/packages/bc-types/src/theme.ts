// The names of the CSS custom properties of the theme (Q-THEME-TOKENS). The theme library
// @acme/bc-theme sets their values on the root of the page. A part of a workflow module reads them
// inside its shadow root with var(), because custom properties pass into a shadow root.

export const THEME_TOKENS = Object.freeze({
  colorBackground: '--bc-color-background',
  colorBackgroundSubtle: '--bc-color-background-subtle',
  colorBackgroundSunken: '--bc-color-background-sunken',
  colorSurfaceAccent: '--bc-color-surface-accent',
  colorBorder: '--bc-color-border',
  colorBorderStrong: '--bc-color-border-strong',
  colorText: '--bc-color-text',
  colorTextMuted: '--bc-color-text-muted',
  colorTextSubtle: '--bc-color-text-subtle',
  colorAccentText: '--bc-color-accent-text',
  colorOnAccent: '--bc-color-on-accent',
  colorAccentGraphic: '--bc-color-accent-graphic',
  colorPrimary: '--bc-color-primary',
  colorPrimaryHover: '--bc-color-primary-hover',
  colorPrimaryEdge: '--bc-color-primary-edge',
  colorOnPrimary: '--bc-color-on-primary',
  shadow1: '--bc-shadow-1',
  shadow2: '--bc-shadow-2',

  fontBody: '--bc-font-body',
  fontDisplay: '--bc-font-display',
  fontMono: '--bc-font-mono',
  fontWeightRegular: '--bc-font-weight-regular',
  fontWeightBold: '--bc-font-weight-bold',
  fontSizeH1: '--bc-font-size-h1',
  fontSizeH2: '--bc-font-size-h2',
  fontSizeH3: '--bc-font-size-h3',
  fontSizeBody: '--bc-font-size-body',
  fontSizeSmall: '--bc-font-size-small',
  fontSizeCode: '--bc-font-size-code',
  lineHeightBody: '--bc-line-height-body',

  space1: '--bc-space-1',
  space2: '--bc-space-2',
  space3: '--bc-space-3',
  space4: '--bc-space-4',
  space5: '--bc-space-5',
  space6: '--bc-space-6',
  space8: '--bc-space-8',

  radiusSmall: '--bc-radius-sm',
  radiusMedium: '--bc-radius-md',
  radiusLarge: '--bc-radius-lg',
  radiusPill: '--bc-radius-pill',

  // The colours of the rows of the lists. The design system has none, see Q-THEME.
  rowNew: '--bc-row-new',
  rowChanged: '--bc-row-changed',
  rowRemoved: '--bc-row-removed',
  rowEnded: '--bc-row-ended',
  rowSuspendedText: '--bc-row-suspended-text',
} as const);

export type ThemeToken = keyof typeof THEME_TOKENS;
