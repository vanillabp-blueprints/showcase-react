// The checks of the option `devShellPages`. A page has the route `/dev-shell-pages/<id>`, so its id
// must be a short name and unique in the list. A wrong id stops the dev shell before it draws
// anything, with a note that names the id.
import type { DevShellPage } from './options';
import { translated } from './texts';

const aShortName = /^[a-z0-9-]+$/;

/** What is wrong with the ids of the pages, or undefined when every id is fine. */
export function problemOfTheDevShellPages(pages: DevShellPage<unknown>[]): string | undefined {
  const seen = new Set<string>();
  for (const { id } of pages) {
    if (typeof id !== 'string' || !aShortName.test(id)) {
      return `The page '${id}' of devShellPages has no short name as its id: use lower case letters, digits and '-' only.`;
    }
    if (seen.has(id)) {
      return `The page '${id}' of devShellPages is in the list twice: each id must be unique.`;
    }
    seen.add(id);
  }
  return undefined;
}

/** The title of a page in the language chosen, else in the first language of the cockpit, else its id. */
export function titleOfThePage(page: DevShellPage<unknown>, language: string): string {
  return translated(page.title, language, page.id);
}
