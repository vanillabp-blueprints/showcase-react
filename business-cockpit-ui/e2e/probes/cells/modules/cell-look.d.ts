export const cellStyle: string;
export function lightOf(row: { businessId?: string }): 'green' | 'amber' | 'red';
export function adoptTheLook(place: HTMLElement, sheet: CSSStyleSheet): void;
export function sheetOf(css: string): CSSStyleSheet;
