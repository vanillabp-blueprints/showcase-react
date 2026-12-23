// The cockpit checks every name it is going to draw, after the ask and before it loads anything.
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

// The hyphen every name needs is checked on its own. An expression with the same characters before and
// behind it can split a long row of hyphens in many ways, and takes quadratic time.
const onlyTheCharactersOfAName = /^[a-z][a-z0-9._\-·À-￿]*$/;
const isACustomElementName = (name: string) =>
  onlyTheCharactersOfAName.test(name) && name.includes('-') && !reservedNames.has(name);

/** What is wrong with the name, or undefined when the module may use it. */
export function problemOfTheName(name: string, moduleId: string, otherModuleIds: string[]): string | undefined {
  const prefix = elementPrefix(moduleId);
  if (!isACustomElementName(name)) {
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
