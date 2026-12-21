// The boxes around a part, the same as in the cockpit, read from the finished cockpit: its base
// styles (the theme library and MUI's CssBaseline), the frame of the window, the application
// header, the page that fills the room below it, and the grid of the areas. The three dev shells
// draw the same elements with these classes, so a part gets the same room, the same scrolling and
// the same inherited properties as in the cockpit. The dev shell's own bar is no part of this chain.
const layoutStyleSheet = `
html {
  box-sizing: border-box;
  -webkit-text-size-adjust: 100%;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  overflow: visible;
}
*, *::before, *::after { box-sizing: inherit; }
strong, b { font-weight: 700; }
body {
  margin: 0;
  color: var(--bc-color-text);
  background-color: var(--bc-color-background);
  font-family: var(--bc-font-body);
  font-weight: 400;
  font-size: 1rem;
  line-height: 1.5;
  letter-spacing: 0.00938em;
}
.bc-dev-shell-frame { display: flex; flex-direction: column; height: 100dvh; }
.bc-dev-shell-app-header {
  display: flex;
  flex-direction: column;
  width: 100%;
  flex-shrink: 0;
  position: static;
  background-color: var(--bc-color-primary);
  color: var(--bc-color-on-primary);
  box-shadow: 0px 2px 4px -1px rgba(0,0,0,0.2), 0px 4px 5px 0px rgba(0,0,0,0.14), 0px 1px 10px 0px rgba(0,0,0,0.12);
}
.bc-dev-shell-toolbar { position: relative; display: flex; align-items: center; min-height: 56px; padding: 0 16px; gap: 24px; }
@media (orientation: landscape) { .bc-dev-shell-toolbar { min-height: 48px; } }
@media (min-width: 600px) { .bc-dev-shell-toolbar { min-height: 64px; padding: 0 24px; } }
.bc-dev-shell-title { color: inherit; text-decoration: none; margin: 0; font-size: 1.25rem; font-weight: 700; line-height: 1.6; letter-spacing: 0.0075em; }
.bc-dev-shell-page-header-place { flex-grow: 1; min-width: 0; display: flex; align-items: center; }
.bc-dev-shell-header-parts { display: flex; align-items: center; gap: 8px; }
.bc-dev-shell-content { flex: 1; min-height: 0; overflow: auto; display: flex; flex-direction: column; }
.bc-dev-shell-page { padding: 16px; flex: 1; min-height: 0; display: flex; flex-direction: column; }
.bc-dev-shell-areas {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(240px, 30%);
  grid-template-rows: minmax(0, 1fr) auto;
  grid-template-areas: "body information" "body actions";
  gap: 16px;
}
.bc-dev-shell-areas > section[data-bc-area] {
  min-width: 0;
  min-height: 0;
  overflow: auto;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: minmax(max-content, 1fr);
}
.bc-dev-shell-areas > section[data-bc-area] > * { grid-area: 1 / 1; }
.bc-dev-shell-areas > section[data-bc-area="body"] { grid-area: body; }
.bc-dev-shell-areas > section[data-bc-area="information"] { grid-area: information; }
.bc-dev-shell-areas > section[data-bc-area="actions"] { grid-area: actions; max-height: 50vh; }
.bc-dev-shell-areas > section[data-bc-area="all"] { grid-column: 1 / -1; grid-row: 1 / -1; }
`;

const idOfTheStyleElement = 'bc-dev-shell-layout';

/** Puts the layout into the head of the page once, after the styles of the design library. */
export function putTheLayoutIntoThePage(): void {
  if (document.getElementById(idOfTheStyleElement)) {
    return;
  }
  const styleElement = document.createElement('style');
  styleElement.id = idOfTheStyleElement;
  styleElement.textContent = layoutStyleSheet;
  document.head.append(styleElement);
}
