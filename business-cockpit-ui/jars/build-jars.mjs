// Builds the UI jar out of the built user interface in `packages/ui/dist`.
// A jar is a zip file with a manifest. This one holds no compiled class, so it needs no Java:
// the files sit below `static/`, where the Spring Boot backend serves them from at `/`.

import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zipSync } from 'fflate';

const groupId = 'com.acme';
const artifactId = 'business-cockpit-ui';
const placeOfStaticFiles = 'static';

const rootFolder = join(dirname(fileURLToPath(import.meta.url)), '..');
const builtUserInterface = join(rootFolder, 'packages', 'ui', 'dist');
const targetFolder = join(rootFolder, 'jars', 'target');

const { version } = JSON.parse(await readFile(join(rootFolder, 'package.json'), 'utf8'));

async function filesBelow(folder) {
  const entries = await readdir(folder, { withFileTypes: true, recursive: true });
  return entries.filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name));
}

function manifest() {
  return [
    'Manifest-Version: 1.0',
    `Implementation-Title: ${artifactId}`,
    `Implementation-Version: ${version}`,
    'Created-By: jars/build-jars.mjs',
    '',
    '',
  ].join('\r\n');
}

// Maven and Gradle read this pom to know the coordinates. The jar has no dependencies.
function pom() {
  return `<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
  <modelVersion>4.0.0</modelVersion>
  <groupId>${groupId}</groupId>
  <artifactId>${artifactId}</artifactId>
  <version>${version}</version>
  <packaging>jar</packaging>
  <name>ACME Business Cockpit user interface</name>
  <description>The built user interface of the ACME Business Cockpit, served by the backend.</description>
</project>
`;
}

if (!existsSync(join(builtUserInterface, 'index.html'))) {
  throw new Error(`${builtUserInterface} has no index.html. Build the user interface first.`);
}

const contentOfJar = { 'META-INF/MANIFEST.MF': new TextEncoder().encode(manifest()) };
for (const file of await filesBelow(builtUserInterface)) {
  const pathInJar = `${placeOfStaticFiles}/${relative(builtUserInterface, file).split(sep).join('/')}`;
  contentOfJar[pathInJar] = await readFile(file);
}

await mkdir(targetFolder, { recursive: true });
const jarFile = join(targetFolder, `${artifactId}-${version}.jar`);
await writeFile(jarFile, zipSync(contentOfJar));
await writeFile(join(targetFolder, `${artifactId}-${version}.pom`), pom());
console.log(`${relative(rootFolder, jarFile)} with ${Object.keys(contentOfJar).length} files`);
