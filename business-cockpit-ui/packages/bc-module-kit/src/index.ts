// What a workflow module installs to bring its parts into the ACME Business Cockpit. It exports
// every type and constant of the types library again, so a module imports from this package only.
// The host side of the event protocol is not here; it is in @acme/bc-module-host.
export * from '@acme/bc-types';
export { BcManifestError, checkManifest, createManifest, entryUrl, readManifest } from './manifest.js';
export {
  BcRequestError,
  closeDialog,
  openDialog,
  receiveMessage,
  rejectOpenRequests,
  requestFromCockpit,
  sendTo,
  showNotification,
  toBcUserTask,
  toBcWorkflow,
} from './protocol.js';
export { defineBcElement } from './defineElement.js';
export { createElementNames, elementPrefix } from './elementNames.js';
