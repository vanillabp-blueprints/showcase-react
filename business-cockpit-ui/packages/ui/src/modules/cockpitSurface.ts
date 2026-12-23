// What the module host needs of the screens of the cockpit: a move to another screen, the toasts
// of the modules and the frames of their dialogs. The host is created before the screens are
// drawn, so it hands its wishes to this store, and the component ModuleDialogs shows them.
import type { DialogFrame } from '@acme/bc-module-host';
import type { ProblemOfAPart } from './PartStatus';
import { defaultLanguage } from '../i18n/i18n';
import { pathsIn, type PathsOfTheScreens } from '../routes/paths';

export type NotificationLevel = 'info' | 'success' | 'warning' | 'error';

export interface ModuleNotification {
  id: number;
  level: NotificationLevel;
  /** The text a part passed, in the language it got. */
  text?: string;
  /** A part the cockpit could not show. The toast says it in the language the user works in. */
  problem?: ProblemOfAPart;
  sticky: boolean;
}

export interface WaitingDialogFrame {
  id: number;
  moduleId: string;
  /** The user closed the frame, for example with Escape. */
  whenDismissed: () => void;
  /** Called once the frame is drawn, with the element the host puts the web component into. */
  takeTheContainer: (container: Element) => void;
}

interface WhatIsShown {
  notifications: ModuleNotification[];
  dialogFrames: WaitingDialogFrame[];
}

let shown: WhatIsShown = { notifications: [], dialogFrames: [] };
let shownSoFar = 0;
const listeners = new Set<() => void>();
/** How the host moves to another screen: the router of the screens, and the paths in the language of the user. */
export interface RouterOfTheScreens {
  navigate: (path: string) => void;
  paths: PathsOfTheScreens;
}

let router: RouterOfTheScreens | undefined;

function change(next: WhatIsShown) {
  shown = next;
  listeners.forEach((listener) => listener());
}

export const cockpitSurface = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  whatIsShown: () => shown,

  /** The router of the screens; ModuleDialogs hands it in while it is drawn, again when the language changes. */
  takeTheRouter(routerOfTheScreens: RouterOfTheScreens | undefined) {
    router = routerOfTheScreens;
  },
  /** The paths of the screens in the language of the user. */
  paths: (): PathsOfTheScreens => router?.paths ?? pathsIn(defaultLanguage),
  navigate(path: string) {
    if (!router) {
      throw new Error(`The cockpit cannot move to ${path}, because no screen is drawn yet.`);
    }
    router.navigate(path);
  },

  showNotification(notification: Omit<ModuleNotification, 'id'>) {
    shownSoFar += 1;
    change({ ...shown, notifications: [...shown.notifications, { ...notification, id: shownSoFar }] });
  },
  removeNotification(id: number) {
    change({ ...shown, notifications: shown.notifications.filter((notification) => notification.id !== id) });
  },

  /** Draws a modal frame and resolves once the host may put the dialog into it. */
  openDialogFrame(moduleId: string, whenDismissed: () => void): Promise<DialogFrame> {
    shownSoFar += 1;
    const id = shownSoFar;
    return new Promise((resolve) => {
      const close = () => change({ ...shown, dialogFrames: shown.dialogFrames.filter((frame) => frame.id !== id) });
      const takeTheContainer = (container: Element) => resolve({ container, close });
      change({ ...shown, dialogFrames: [...shown.dialogFrames, { id, moduleId, whenDismissed, takeTheContainer }] });
    });
  },
};
