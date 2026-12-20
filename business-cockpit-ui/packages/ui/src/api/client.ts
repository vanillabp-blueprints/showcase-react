// The one place that handles a lost login. Any request of the GUI API may answer 401 at any time,
// for example when the login reached its longest duration in the middle of the work. Then the
// browser goes to the login, and no error is shown.
import type { Client } from './generated/official-gui-api/client';
import { sendTheBrowserToTheLogin } from '../auth/login';

const unauthorized = 401;

export function goToTheLoginOnEvery401(client: Pick<Client, 'interceptors'>) {
  client.interceptors.response.use((response) => {
    if (response.status !== unauthorized) {
      return response;
    }
    sendTheBrowserToTheLogin();
    // The page leaves. An answer that never comes keeps the caller from showing an error.
    return new Promise<Response>(() => {});
  });
}
