// Plays the web servers of the three test modules of e2e/modules for a running cockpit backend.
// The simulator serves their files itself. A running cockpit forwards /wm/<id>/ to the address the
// module registered with, so the fixtures register http://127.0.0.1:<port>/wm/<id> and this server
// answers with the same files and headers as the simulator.

import { createServer } from 'node:http';
import { answerModuleFileRequest, modulePathPrefix } from '../simulator/module-files.ts';
import { moduleServerPort } from '../fixtures/target.ts';

createServer((request, response) => {
  const path = new URL(request.url ?? '/', 'http://localhost').pathname;
  if (path.startsWith(modulePathPrefix)) {
    answerModuleFileRequest(path, request, response);
    return;
  }
  response.writeHead(404, { 'Content-Length': '0' }).end();
}).listen(moduleServerPort, '127.0.0.1', () => {
  console.log(`The module server serves the test modules on http://127.0.0.1:${moduleServerPort}${modulePathPrefix}`);
});
