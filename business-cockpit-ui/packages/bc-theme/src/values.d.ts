export interface ThemeColors {
  readonly background: string;
  readonly backgroundSubtle: string;
  readonly backgroundSunken: string;
  readonly surfaceAccent: string;
  readonly border: string;
  readonly borderStrong: string;
  readonly text: string;
  readonly textMuted: string;
  readonly textSubtle: string;
  readonly accentText: string;
  readonly onAccent: string;
  readonly accentGraphic: string;
  readonly primary: string;
  readonly primaryHover: string;
  readonly primaryEdge: string;
  readonly onPrimary: string;
}

export declare const colors: { readonly light: ThemeColors; readonly dark: ThemeColors };
export declare const fonts: {
  readonly body: string;
  readonly display: string;
  readonly mono: string;
  readonly weightRegular: number;
  readonly weightBold: number;
};
export declare const radii: { readonly small: number; readonly medium: number; readonly large: number; readonly pill: number };
export declare const spacingUnitInPixels: number;
