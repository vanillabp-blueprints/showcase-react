// A small Maven repository server for a developer's machine. The organisation has no Maven
// repository of its own yet, so the UI jar goes into a folder. The upload script still speaks HTTP
// `PUT`, as it would to Nexus, Artifactory or a WebDAV server, so only the address changes when a
// company repository comes.
//
// It stores each `PUT` as a file below the folder, and answers `GET` and `HEAD` with these files.
// Like a plain WebDAV server it writes no `maven-metadata.xml` of its own.
//
//   node jars/local-maven-server.mjs [--port=8099] [--folder=<folder>]
//
// The folder is `jars/repository` unless `--folder` names another one. Maven reads it as a file
// repository (`file://<folder>`) as well as over HTTP from this server.

import { createReadStream, createWriteStream, existsSync, statSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, join, normalize, resolve, sep } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

export const defaultPort = 8099;
export const defaultFolder = join(dirname(fileURLToPath(import.meta.url)), 'repository');

/** The file of a path below the folder, or undefined for a path that leaves the folder. */
function fileOf(folder, path) {
  const relativePath = decodeURIComponent(path).replace(/^\/+/, '');
  const file = normalize(join(folder, relativePath));
  return relativePath !== '' && file.startsWith(folder + sep) ? file : undefined;
}

function isAllowed(request, credentials) {
  if (!credentials) {
    return true;
  }
  const expected = `Basic ${Buffer.from(`${credentials.username}:${credentials.password}`).toString('base64')}`;
  return request.headers.authorization === expected;
}

async function answer(request, response, folder, credentials) {
  if (!isAllowed(request, credentials)) {
    response.writeHead(401, { 'WWW-Authenticate': 'Basic realm="maven"', 'Content-Length': '0' }).end();
    return;
  }
  const file = fileOf(folder, new URL(request.url ?? '/', 'http://maven').pathname);
  if (!file) {
    response.writeHead(400, { 'Content-Length': '0' }).end();
    return;
  }
  if (request.method === 'PUT') {
    await mkdir(dirname(file), { recursive: true });
    await pipeline(request, createWriteStream(file));
    response.writeHead(201, { 'Content-Length': '0' }).end();
    return;
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD, PUT', 'Content-Length': '0' }).end();
    return;
  }
  if (!existsSync(file) || !statSync(file).isFile()) {
    response.writeHead(404, { 'Content-Length': '0' }).end();
    return;
  }
  response.writeHead(200, { 'Content-Length': String(statSync(file).size) });
  if (request.method === 'HEAD') {
    response.end();
    return;
  }
  await pipeline(createReadStream(file), response);
}

/**
 * Starts the server. Port 0 takes a free port. With credentials, every request needs them as
 * HTTP basic authentication, like a company repository.
 */
export function startLocalMavenServer({ folder = defaultFolder, port = defaultPort, credentials } = {}) {
  const absoluteFolder = resolve(folder);
  const server = createServer((request, response) => {
    answer(request, response, absoluteFolder, credentials).catch((error) => {
      console.error(`The local Maven repository failed on ${request.method} ${request.url}`, error);
      if (!response.headersSent) {
        response.writeHead(500, { 'Content-Length': '0' });
      }
      response.end();
    });
  });
  return new Promise((started) => {
    server.listen(port, '127.0.0.1', () => {
      const address = `http://127.0.0.1:${server.address().port}`;
      started({ address, folder: absoluteFolder, stop: () => new Promise((stopped) => server.close(stopped)) });
    });
  });
}

function optionOf(name) {
  return process.argv.find((argument) => argument.startsWith(`--${name}=`))?.slice(name.length + 3);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { address, folder } = await startLocalMavenServer({
    folder: optionOf('folder') ?? defaultFolder,
    port: Number(optionOf('port') ?? defaultPort),
  });
  console.log(`The local Maven repository answers at ${address}/ and stores into ${folder}`);
}
