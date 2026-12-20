// The one place that handles a lost login. Any request of the GUI API may answer 401 at any time,
// for example when the login reached its longest duration in the middle of the work. Then the
// page loads its own address again. The backend asks for the login before every page, keeps the
// address meanwhile, and brings the browser back to the same screen afterwards. No error is shown.
import type { Client } from './generated/official-gui-api/client';

const unauthorized = 401;

export function loadThePageAgainOnEvery401(client: Pick<Client, 'interceptors'>) {
  client.interceptors.response.use((response) => {
    if (response.status !== unauthorized) {
      return response;
    }
    window.location.assign(window.location.href);
    // The page leaves. An answer that never comes keeps the caller from showing an error.
    return new Promise<Response>(() => {});
  });
}
