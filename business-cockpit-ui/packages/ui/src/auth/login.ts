// The login belongs to the backend, never to the user interface. The user interface only sends
// the whole browser there, as a page and never with a fetch, because the browser has to follow
// the redirects to Keycloak and back.
const loginPathOfTheBackend = '/oauth2/authorization/keycloak';

export function sendTheBrowserToTheLogin() {
  window.location.assign(loginPathOfTheBackend);
}
