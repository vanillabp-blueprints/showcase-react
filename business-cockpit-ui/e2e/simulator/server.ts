// The simulator of the UI repository. It stands in for the cockpit backend in the end-to-end
// tests, so they need no Java. The browser of a test opens the address of the simulator, as a
// developer opens the backend: the simulator answers its own paths and passes every other path
// to the dev server of the user interface. So both share one origin, and the login cookie
// travels along.

import { createHmac } from 'node:crypto';
import { createServer, request as forwardRequest, type IncomingMessage, type ServerResponse } from 'node:http';
import { answerBpmsApiRequest, bpmsApiBasePath } from './bpms-api.ts';
import { answerDevShellRequest, type DevShellAnswer } from './dev-shell-api.ts';
import { answerGuiApiRequest, guiApiBasePath, officialGuiApiBasePath } from './gui-api.ts';
import { answerModuleFileRequest, modulePathPrefix } from './module-files.ts';
import { SimulatorStore } from './store.ts';
import { openUpdateStream, sendFollowUp, sendUserTaskChange, sendWorkflowChange } from './update-stream.ts';
import { testUserById, testUsers, type TestUser } from './users.ts';

export const simulatorPort = Number(process.env.BC_SIMULATOR_PORT ?? 8079);
const devServer = { host: '127.0.0.1', port: Number(process.env.BC_DEV_SERVER_PORT ?? 5173) };

const store = new SimulatorStore();
store.listenToUserTaskChanges(sendUserTaskChange);
store.listenToWorkflowChanges(sendWorkflowChange);
store.listenToFollowUps(sendFollowUp);

// The login cookie holds a JWT of the user signed in, in the cookie the cockpit uses. The tests and
// the dev shells set it with `POST /dev-shell/user/{userId}`. The simulator signs the token with a
// fixed key of its own: the shape of the token matters here, not its security.
const loginCookieName = 'bc';
const keyOfTheTokens = 'the fixed key of the UI simulator, not a secret';

const base64Url = (text: string) => Buffer.from(text).toString('base64url');
const signatureOf = (headerAndPayload: string) => createHmac('sha256', keyOfTheTokens).update(headerAndPayload).digest('base64url');

function tokenOf(user: TestUser) {
  const header = base64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = base64Url(
    JSON.stringify({ sub: user.id, email: user.email, given_name: user.firstName, family_name: user.lastName, groups: user.groups, iat: Math.floor(Date.now() / 1000) }),
  );
  return `${header}.${payload}.${signatureOf(`${header}.${payload}`)}`;
}

/** The user of a token the simulator signed itself, or undefined for any other token. */
function userOfToken(token: string | undefined) {
  const [header, payload, signature] = (token ?? '').split('.');
  if (!header || !payload || signature !== signatureOf(`${header}.${payload}`)) {
    return undefined;
  }
  const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { sub?: string };
  return testUserById(claims.sub);
}

function signedInUser(request: IncomingMessage) {
  const cookies = (request.headers.cookie ?? '').split(';').map((cookie) => cookie.trim().split('='));
  return userOfToken(cookies.find(([name]) => name === loginCookieName)?.[1]);
}

function loginCookieHeader(userId: string | null) {
  const user = userId === null ? undefined : testUserById(userId);
  return user === undefined
    ? `${loginCookieName}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`
    : `${loginCookieName}=${tokenOf(user)}; Path=/; HttpOnly; SameSite=Lax`;
}

function answerDevShell(response: ServerResponse, devShellAnswer: DevShellAnswer) {
  if (devShellAnswer.signedInUserId !== undefined) {
    response.setHeader('Set-Cookie', loginCookieHeader(devShellAnswer.signedInUserId));
  }
  if (devShellAnswer.text !== undefined) {
    answerText(response, devShellAnswer.status, devShellAnswer.text);
    return;
  }
  answerJson(response, devShellAnswer.status, devShellAnswer.json);
}

