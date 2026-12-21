// The cockpit forwards every path below /wm/<workflowModuleId>/ to the web server of that module.
// The simulator plays these web servers: it serves the built files of the three test modules of
// e2e/modules. Any other module has no files here, so its manifest answers 404, as a module
// without parts does.

import { existsSync, readFileSync, statSync } from 'node:fs';
import type { ServerResponse } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';

export const modulePathPrefix = '/wm/';

const modulesFolder = join(import.meta.dirname, '..', 'modules');
const foldersOfTheTestModules = ['react-module', 'vue-module', 'angular-module'];

function moduleIdOf(folder: string): string {
  const packageJson = JSON.parse(readFileSync(join(modulesFolder, folder, 'package.json'), 'utf8')) as { bc: { workflowModuleId: string } };
  return packageJson.bc.workflowModuleId;
}

// The folder of the built files of each test module, by its workflow module id.
const distFolderOfModule = new Map(foldersOfTheTestModules.map((folder) => [moduleIdOf(folder), join(modulesFolder, folder, 'dist')]));

export const idsOfTheTestModules = [...distFolderOfModule.keys()];

const contentTypes: Record<string, string> = {
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.css': 'text/css; charset=utf-8',
};

// The file names carry a hash of their content, so they may be cached for good. The manifest has a
// fixed name and must never be taken from the cache.
function cacheControlOf(file: string) {
  return file.endsWith('bc-manifest.json') ? 'no-cache' : 'public, max-age=31536000, immutable';
}

/** Answers a path below /wm/. Every path the simulator cannot serve gets 404, never the user interface. */
export function answerModuleFileRequest(path: string, response: ServerResponse) {
  const [moduleId, ...rest] = path.slice(modulePathPrefix.length).split('/');
  const distFolder = distFolderOfModule.get(decodeURIComponent(moduleId));
  const file = distFolder ? normalize(join(distFolder, ...rest.map(decodeURIComponent))) : undefined;
  if (!distFolder || !file || !file.startsWith(distFolder + sep) || !existsSync(file) || !statSync(file).isFile()) {
    response.writeHead(404, { 'Content-Length': '0' }).end();
    return;
  }
  response
    .writeHead(200, {
      'Content-Type': contentTypes[extname(file)] ?? 'application/octet-stream',
      'Cache-Control': cacheControlOf(file),
    })
    .end(readFileSync(file));
}
