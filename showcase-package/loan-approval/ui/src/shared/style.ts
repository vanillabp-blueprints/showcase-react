// The style every web component of this module has. src/shared/vue-element.ts puts it into each
// shadow root, and the dev shell does the same with the `style` it is given. So the button and
// the form look the same in the cockpit and in the dev shell.
//
// Only the custom properties of the theme are used (the list THEME_TOKENS of @acme/bc-types), so
// the parts follow the theme of the cockpit, also in dark mode. The cockpit has no colour for an
// error, so the form takes the colour the cockpit uses for a removed row.

export const STYLE = `
:host { display: block; min-width: 0; font-family: inherit; font-size: 1rem; color: var(--text-color); overflow-wrap: anywhere; }
:host([hidden]) { display: none; }
* { box-sizing: border-box; }
h2 { font-size: 1.125rem; margin: 0 0 var(--space-4); }
h3 { font-size: 1rem; margin: var(--space-4) 0 var(--space-2); }
table { border-collapse: collapse; width: 100%; }
th, td { text-align: left; padding: var(--space-1) var(--space-2); border-bottom: 1px solid var(--border-strong); }
form { display: grid; gap: var(--space-3); min-width: min(34rem, 100%); max-width: 40rem; }
label, fieldset { display: grid; gap: var(--space-1); font-weight: 600; margin: 0; padding: 0; border: 0; min-width: 0; }
input, select, textarea { font: inherit; font-weight: 400; color: var(--text-color); background: var(--bg); padding: var(--space-2); border: 1px solid var(--border-strong); border-radius: var(--radius-sm); min-width: 0; }
input[aria-invalid='true'], select[aria-invalid='true'], textarea[aria-invalid='true'] { border-color: var(--bc-row-removed); }
.check { display: flex; align-items: center; gap: var(--space-2); }
dl { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: var(--space-1) var(--space-4); margin: 0 0 var(--space-4); }
dt { font-weight: 600; }
dd { margin: 0; }
.hint { font-weight: 400; color: var(--text-muted); margin: 0; }
.problem { font-weight: 400; color: var(--bc-row-removed); margin: 0; }
.rows { display: grid; gap: var(--space-2); }
.row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto; gap: var(--space-2); align-items: start; }
.buttons { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: var(--space-2); }
button { font: inherit; padding: var(--space-2) var(--space-4); border: 1px solid var(--border-strong); border-radius: var(--radius-sm); background: var(--bg); color: var(--text-color); cursor: pointer; white-space: nowrap; }
button.primary { background: var(--fill-primary); color: var(--on-primary); font-weight: 600; }
section { margin-bottom: var(--space-6, 1.5rem); }
.diagram { position: relative; height: 22rem; border: 1px solid var(--border-strong); border-radius: var(--radius-sm); background: var(--bg); }
.legend { display: flex; flex-wrap: wrap; gap: var(--space-4); margin: var(--space-2) 0 0; padding: 0; list-style: none; }
.legend li::before { content: ''; display: inline-block; width: 0.75rem; height: 0.75rem; margin-right: 0.375rem; border: 2px solid; border-radius: 0.125rem; vertical-align: -0.125rem; }
.legend .passed::before { background: var(--bc-process-passed-fill, #e3f1e4); border-color: var(--bc-process-passed-stroke, #2e7d32); }
.legend .current::before { background: var(--bc-process-current-fill, #fff1cc); border-color: var(--bc-process-current-stroke, #b26a00); }
tr.current td { font-weight: 600; }
button:disabled { opacity: 0.55; cursor: default; }
`;
