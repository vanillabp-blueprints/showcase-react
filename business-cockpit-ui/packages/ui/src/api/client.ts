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

// The generated client throws only the body of an answer which is not a success, without its
// status. This error keeps the status, so a caller can tell "there is none" (404) from a fault.
export class GuiApiError extends Error {
  constructor(
    readonly status: number,
    readonly body: unknown,
  ) {
    super(`The GUI API answered ${status}.`);
  }
}

export function keepTheStatusOfEveryError(client: Pick<Client, 'interceptors'>) {
  client.interceptors.error.use((error, response) => (response ? new GuiApiError(response.status, error) : error));
}
