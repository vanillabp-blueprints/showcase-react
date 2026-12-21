// The texts of the dev shell's own controls, in the languages of the cockpit (Q-LANGUAGES).
import type { Translatable } from '@acme/bc-module-kit';

export const languagesOfTheCockpit = ['en', 'de', 'fr', 'es'] as const;

const texts = {
  userTasks: { en: 'User tasks', de: 'Aufgaben', fr: 'Tâches', es: 'Tareas' },
  cases: { en: 'Cases', de: 'Vorgänge', fr: 'Dossiers', es: 'Casos' },
  pickAnEntry: { en: 'Pick an entry', de: 'Eintrag wählen', fr: 'Choisir une entrée', es: 'Elegir una entrada' },
  more: { en: 'More entries', de: 'Weitere Einträge', fr: 'Plus d’entrées', es: 'Más entradas' },
  noEntries: { en: 'No entries', de: 'Keine Einträge', fr: 'Aucune entrée', es: 'Sin entradas' },
  user: { en: 'User', de: 'Benutzer', fr: 'Utilisateur', es: 'Usuario' },
  noUser: { en: 'No user', de: 'Kein Benutzer', fr: 'Aucun utilisateur', es: 'Ningún usuario' },
  language: { en: 'Language', de: 'Sprache', fr: 'Langue', es: 'Idioma' },
  startPage: { en: 'Start page', de: 'Startseite', fr: 'Page d’accueil', es: 'Página de inicio' },
  partsOfTheModule: { en: 'Parts of the module', de: 'Teile des Moduls', fr: 'Parties du module', es: 'Partes del módulo' },
  chooseAUser: {
    en: 'Choose a user to see the user tasks and cases of the simulator.',
    de: 'Wähle einen Benutzer, um die Aufgaben und Vorgänge des Simulators zu sehen.',
    fr: 'Choisis un utilisateur pour voir les tâches et les dossiers du simulateur.',
    es: 'Elige un usuario para ver las tareas y los casos del simulador.',
  },
  notTheModules: {
    en: 'The module has no part for this entry.',
    de: 'Das Modul hat keinen Teil für diesen Eintrag.',
    fr: 'Le module n’a aucune partie pour cette entrée.',
    es: 'El módulo no tiene ninguna parte para esta entrada.',
  },
  notFound: {
    en: 'The simulator does not know this entry.',
    de: 'Der Simulator kennt diesen Eintrag nicht.',
    fr: 'Le simulateur ne connaît pas cette entrée.',
    es: 'El simulador no conoce esta entrada.',
  },
  noComponent: {
    en: 'No component was handed over for the web component',
    de: 'Für diese Web-Komponente wurde keine Komponente übergeben:',
    fr: 'Aucun composant n’a été transmis pour le composant web',
    es: 'No se entregó ningún componente para el componente web',
  },
  // The same note as the cockpit's, so the author of a module reads the same words in both.
  wrongName: {
    en: 'The module {module} names the web component {element}. Its name must start with {prefix}- and with no prefix of another module.',
    de: 'Das Modul {module} nennt die Web-Komponente {element}. Ihr Name muss mit {prefix}- beginnen und mit keinem Präfix eines anderen Moduls.',
    fr: "Le module {module} nomme le composant web {element}. Son nom doit commencer par {prefix}- et par aucun préfixe d'un autre module.",
    es: 'El módulo {module} nombra el componente web {element}. Su nombre debe empezar por {prefix}- y por ningún prefijo de otro módulo.',
  },
  notAnsweredBySimulator: {
    en: 'The simulator does not answer this function:',
    de: 'Der Simulator beantwortet diese Funktion nicht:',
    fr: 'Le simulateur ne répond pas à cette fonction :',
    es: 'El simulador no responde a esta función:',
  },
  close: { en: 'Close', de: 'Schließen', fr: 'Fermer', es: 'Cerrar' },
  extensionPoints: { en: 'Extension points', de: 'Erweiterungspunkte', fr: 'Points d’extension', es: 'Puntos de extensión' },
  userTaskPage: {
    en: 'Page of a user task: the newest user task of the module',
    de: 'Seite einer Aufgabe: die neueste Aufgabe des Moduls',
    fr: 'Page d’une tâche : la tâche la plus récente du module',
    es: 'Página de una tarea: la tarea más reciente del módulo',
  },
  workflowPage: {
    en: 'Page of a case: the newest case of the module',
    de: 'Seite eines Vorgangs: der neueste Vorgang des Moduls',
    fr: 'Page d’un dossier : le dossier le plus récent du module',
    es: 'Página de un caso: el caso más reciente del módulo',
  },
  header: {
    en: 'Header: the buttons of the module are in the header above.',
    de: 'Kopfzeile: die Schaltflächen des Moduls stehen oben in der Kopfzeile.',
    fr: 'En-tête : les boutons du module sont dans l’en-tête en haut.',
    es: 'Cabecera: los botones del módulo están arriba en la cabecera.',
  },
  dialog: {
    en: 'Dialogs: a part opens them with openDialog.',
    de: 'Dialoge: ein Teil öffnet sie mit openDialog.',
    fr: 'Dialogues : une partie les ouvre avec openDialog.',
    es: 'Diálogos: una parte los abre con openDialog.',
  },
  yes: { en: 'Yes', de: 'Ja', fr: 'Oui', es: 'Sí' },
  no: { en: 'No', de: 'Nein', fr: 'Non', es: 'No' },
  needsAType: { en: 'Needs a type', de: 'Braucht einen Typ', fr: 'Type manquant', es: 'Falta un tipo' },
  workflowModule: { en: 'Workflow module', de: 'Workflow-Modul', fr: 'Module de workflow', es: 'Módulo de workflow' },
  noModuleSeen: {
    en: 'The user sees no workflow module.',
    de: 'Der Benutzer sieht kein Workflow-Modul.',
    fr: 'L’utilisateur ne voit aucun module de workflow.',
    es: 'El usuario no ve ningún módulo de workflow.',
  },
  pagesOfTheDevShell: { en: 'Pages of the dev shell', de: 'Seiten der Dev-Shell', fr: 'Pages du dev shell', es: 'Páginas del dev shell' },
  columnsOfTheLists: { en: 'Columns of the lists', de: 'Spalten der Listen', fr: 'Colonnes des listes', es: 'Columnas de las listas' },
  titleOfTheEntry: { en: 'Title', de: 'Titel', fr: 'Titre', es: 'Título' },
  noValue: { en: 'no value', de: 'kein Wert', fr: 'aucune valeur', es: 'sin valor' },
  noColumnsForTheEntry: {
    en: 'The module has no columns for this entry.',
    de: 'Das Modul hat keine Spalten für diesen Eintrag.',
    fr: 'Le module n’a aucune colonne pour cette entrée.',
    es: 'El módulo no tiene columnas para esta entrada.',
  },
  noUserTaskList: {
    en: 'The module hands over no function userTaskListColumns.',
    de: 'Das Modul übergibt keine Funktion userTaskListColumns.',
    fr: 'Le module ne transmet aucune fonction userTaskListColumns.',
    es: 'El módulo no entrega ninguna función userTaskListColumns.',
  },
  noWorkflowList: {
    en: 'The module hands over no function workflowListColumns.',
    de: 'Das Modul übergibt keine Funktion workflowListColumns.',
    fr: 'Le module ne transmet aucune fonction workflowListColumns.',
    es: 'El módulo no entrega ninguna función workflowListColumns.',
  },
  partInTheHeader: { en: 'in the header above', de: 'oben in der Kopfzeile', fr: 'dans l’en-tête en haut', es: 'arriba en la cabecera' },
  partNotShown: {
    en: 'no user task or case of the simulator shows it; a dialog is opened by a part',
    de: 'keine Aufgabe und kein Vorgang des Simulators zeigt ihn; einen Dialog öffnet ein Teil',
    fr: 'aucune tâche ni aucun dossier du simulateur ne la montre ; une partie ouvre un dialogue',
    es: 'ninguna tarea ni caso del simulador la muestra; un diálogo lo abre una parte',
  },
} satisfies Record<string, Record<(typeof languagesOfTheCockpit)[number], string>>;

export type DevShellText = keyof typeof texts;

/** A text of the dev shell in the language chosen. */
export function textOf(text: DevShellText, language: string): string {
  const translations: Record<string, string> = texts[text];
  return translations[language] ?? translations[languagesOfTheCockpit[0]];
}

/** A text of the dev shell in the language chosen, with each `{name}` replaced by its value. */
export function textWith(text: DevShellText, language: string, values: Record<string, string>): string {
  return textOf(text, language).replace(/\{(\w+)\}/g, (placeholder, name: string) => values[name] ?? placeholder);
}

/** A title of the GUI API in the language chosen, else in the first language of the cockpit. */
export function translated(title: Translatable | undefined, language: string, fallback = ''): string {
  if (!title) {
    return fallback;
  }
  return title[language] ?? title[languagesOfTheCockpit[0]] ?? Object.values(title)[0] ?? fallback;
}
