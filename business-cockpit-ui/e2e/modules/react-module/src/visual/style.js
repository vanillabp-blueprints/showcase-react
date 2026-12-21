// The style every web component of the module writes into its shadow root. The dev shell writes
// the same, so a part looks the same there as in the cockpit.
export const style = `:host { display: block; font-family: var(--bc-font-body); color: var(--bc-color-text); }
button { font: inherit; border-radius: var(--bc-radius-pill); background: var(--bc-color-primary); color: var(--bc-color-on-primary); }`;
