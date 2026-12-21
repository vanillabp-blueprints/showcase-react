// Chromium logs every answer of a fetch with a status of 400 or more as a console error. Two such
// answers are normal, and the user interface cannot stop the line in the console:
// - a setting the user never wrote answers 404, the normal answer for a new user,
// - a row of a workflow module the registry does not know makes the module host ask for that one
//   module, and a module that is not registered, or that the user may not see, answers 404.
// A test that expects no console errors leaves out exactly these lines. Every other error stays a fault.
import type { ConsoleMessage } from '@playwright/test';

const pathsWhereA404IsNormal = ['/app/current-user/settings/', '/gui/api/v1/workflow-module/'];

export function isANormal404(message: ConsoleMessage) {
  return message.text().includes('404') && pathsWhereA404IsNormal.some((path) => message.location().url.includes(path));
}
