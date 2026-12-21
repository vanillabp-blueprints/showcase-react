// The one place that handles a lost login. Any request of the GUI API may answer 401 at any time,
// for example when the login reached its longest duration in the middle of the work. Then the
// page loads its own address again. The backend asks for the login before every page, keeps the
// address meanwhile, and brings the browser back to the same screen afterwards. No error is shown.
import type { Client } from './generated/official-gui-api/client';

export const unauthorized = 401;

// Also for an answer that comes past the generated client, such as the update stream.
export function loadThePageAgainForTheLogin() {
  window.location.assign(window.location.href);
}

export function loadThePageAgainOnEvery401(client: Pick<Client, 'interceptors'>) {
  client.interceptors.response.use((response) => {
    if (response.status !== unauthorized) {
      return response;
    }
    loadThePageAgainForTheLogin();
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

// The browser cancels the requests of a page that goes away, for example on a reload or when the
// user types another address. Such a request fails, but nothing went wrong, and the page is gone
// before it could show the error. Chromium may cancel the requests before it fires `pagehide`. So a
// failed request waits a moment first. A page that goes away runs no timer any more, and when the
// page is still there, the request fails as it would at once.
const waitBeforeAFailure = 250;
let isThePageGoingAway = false;
let isWatchingThePage = false;

function watchWhetherThePageGoesAway() {
  // Tests of single functions run without a browser and so without a page.
  if (isWatchingThePage || typeof window === 'undefined') return;
  isWatchingThePage = true;
  window.addEventListener('pagehide', () => {
    isThePageGoingAway = true;
  });
  // The browser may keep the page and show it again, for example after "back".
  window.addEventListener('pageshow', () => {
    isThePageGoingAway = false;
  });
}

// What has to happen before every ordinary request. The update stream registers here: a stream
// that waits for its next try connects at once, or a change the request causes falls into the gap.
const whatComesBeforeEveryRequest = new Set<() => void>();

export function doBeforeEveryRequest(step: () => void) {
  whatComesBeforeEveryRequest.add(step);
}

export function staySilentWhileThePageGoesAway(client: Pick<Client, 'setConfig'>) {
  watchWhetherThePageGoesAway();
  client.setConfig({
    fetch: async (...request: Parameters<typeof fetch>) => {
      whatComesBeforeEveryRequest.forEach((step) => step());
      try {
        return await fetch(...request);
      } catch (error) {
        await new Promise((resolve) => setTimeout(resolve, waitBeforeAFailure));
        if (isThePageGoingAway) {
          return new Promise<Response>(() => {});
        }
        throw error;
      }
    },
  });
}
