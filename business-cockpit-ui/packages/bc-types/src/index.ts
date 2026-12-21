// The contract between the ACME Business Cockpit and its workflow modules: the data of the GUI API,
// the interfaces a part gets, and every constant. No runtime code beyond constants, and no
// dependencies. A workflow module gets all of it through @acme/bc-module-kit.
export type * from './generated/official-gui-api/types.gen.js';
export * from './uiUriTypes.js';
export * from './person.js';
export * from './parts.js';
export * from './entries.js';
export * from './protocol.js';
export * from './manifest.js';
export * from './theme.js';
