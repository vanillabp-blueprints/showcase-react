// The dev shell for workflow modules in Angular. A module hands over its data entries, its
// components by name and its style, and `bootstrapDevShell` starts a zoneless application with
// the dev shell, which draws them as the cockpit does. `devShellConfig` gives the configuration of
// that application, for a module that starts it itself.
export { bootstrapDevShell, devShellConfig, DEV_SHELL_OPTIONS, type AngularDevShellOptions } from './bootstrap';
export { DevShellComponent } from './dev-shell.component';
