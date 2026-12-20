import { OfficialCurrentUserApi } from '../api/clients';
import type { User } from '../api/generated/official-gui-api';
import { sendTheBrowserToTheLogin } from './login';

const whoIsLoggedIn = new OfficialCurrentUserApi();

// Asks the backend who is logged in. Nobody logged in is an answer without a body, not an error
// status, so the check looks at the body. Without a user the browser goes to the login, and the
// promise never settles: the page is about to leave, and nothing should draw in the meantime.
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
