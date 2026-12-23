// The look of a cell, the same in all three frameworks, so their numbers compare. Each module makes
// one CSSStyleSheet of it and adopts it into the shadow root of every cell: one sheet per module, not
// one style element per cell.
export const cellStyle = `
.cell { display: inline-flex; align-items: center; gap: 6px; font: 13px/1 var(--bc-font-body, sans-serif); white-space: nowrap; }
.light { width: 10px; height: 10px; border-radius: 50%; }
.light.green { background: #2e7d32; } .light.amber { background: #ed6c02; } .light.red { background: #d32f2f; }
button { font: inherit; font-size: 11px; padding: 2px 8px; border-radius: 10px; border: 1px solid #888; background: #fff; cursor: pointer; }
button.done { background: #2e7d32; color: #fff; }`;

// The risk rating of a row: a traffic light from the number in its business id.
export function lightOf(row) {
  const number = Number(String(row.businessId ?? '').replace(/\D/g, '')) || 0;
  return ['green', 'amber', 'red'][number % 3];
}

export function adoptTheLook(place, sheet) {
  const root = place.getRootNode();
  if (root instanceof ShadowRoot && !root.adoptedStyleSheets.includes(sheet)) {
    root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
  }
}

export function sheetOf(css) {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  return sheet;
}
