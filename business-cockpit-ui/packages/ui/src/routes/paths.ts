// The paths of the screens of the interview (`Q-ROUTES`), one per language. No other code names
// them. The path of every language opens its screen in every language of the user interface, and
// the address then changes to the path of the viewer's language, see useLocalisedAddress.
import { defaultLanguage } from '../i18n/i18n';

/** The screens that have a path of their own. A task and a case add their id to the path of their list. */
export type Screen = 'allTasks' | 'myTasks' | 'task' | 'cases' | 'workflow' | 'notifications';

interface WordsOfTheLists {
  allTasks: string;
  myTasks: string;
  cases: string;
  notifications: string;
}

// A path has no umlaut and no accent: `ä` becomes `ae`, `â` becomes `a`.
const wordsOfEachLanguage: Record<string, WordsOfTheLists> = {
  en: { allTasks: 'tasks', myTasks: 'my-tasks', cases: 'workflows', notifications: 'notifications' },
  de: { allTasks: 'aufgaben', myTasks: 'meine-aufgaben', cases: 'vorgaenge', notifications: 'benachrichtigungen' },
  fr: { allTasks: 'taches', myTasks: 'mes-taches', cases: 'dossiers', notifications: 'notifications' },
  es: { allTasks: 'tareas', myTasks: 'mis-tareas', cases: 'casos', notifications: 'notificaciones' },
};

// The page of a task as the mail of the cockpit library links it without the paths of `Q-ROUTES`:
// `/aufgabe/<id>` in German and `/task/<id>` in every other language. An older mail, or a backend
// without the keys, still carries them, so they open the page of the task as well. The lists of
// the library, `/tasks` and `/aufgaben`, are paths of `Q-ROUTES` already.
const wordsOfATaskInTheMailsOfTheLibrary = ['task', 'aufgabe'];

const wordsIn = (language: string) => wordsOfEachLanguage[language] ?? wordsOfEachLanguage[defaultLanguage];

export interface PathsOfTheScreens {
  myTasks: string;
  allTasks: string;
  task: (userTaskId: string) => string;
  cases: string;
  workflow: (workflowId: string) => string;
  notifications: string;
}

/** The paths of the screens in one language. A language without paths of its own takes those of the default language. */
export function pathsIn(language: string): PathsOfTheScreens {
  const words = wordsIn(language);
  return {
    myTasks: `/${words.myTasks}`,
    allTasks: `/${words.allTasks}`,
    task: (userTaskId) => `/${words.allTasks}/${encodeURIComponent(userTaskId)}`,
    cases: `/${words.cases}`,
    workflow: (workflowId) => `/${words.cases}/${encodeURIComponent(workflowId)}`,
    notifications: `/${words.notifications}`,
  };
}

/** A screen the address shows, with the id of its task or case. */
export interface ScreenOfAnAddress {
  screen: Screen;
  id?: string;
}

/** Which screen a path shows, in whatever language it is written; undefined for any other path. */
export function screenOfThePath(pathname: string): ScreenOfAnAddress | undefined {
  const [first, id, ...rest] = pathname.split('/').filter(Boolean);
  if (first === undefined || rest.length > 0) return undefined;
  if (id !== undefined && wordsOfATaskInTheMailsOfTheLibrary.includes(first)) {
    return { screen: 'task', id: decodeURIComponent(id) };
  }
  for (const words of Object.values(wordsOfEachLanguage)) {
    if (id === undefined) {
      const list = (Object.keys(words) as Array<keyof WordsOfTheLists>).find((screen) => words[screen] === first);
      if (list) return { screen: list };
    } else if (first === words.allTasks) {
      return { screen: 'task', id: decodeURIComponent(id) };
    } else if (first === words.cases) {
      return { screen: 'workflow', id: decodeURIComponent(id) };
    }
  }
  return undefined;
}

/** The path of a screen in one language. */
export function pathOfTheScreen({ screen, id }: ScreenOfAnAddress, language: string): string {
  const paths = pathsIn(language);
  if (screen === 'task') return paths.task(id ?? '');
  if (screen === 'workflow') return paths.workflow(id ?? '');
  return paths[screen];
}

/**
 * The same screen in the path of another language. A path that shows no screen of the cockpit,
 * for example the page of a workflow module, stays as it is.
 */
export function pathInTheLanguage(pathname: string, language: string): string {
  const shown = screenOfThePath(pathname);
  return shown ? pathOfTheScreen(shown, language) : pathname;
}

/** The patterns of the router: every path of every language. A word two languages share comes once. */
export function routePatternsOf(screen: Screen): string[] {
  const patterns = Object.keys(wordsOfEachLanguage).map((language) => {
    const words = wordsIn(language);
    if (screen === 'task') return `/${words.allTasks}/:userTaskId`;
    if (screen === 'workflow') return `/${words.cases}/:workflowId`;
    return `/${words[screen]}`;
  });
  const patternsOfTheMails = screen === 'task' ? wordsOfATaskInTheMailsOfTheLibrary.map((word) => `/${word}/:userTaskId`) : [];
  return [...new Set([...patterns, ...patternsOfTheMails])];
}
