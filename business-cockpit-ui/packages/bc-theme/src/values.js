// The values of tokens.css for code that cannot read a CSS custom property, for example the theme
// of a component library, which computes colours from them. Keep both files the same.

const lightColors = Object.freeze({
  background: '#ffffff',
  backgroundSubtle: '#fffbf0',
  backgroundSunken: '#fdf4e0',
  surfaceAccent: '#ffe699',
  border: '#f0dfb8',
  borderStrong: '#bf9000',
  text: '#663300',
  textMuted: '#975e26',
  textSubtle: '#a36629',
  accentText: '#806000',
  onAccent: '#663300',
  accentGraphic: '#bf9000',
  primary: '#ffc000',
  primaryHover: '#e6ad00',
  primaryEdge: '#806000',
  onPrimary: '#663300',
});

const darkColors = Object.freeze({
  ...lightColors,
  background: '#181106',
  backgroundSubtle: '#211608',
  backgroundSunken: '#100b04',
  surfaceAccent: '#663300',
  border: '#3a2a10',
  borderStrong: '#ffc000',
  text: '#fff8eb',
  textMuted: '#c9bfb0',
  textSubtle: '#c9bfb0',
  accentText: '#ffc000',
  onAccent: '#ffe699',
  accentGraphic: '#ffc000',
  primaryEdge: 'transparent',
});

export const colors = Object.freeze({ light: lightColors, dark: darkColors });

export const fonts = Object.freeze({
  body: "'Carlito', Calibri, system-ui, sans-serif",
  display: "'Carlito', Calibri, system-ui, sans-serif",
  mono: "'JetBrains Mono', ui-monospace, monospace",
  weightRegular: 400,
  weightBold: 700,
});

/** The radii of the design system, in pixels. */
export const radii = Object.freeze({ small: 6, medium: 12, large: 20, pill: 999 });

/** The design system steps space by 4 pixels. */
export const spacingUnitInPixels = 4;
