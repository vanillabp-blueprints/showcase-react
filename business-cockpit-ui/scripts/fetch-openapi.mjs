// Loads the two OpenAPI files of the GUI API, and the file of the dev shell simulator, out of the
// released jars of the Business Cockpit.
// The files are not written by hand in this repository: the jar of the pinned cockpit version is
// the source, so the generated client always fits the cockpit it runs against.
//
// The simulator of the end-to-end tests also needs the file of the BPMS API. No released jar
// holds it, so it comes from the source of the cockpit at the tag of the same version.
//
// The files land in `openapi/` at the root, which Git ignores. A second run of the same version
// reads them from there and downloads nothing.

import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'fflate';

const cockpitGroup = 'io.vanillabp.businesscockpit';
const cockpitVersion = '1.0.0';

// Maven Central can be read without a login. A company repository that asks for one gets its
// token from this environment variable, never from a file of the repository.
const releaseRepository = 'https://repo1.maven.org/maven2';
const snapshotRepository = 'https://central.sonatype.com/repository/maven-snapshots';
const tokenVariable = 'BC_MAVEN_REPOSITORY_TOKEN';

const filesToExtract = [
  { artifactId: 'official-gui-api-server', pathInJar: 'v1.yaml', target: 'official-gui-api.yaml' },
  { artifactId: 'business-cockpit', pathInJar: 'api/gui/v1.yaml', target: 'cockpit-gui-api.yaml' },
  // The dev shells generate their client of `/dev-shell/user/**` from it.
  { artifactId: 'dev-shell-simulator-api-client', pathInJar: 'dev-shell-simulator-api.yaml', target: 'dev-shell-simulator-api.yaml' },
];

const bpmsApiFile = {
  url: `https://raw.githubusercontent.com/vanillabp/business-cockpit/${cockpitVersion}/apis/bpms-api/openapi/v1_1.yaml`,
  target: 'bpms-api.yaml',
};

const rootFolder = join(dirname(fileURLToPath(import.meta.url)), '..');
const openApiFolder = join(rootFolder, 'openapi');
const versionMarker = join(openApiFolder, 'cockpit-version.txt');

const isSnapshot = cockpitVersion.endsWith('-SNAPSHOT');
const repository = isSnapshot ? snapshotRepository : releaseRepository;

// The simulator and the dev server may both run this script at the same time. A file is written
// under another name first and then renamed, so nobody reads half a file.
async function writeWhole(file, content) {
  const partFile = `${file}.${process.pid}.part`;
  await writeFile(partFile, content);
  await rename(partFile, file);
}

function requestHeaders() {
  const token = process.env[tokenVariable];
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function download(url, headers = requestHeaders()) {
  const response = await fetch(url, { headers });
  if (!response.ok) {
    throw new Error(`Cannot load ${url}: HTTP ${response.status}. Is the cockpit version `
      + `${cockpitVersion} there?`);
  }
  return new Uint8Array(await response.arrayBuffer());
}

// A snapshot has a time stamp in its file name, so the newest jar is read from the metadata.
async function fileNameOfJar(artifactFolder, artifactId) {
  if (!isSnapshot) {
    return `${artifactId}-${cockpitVersion}.jar`;
  }
  const metadata = new TextDecoder().decode(await download(`${artifactFolder}/maven-metadata.xml`));
  const jarEntry = [...metadata.matchAll(/<snapshotVersion>([\s\S]*?)<\/snapshotVersion>/g)]
    .map((match) => match[1])
    .find((entry) => /<extension>jar<\/extension>/.test(entry) && !/<classifier>/.test(entry));
  const timestampedVersion = jarEntry?.match(/<value>([^<]+)<\/value>/)?.[1];
  if (!timestampedVersion) {
    throw new Error(`No jar of ${artifactId} ${cockpitVersion} is listed in ${artifactFolder}/maven-metadata.xml`);
  }
  return `${artifactId}-${timestampedVersion}.jar`;
}

async function extractFromJar({ artifactId, pathInJar, target }) {
  const artifactFolder = `${repository}/${cockpitGroup.replaceAll('.', '/')}/${artifactId}/${cockpitVersion}`;
  const jarUrl = `${artifactFolder}/${await fileNameOfJar(artifactFolder, artifactId)}`;
  const jarContent = await download(jarUrl);
  const unpacked = unzipSync(jarContent, { filter: (file) => file.name === pathInJar });
  if (!unpacked[pathInJar]) {
    throw new Error(`${jarUrl} has no file ${pathInJar}`);
  }
  await writeWhole(join(openApiFolder, target), unpacked[pathInJar]);
  console.log(`${target} from ${jarUrl}`);
}

async function loadBpmsApiFile({ url, target }) {
  // GitHub is no repository of the organisation, so it never gets the token.
  await writeWhole(join(openApiFolder, target), await download(url, {}));
  console.log(`${target} from ${url}`);
}

async function filesAreThereForThisVersion() {
  if (isSnapshot || !existsSync(versionMarker)) {
    return false;
  }
  const versionOfFiles = (await readFile(versionMarker, 'utf8')).trim();
  return versionOfFiles === cockpitVersion
    && [...filesToExtract, bpmsApiFile].every(({ target }) => existsSync(join(openApiFolder, target)));
}

if (await filesAreThereForThisVersion()) {
  console.log(`The OpenAPI files of cockpit ${cockpitVersion} are there already.`);
} else {
  await mkdir(openApiFolder, { recursive: true });
  await Promise.all([...filesToExtract.map(extractFromJar), loadBpmsApiFile(bpmsApiFile)]);
  await writeWhole(versionMarker, `${cockpitVersion}\n`);
}
