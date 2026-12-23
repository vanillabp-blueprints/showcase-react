// The dev shell for workflow modules in React. A module hands over its data entries, its
// components by name and its style, and `bootstrapDevShell` draws them as the cockpit does.
import '@acme/bc-theme/tokens.css';
import '@acme/bc-theme/rows.css';
export { bootstrapDevShell, type ReactDevShellOptions } from './bootstrap';
