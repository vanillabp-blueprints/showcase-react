// The cockpit forwards every path below /wm/<workflowModuleId>/ to the web server of that module.
// The simulator plays these web servers: it serves the built files of the three test modules of
// e2e/modules. Any other module has no files here, so its manifest answers 404, as a module
// without parts does.
//
// The conformance test of the VanillaBP kit starts the simulator with BC_SIMULATOR_MODULES set to
// the folder of the kit's built modules, one subfolder per module id. These modules are served in
// place of the test modules with the same id, and a module without a test module next to them.

import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { gzipSync } from 'node:zlib';

export const modulePathPrefix = '/wm/';

const modulesFolder = join(import.meta.dirname, '..', 'modules');
const foldersOfTheTestModules = ['react-module', 'vue-module', 'angular-module'];

function moduleIdOf(folder: string): string {
  const packageJson = JSON.parse(readFileSync(join(modulesFolder, folder, 'package.json'), 'utf8')) as { bc: { workflowModuleId: string } };
  return packageJson.bc.workflowModuleId;
}

function modulesServedInPlaceOfTheTestModules(): [string, string][] {
  const folder = process.env.BC_SIMULATOR_MODULES;
  if (!folder) {
    return [];
  }
  return readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => [entry.name, resolve(folder, entry.name)]);
}

// The folder of the built files of each module, by its workflow module id.
const distFolderOfModule = new Map([
  ...foldersOfTheTestModules.map((folder): [string, string] => [moduleIdOf(folder), join(modulesFolder, folder, 'dist')]),
  ...modulesServedInPlaceOfTheTestModules(),
]);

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

// The web server of a module compresses JavaScript and JSON and sends an ETag and the time of the
// last change. So the check of a manifest that did not change is a 304 without a body.
const compressedTypes = new Set(['.js', '.json']);

function hasNotChanged(request: IncomingMessage, etag: string, lastModified: Date) {
  const ifNoneMatch = request.headers['if-none-match'];
  if (ifNoneMatch !== undefined) {
    return ifNoneMatch.split(',').some((tag) => tag.trim() === etag);
  }
  const ifModifiedSince = request.headers['if-modified-since'];
  // An HTTP date has whole seconds only.
  return ifModifiedSince !== undefined && Math.floor(lastModified.getTime() / 1000) <= Math.floor(Date.parse(ifModifiedSince) / 1000);
}

/** Answers a path below /wm/. Every path the simulator cannot serve gets 404, never the user interface. */
export function answerModuleFileRequest(path: string, request: IncomingMessage, response: ServerResponse) {
  const [moduleId, ...rest] = path.slice(modulePathPrefix.length).split('/');
  const distFolder = distFolderOfModule.get(decodeURIComponent(moduleId));
  const file = distFolder ? normalize(join(distFolder, ...rest.map(decodeURIComponent))) : undefined;
  if (!distFolder || !file || !file.startsWith(distFolder + sep) || !existsSync(file) || !statSync(file).isFile()) {
    response.writeHead(404, { 'Content-Length': '0' }).end();
    return;
  }
  const content = readFileSync(file);
  const etag = `"${createHash('sha256').update(content).digest('base64url').slice(0, 27)}"`;
  const lastModified = statSync(file).mtime;
  const headers: Record<string, string> = {
    'Content-Type': contentTypes[extname(file)] ?? 'application/octet-stream',
    'Cache-Control': cacheControlOf(file),
    ETag: etag,
    'Last-Modified': lastModified.toUTCString(),
    Vary: 'Accept-Encoding',
  };
  if (hasNotChanged(request, etag, lastModified)) {
    response.writeHead(304, headers).end();
    return;
  }
  const mayCompress = compressedTypes.has(extname(file)) && /\bgzip\b/.test(String(request.headers['accept-encoding'] ?? ''));
  if (mayCompress) {
    response.writeHead(200, { ...headers, 'Content-Encoding': 'gzip' }).end(gzipSync(content));
    return;
  }
  response.writeHead(200, headers).end(content);
}
