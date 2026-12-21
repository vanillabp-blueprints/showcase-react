// Picks what the page of a user task or a case draws, by the same rules as the cockpit:
// the areas it knows, else `all`, else nothing.
import { AREA_ALL, PAGE_AREAS, type BcPageParts } from '@acme/bc-module-kit';

export type PartsOfThePage =
  | { form: 'laid-out'; areas: Partial<Record<(typeof PAGE_AREAS)[number], string>> }
  | { form: 'all-in-one'; name: string }
  | { form: 'none' };

export function partsOfThePage(answer: BcPageParts | undefined): PartsOfThePage {
  if (!answer) {
    return { form: 'none' };
  }
  if (typeof answer.element === 'string') {
    return { form: 'all-in-one', name: answer.element };
  }
  const offered = answer.element;
  const knownAreas = PAGE_AREAS.filter((area) => typeof offered[area] === 'string');
  if (knownAreas.length > 0) {
    return { form: 'laid-out', areas: Object.fromEntries(knownAreas.map((area) => [area, offered[area]])) };
  }
  if (typeof offered[AREA_ALL] === 'string') {
    return { form: 'all-in-one', name: offered[AREA_ALL] };
  }
  return { form: 'none' };
}

/** Every name of web component the answer names, for the check of the names. */
export function namesOf(parts: PartsOfThePage): string[] {
  if (parts.form === 'all-in-one') {
    return [parts.name];
  }
  if (parts.form === 'laid-out') {
    return Object.values(parts.areas).filter((name): name is string => name !== undefined);
  }
  return [];
}