async function readJsonBody(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    chunks.push(chunk as Buffer);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  if (text === '') {
    return undefined;
  }
  try {
    return JSON.parse(text);
  } catch {
    return Symbol('a body which is no JSON');
  }
}

function answerJson(response: ServerResponse, status: number, json?: unknown) {
  if (json === undefined) {
    // An answer without a body says so, as the cockpit does.
    response.writeHead(status, { 'Content-Length': '0' }).end();
    return;
  }
  response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(json));
}

function answerText(response: ServerResponse, status: number, text?: string) {
  if (text === undefined) {
    response.writeHead(status).end();
    return;
  }
  response.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' }).end(text);
}

// The login path of the backend. The backend sends the browser on to Keycloak. The simulator
// plays both and shows a page where a developer or a test picks one of the test users.
const loginPath = '/oauth2/authorization/keycloak';

function escapeHtml(text: string) {
  return text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);
}

function answerLoginPage(response: ServerResponse) {
  const buttons = testUsers
    .map((user) => `<button type="submit" name="user" value="${escapeHtml(user.id)}">${escapeHtml(user.id)}</button>`)
    .join('\n');
  response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(`<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>Simulated login</title></head>
<body>
<h1>Simulated login</h1>
<form method="post" action="${loginPath}">
${buttons}
</form>
</body>
</html>
`);
}

// The address a browser asked for before the login, kept like the backend keeps it in its session,
// so the login ends on the same page.
const savedAddressCookieName = 'bc-simulator-saved-address';

function savedAddress(request: IncomingMessage) {
  const cookies = (request.headers.cookie ?? '').split(';').map((cookie) => cookie.trim().split('='));
  const address = cookies.find(([name]) => name === savedAddressCookieName)?.[1];
  // Only an address of this origin, so the login never sends the browser elsewhere.
  const decoded = address === undefined ? '/' : decodeURIComponent(address);
  return decoded.startsWith('/') && !decoded.startsWith('//') ? decoded : '/';
}

// Like the backend: a page without a login goes to the login before any file of the user
// interface, and the address is kept for after the login. A program gets 401 instead, because a
// fetch cannot follow a redirect to the login.
function askForTheLogin(request: IncomingMessage, response: ServerResponse) {
  if (!(request.headers.accept ?? '').includes('text/html')) {
    answerText(response, 401);
    return;
  }
  response
    .writeHead(302, {
      'Set-Cookie': `${savedAddressCookieName}=${encodeURIComponent(request.url ?? '/')}; Path=/; HttpOnly; SameSite=Lax`,
      Location: loginPath,
    })
    .end();
}

// The logout of the backend deletes the login cookie and ends the session at Keycloak, which then
// sends the browser back to the start page. The simulator plays both in one step.
function logOutAndGoToTheStartPage(response: ServerResponse) {
  response.writeHead(302, { 'Set-Cookie': loginCookieHeader(null), Location: '/' }).end();
}

async function logInAndGoToTheSavedAddress(request: IncomingMessage, response: ServerResponse) {
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    chunks.push(chunk as Buffer);
  }
  const userId = new URLSearchParams(Buffer.concat(chunks).toString('utf8')).get('user');
  if (!userId || !testUserById(userId)) {
    answerText(response, 400, `There is no test user ${userId}.`);
    return;
  }
  response
    .writeHead(302, {
      'Set-Cookie': [loginCookieHeader(userId), `${savedAddressCookieName}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`],
      Location: savedAddress(request),
    })
    .end();
}

function passToDevServer(request: IncomingMessage, response: ServerResponse) {
  const forwarded = forwardRequest(
    { ...devServer, path: request.url, method: request.method, headers: request.headers },
    (answer) => {
      response.writeHead(answer.statusCode ?? 502, answer.headers);
      answer.pipe(response);
    },
  );
  forwarded.on('error', (error) => {
    console.error(`The dev server at ${devServer.host}:${devServer.port} does not answer ${request.url}: ${error.message}`);
    answerText(response, 502, 'The dev server of the user interface does not answer.');
  });
  request.pipe(forwarded);
}

