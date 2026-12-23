import { screenOfThePath } from '../routes/paths';
import { guardTheInput } from './leaveGuard';
import { nameOfTheListTab } from './openTaskTab';
import { isAListAlive } from './taskChannel';

// The opener is used only while it still shows one of the lists, in the path of any language: a list
// tab that went to another page is still open, and bringing it to the front would show that page.
const isTheListOf = (pathname: string) => ['myTasks', 'allTasks', 'cases'].includes(screenOfThePath(pathname)?.screen ?? '');

// How long the task tab waits for a list to answer on the channel.
const waitForAListInMilliseconds = 300;

// The list that opened this tab, while it is still open, of the cockpit's origin and on a list.
// Reading the address of a window of another origin throws, and that window is of no use either.
function listThatOpenedThisTab(): Window | null {
  try {
    const list = window.opener as Window | null;
    return list && !list.closed && list.location.origin === location.origin && isTheListOf(list.location.pathname) ? list : null;
  } catch {
    return null;
  }
}

interface WaysBack {
  // No list answered: this tab shows the list of all tasks itself.
  showTheListHere: () => void;
  // The tab is still open after it closed itself, because the user opened it, not a script.
  showWhereTheListIs: () => void;
}

/**
 * Brings the list to the front and closes the task tab. It must run inside the click of the user,
 * because a browser lets a page bring another window to the front only for a short time after a
 * click. So before the call that brings the list to the front, it waits for nothing but the first
 * answer of a list.
 */
export async function backToTheList({ showTheListHere, showWhereTheListIs }: WaysBack) {
  // Without this, the browser would ask a second time when the tab closes itself.
  guardTheInput(false);
  const list = listThatOpenedThisTab();
  if (list) {
    list.focus();
  } else if (await isAListAlive(waitForAListInMilliseconds)) {
    window.open('', nameOfTheListTab);
  } else {
    // `window.open` would open an empty tab here, so this tab shows the list instead.
    showTheListHere();
    return;
  }
  window.close();
  setTimeout(() => {
    if (!window.closed) showWhereTheListIs();
  }, waitForAListInMilliseconds);
}
