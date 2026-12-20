// The base path of the GUI API. It is set when the bundle is built, never read at run time:
// the cockpit answers the GUI API on the origin of the user interface, so the built bundle
// needs no other value. Only a test or a dev shell sets VITE_GUI_API_BASE_PATH.
// No other code of the user interface names this path.
const pathOfTheCockpit = '/gui/api/v1';

export const guiApiBasePath: string = import.meta.env.VITE_GUI_API_BASE_PATH || pathOfTheCockpit;
