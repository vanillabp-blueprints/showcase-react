// Uploads the UI jar and its pom with HTTP `PUT` into the Maven repository of the organisation, the
// path layout Nexus, Artifactory, GitHub Packages and a WebDAV server all take. For each file it
// uploads the checksums Maven and Gradle read: `.sha1`, `.md5`, `.sha256` and `.sha512`.
//
// - Release versions only. A version that ends in `-SNAPSHOT` is refused: the release of a backend
//   must not depend on a jar that can change under the same version. A build for trying something
//   out gets a version of its own, for example `1.4.0-snapshot.7`.
// - A release is uploaded once. The script asks with `HEAD` first and stops when the jar is there.
//
// The address and the credentials come from the environment, never from a file of the repository:
//
//   BC_MAVEN_REPOSITORY_URL       the address of the repository, by default the local Maven
//                                 repository server of jars/local-maven-server.mjs
//   BC_MAVEN_REPOSITORY_USERNAME  the user, if the repository asks for a login
//   BC_MAVEN_REPOSITORY_PASSWORD  the password or token of that user
//   BC_MAVEN_REPOSITORY_KEEPS_METADATA
//                                 "true" for Nexus and Artifactory, which write the
//                                 maven-metadata.xml of an artifact themselves after a `PUT`.
//                                 Otherwise, as for a WebDAV server and the local server, this
//                                 script writes that file.

import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defaultPort } from './local-maven-server.mjs';

const groupId = 'com.acme';
const artifactId = 'business-cockpit-ui';
const checksumAlgorithms = ['sha1', 'md5', 'sha256', 'sha512'];

const rootFolder = join(dirname(fileURLToPath(import.meta.url)), '..');

export class RefusedUpload extends Error {}

function checksumOf(content, algorithm) {
  return createHash(algorithm).update(content).digest('hex');
}

function headersOf(credentials, contentType) {
  const headers = { 'Content-Type': contentType };
  if (credentials) {
    headers.Authorization = `Basic ${Buffer.from(`${credentials.username}:${credentials.password}`).toString('base64')}`;
  }
  return headers;
}

async function put(address, content, credentials, contentType) {
  const answer = await fetch(address, { method: 'PUT', body: content, headers: headersOf(credentials, contentType) });
  if (!answer.ok) {
    throw new Error(`The Maven repository answers ${answer.status} to the upload of ${address}.`);
  }
}

async function putWithChecksums(address, content, credentials, contentType) {
  await put(address, content, credentials, contentType);
  for (const algorithm of checksumAlgorithms) {
    await put(`${address}.${algorithm}`, checksumOf(content, algorithm), credentials, 'text/plain');
  }
}

async function isThere(address, credentials) {
  const answer = await fetch(address, { method: 'HEAD', headers: headersOf(credentials, 'application/octet-stream') });
  if (answer.status === 404) {
    return false;
  }
  if (!answer.ok) {
    throw new Error(`The Maven repository answers ${answer.status} to the question for ${address}.`);
  }
  return true;
}

function versionsOfMetadata(metadata) {
  return [...(metadata ?? '').matchAll(/<version>([^<]+)<\/version>/g)].map((match) => match[1]);
}

function metadataOf(versions, newest) {
  const lastUpdated = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
  return `<?xml version="1.0" encoding="UTF-8"?>
<metadata>
  <groupId>${groupId}</groupId>
  <artifactId>${artifactId}</artifactId>
  <versioning>
    <latest>${newest}</latest>
    <release>${newest}</release>
    <versions>
${versions.map((version) => `      <version>${version}</version>`).join('\n')}
    </versions>
    <lastUpdated>${lastUpdated}</lastUpdated>
  </versioning>
</metadata>
`;
}

// A plain repository keeps the list of versions in no file of its own. Maven needs it to find the
// newest release, for example for a version range. The versions there already are kept.
async function addVersionToMetadata(artifactAddress, version, credentials) {
  const address = `${artifactAddress}/maven-metadata.xml`;
  const answer = await fetch(address, { headers: headersOf(credentials, 'application/xml') });
  const known = answer.ok ? versionsOfMetadata(await answer.text()) : [];
  const versions = known.includes(version) ? known : [...known, version];
  await putWithChecksums(address, metadataOf(versions, version), credentials, 'application/xml');
}

/** Uploads jar and pom of one version. Throws RefusedUpload for a snapshot or a release that is there. */
export async function publishJars({ repositoryUrl, credentials, targetFolder, version, repositoryKeepsMetadata = false }) {
  if (version.endsWith('-SNAPSHOT')) {
    throw new RefusedUpload(
      `${version} is a snapshot. The Maven repository takes release versions only; a snapshot stays on the machine where it was built.`,
    );
  }
  const artifactAddress = `${repositoryUrl.replace(/\/+$/, '')}/${groupId.replaceAll('.', '/')}/${artifactId}`;
  const versionAddress = `${artifactAddress}/${version}`;
  const jarName = `${artifactId}-${version}.jar`;
  if (await isThere(`${versionAddress}/${jarName}`, credentials)) {
    throw new RefusedUpload(`${jarName} is in the Maven repository already. A release is never overwritten; raise the version.`);
  }
  for (const [file, contentType] of [[jarName, 'application/java-archive'], [`${artifactId}-${version}.pom`, 'application/xml']]) {
    const path = join(targetFolder, file);
    if (!existsSync(path)) {
      throw new Error(`${path} is missing. Run "npm run build:jars" first.`);
    }
    await putWithChecksums(`${versionAddress}/${file}`, await readFile(path), credentials, contentType);
  }
  if (!repositoryKeepsMetadata) {
    await addVersionToMetadata(artifactAddress, version, credentials);
  }
  return versionAddress;
}

function credentialsFromTheEnvironment() {
  const username = process.env.BC_MAVEN_REPOSITORY_USERNAME;
  const password = process.env.BC_MAVEN_REPOSITORY_PASSWORD;
  return username ? { username, password: password ?? '' } : undefined;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { version } = JSON.parse(await readFile(join(rootFolder, 'package.json'), 'utf8'));
  try {
    const address = await publishJars({
      repositoryUrl: process.env.BC_MAVEN_REPOSITORY_URL ?? `http://127.0.0.1:${defaultPort}`,
      credentials: credentialsFromTheEnvironment(),
      targetFolder: join(rootFolder, 'jars', 'target'),
      version,
      repositoryKeepsMetadata: process.env.BC_MAVEN_REPOSITORY_KEEPS_METADATA === 'true',
    });
    console.log(`The UI jar ${version} is in ${address}/`);
  } catch (error) {
    if (!(error instanceof RefusedUpload)) {
      throw error;
    }
    console.error(error.message);
    process.exitCode = 1;
  }
}