function pathBelow(basePath: string, path: string) {
  return path === basePath || path.startsWith(`${basePath}/`) ? path.slice(basePath.length) || '/' : undefined;
}

async function answer(request: IncomingMessage, response: ServerResponse) {
  const method = request.method ?? 'GET';
  const url = new URL(request.url ?? '/', 'http://simulator');
  const path = url.pathname;
  const currentUser = signedInUser(request);

  const bpmsApiPath = pathBelow(bpmsApiBasePath, path);
  if (bpmsApiPath !== undefined) {
    const bpmsAnswer = answerBpmsApiRequest(store, method, bpmsApiPath, await readJsonBody(request));
    if (bpmsAnswer) {
      answerText(response, bpmsAnswer.status, bpmsAnswer.body);
      return;
    }
    console.error(`The BPMS API has no ${method} ${path}`);
    answerText(response, 404);
    return;
  }

  const guiApiPath = pathBelow(guiApiBasePath, path) ?? pathBelow(officialGuiApiBasePath, path);
  if (guiApiPath === '/updates' && method === 'GET') {
    if (!currentUser) {
      answerText(response, 401);
      return;
    }
    openUpdateStream(response);
    return;
  }
  // The simulator for the dev shells answers 200 without a body while no user is chosen, where the
  // cockpit answers 401.
  if (!currentUser && method === 'GET' && path === `${officialGuiApiBasePath}/app/current-user`) {
    answerJson(response, 200);
    return;
  }
  if (guiApiPath !== undefined) {
    const guiAnswer = answerGuiApiRequest(store, currentUser, method, guiApiPath, await readJsonBody(request), url.searchParams);
    if (guiAnswer?.text !== undefined) {
      answerText(response, guiAnswer.status, guiAnswer.text);
      return;
    }
    if (guiAnswer) {
      answerJson(response, guiAnswer.status, guiAnswer.json);
      return;
    }
    console.error(`The simulator does not answer ${method} ${path} yet`);
    answerText(response, 404);
    return;
  }

  if (path.startsWith('/dev-shell/') || path.startsWith('/simulator-api/')) {
    const devShellAnswer = answerDevShellRequest(store, currentUser, method, path, url.searchParams, method === 'POST' ? await readJsonBody(request) : undefined);
    if (devShellAnswer) {
      answerDevShell(response, devShellAnswer);
      return;
    }
    console.error(`The simulator does not answer ${method} ${path}`);
    answerText(response, 404);
    return;
  }

  if (path === loginPath) {
    if (method === 'POST') {
      await logInAndGoToTheSavedAddress(request, response);
      return;
    }
    answerLoginPage(response);
    return;
  }

  if (path === '/logout') {
    logOutAndGoToTheStartPage(response);
    return;
  }

  // The proxy to the workflow modules needs the login of the cockpit. Like the GUI API it answers
  // 401 without one, never the login page, because the user interface loads the files of a module
  // with fetch and import(), and neither can follow a redirect. The module checks the rights for
  // its own endpoints itself.
  if (path.startsWith(modulePathPrefix)) {
    if (!currentUser) {
      answerText(response, 401);
      return;
    }
    answerModuleFileRequest(path, request, response);
    return;
  }

  // The files of the user interface below /assets/ are open, as in the backend.
  if (!currentUser && !path.startsWith('/assets/')) {
    askForTheLogin(request, response);
    return;
  }

  passToDevServer(request, response);
}

createServer((request, response) => {
  answer(request, response).catch((error: unknown) => {
    console.error(`The simulator failed on ${request.method} ${request.url}`, error);
    answerText(response, 500, String(error));
  });
}).listen(simulatorPort, '127.0.0.1', () => {
  console.log(`The simulator answers at http://127.0.0.1:${simulatorPort}/`);
});
