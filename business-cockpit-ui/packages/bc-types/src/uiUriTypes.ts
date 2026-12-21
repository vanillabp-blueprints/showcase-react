// The values of `uiUriType` this cockpit and its workflow modules agree on (Q-UI-URI-TYPE).
// `ui-uri-types.json` at the root of the package holds the same list, and the types jar is
// generated from that file. A test of the module kit checks that both lists hold the same values.

/** The module's parts are ES modules named in bc-manifest.json; the cockpit loads them with import(). */
export const UI_URI_TYPE_ES_MODULES = 'ES_MODULES';
/** The module has pages of its own; the cockpit opens them in a tab of its own. */
export const UI_URI_TYPE_EXTERNAL = 'EXTERNAL';

export const UI_URI_TYPES = Object.freeze([UI_URI_TYPE_ES_MODULES, UI_URI_TYPE_EXTERNAL] as const);

/** One of the values this cockpit knows. The GUI API carries `uiUriType` as any string. */
export type KnownUiUriType = (typeof UI_URI_TYPES)[number];
