// What a workflow module installs to bring its parts into the ACME Business Cockpit. It exports
// every type and constant of the types library again, so a module imports from this package only.
export * from '@acme/bc-types';
export * from './manifest.js';
