// The logout belongs to the backend. It deletes the login cookie and ends the session at Keycloak
// as well, so a reload asks for a new login. The browser goes there as a whole page and never with
// a fetch, because it has to follow the redirects to Keycloak and back to the start page.
const logoutPathOfTheBackend = '/logout';

export function logOut() {
  window.location.assign(logoutPathOfTheBackend);
}
