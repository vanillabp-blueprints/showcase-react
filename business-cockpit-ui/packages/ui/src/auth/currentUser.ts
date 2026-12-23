import { OfficialCurrentUserApi } from '../api/clients';
import type { User } from '../api/generated/official-gui-api';
import { sendTheBrowserToTheLogin } from './login';

const whoIsLoggedIn = new OfficialCurrentUserApi();

// Asks the backend who is logged in. Without a login the backend answers 401, and the client of the
// GUI API handles that like every other 401. An answer 200 without a body means the same: a request
// which logs in itself gets it, because only its answer carries the login cookie. Then the browser
// goes to the login here, and the promise never settles: the page is about to leave, and nothing
// should draw in the meantime.
export async function loadTheUserOrGoToTheLogin(): Promise<User> {
  const user = await whoIsLoggedIn.currentUser();
  if (!user?.id) {
    sendTheBrowserToTheLogin();
    return new Promise<User>(() => {});
  }
  return user;
}

// The groups that shape the screens. They come from the answer of the backend, which asks the user
// directory, and never from the login token: the token carries no groups.
export function groupIdsOf(user: User): string[] {
  return (user.groups ?? []).map((group) => group.id);
}
