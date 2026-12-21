import { InjectionToken, type Type } from '@angular/core';
import type { DevShellOptions } from './generated/shared';

/**
 * What a module hands over. A component gets everything the cockpit hands a part as one input
 * `props`, the same input its own web component sets.
 */
export type AngularDevShellOptions = DevShellOptions<Type<unknown>>;

export const DEV_SHELL_OPTIONS = new InjectionToken<AngularDevShellOptions>('the options of the dev shell');
