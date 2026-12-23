// The colours of the rows of `Q-THEME`, as the custom properties of `@acme/bc-theme/rows.css`. Each
// has a light and a dark form there, so the code names only the property.
export const rowColours = {
  new: 'var(--bc-row-new)',
  changed: 'var(--bc-row-changed)',
  removed: 'var(--bc-row-removed)',
  ended: 'var(--bc-row-ended)',
  suspendedText: 'var(--bc-row-suspended-text)',
} as const;
