import type { ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import { DevShell, type DevShellOptions } from './generated/shared';
import { DevShellApp } from './DevShellApp';
import { reactRenderer } from './reactRenderer';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ReactDevShellOptions = DevShellOptions<ComponentType<any>>;

/** Draws the dev shell into the element with this id and starts it. */
export function bootstrapDevShell(elementId: string, options: ReactDevShellOptions): void {
  const place = document.getElementById(elementId);
  if (!place) {
    throw new Error(`The dev shell has no element with the id '${elementId}' to draw into.`);
  }
  const shell = new DevShell(options, reactRenderer);
  createRoot(place).render(<DevShellApp shell={shell} />);
  void shell.start();
}
