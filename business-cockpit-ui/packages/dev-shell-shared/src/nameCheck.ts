// The check of a name of a web component, by the same rule as the cockpit's module host. The dev
// shell does not depend on the host, so the rule is written here a second time. A module author
// finds a wrong name in the dev shell, not first in the cockpit.
import { elementPrefix } from '@acme/bc-module-kit';

const reservedNames = new Set([
  'annotation-xml',
  'color-profile',
  'font-face',
  'font-face-src',
  'font-face-uri',
  'font-face-format',
  'font-face-name',
  'missing-glyph',
]);

const aCustomElementName = /^[a-z][a-z0-9._\-·À-￿]*-[a-z0-9._\-·À-￿]*$/;

/** What is wrong with the name, or undefined when the module may use it. */
export function problemOfTheName(name: string, moduleId: string, otherModuleIds: string[]): string | undefined {
  const prefix = elementPrefix(moduleId);
  if (!aCustomElementName.test(name) || reservedNames.has(name)) {
    return `'${name}' of module ${moduleId} is no valid name of a custom element; it must start with '${prefix}-'`;
  }
  if (!name.startsWith(`${prefix}-`)) {
    return `'${name}' of module ${moduleId} does not start with '${prefix}-'`;
  }
  const longerPrefixOfAnother = otherModuleIds
    .filter((otherId) => otherId !== moduleId)
    .map(elementPrefix)
    .find((otherPrefix) => otherPrefix.length > prefix.length && name.startsWith(`${otherPrefix}-`));
  if (longerPrefixOfAnother) {
    return `'${name}' of module ${moduleId} starts with '${longerPrefixOfAnother}-', the prefix of another module; it must start with '${prefix}-' only`;
  }
  return undefined;
}
