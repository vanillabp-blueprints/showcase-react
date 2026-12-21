import { provideZonelessChangeDetection, type ApplicationConfig, type ApplicationRef } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { DevShellComponent } from './dev-shell.component';
import { DEV_SHELL_OPTIONS, type AngularDevShellOptions } from './options';

export { DEV_SHELL_OPTIONS, type AngularDevShellOptions };

/** The configuration of the dev shell's application: zoneless, as an Angular module in the cockpit. */
export function devShellConfig(options: AngularDevShellOptions): ApplicationConfig {
  return {
    providers: [provideZonelessChangeDetection(), { provide: DEV_SHELL_OPTIONS, useValue: options }],
  };
}

/** Starts the dev shell in the element `<div bc-dev-shell>` of the page. */
export function bootstrapDevShell(options: AngularDevShellOptions): Promise<ApplicationRef> {
  return bootstrapApplication(DevShellComponent, devShellConfig(options));
}
