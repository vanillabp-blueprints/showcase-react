// PKG-011: the upload script puts jar, pom and their checksums into a Maven repository with HTTP
// `PUT`, with the credentials from the environment, never uploads a snapshot and never overwrites
// a release. The local Maven repository server stands in for the company repository.

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { startLocalMavenServer } from './local-maven-server.mjs';
import { publishJars, RefusedUpload } from './publish-jars.mjs';

const credentials = { username: 'uploader', password: 'upload-secret' };
const folderOfTheVersion = (repository, version) => join(repository, 'com', 'acme', 'business-cockpit-ui', version);

let repository;
let targetFolder;
let server;

async function writeJarAndPom(version) {
  await writeFile(join(targetFolder, `business-cockpit-ui-${version}.jar`), `the jar of ${version}`);
  await writeFile(join(targetFolder, `business-cockpit-ui-${version}.pom`), `<project>${version}</project>`);
}

describe('PKG-011 the upload of the UI jar into the Maven repository', () => {
  before(async () => {
    repository = await mkdtemp(join(tmpdir(), 'maven-repository-'));
    targetFolder = await mkdtemp(join(tmpdir(), 'jars-target-'));
    server = await startLocalMavenServer({ folder: repository, port: 0, credentials });
  });

  after(async () => {
    await server.stop();
    await rm(repository, { recursive: true, force: true });
    await rm(targetFolder, { recursive: true, force: true });
  });

  it('puts jar, pom and their four checksums into the repository', async () => {
    await writeJarAndPom('1.4.0');
    await publishJars({ repositoryUrl: server.address, credentials, targetFolder, version: '1.4.0' });

    const folder = folderOfTheVersion(repository, '1.4.0');
    for (const file of ['business-cockpit-ui-1.4.0.jar', 'business-cockpit-ui-1.4.0.pom']) {
      const content = await readFile(join(folder, file));
      assert.deepEqual(content, await readFile(join(targetFolder, file)));
      for (const algorithm of ['sha1', 'md5', 'sha256', 'sha512']) {
        const checksum = await readFile(join(folder, `${file}.${algorithm}`), 'utf8');
        assert.equal(checksum, createHash(algorithm).update(content).digest('hex'), `${file}.${algorithm}`);
      }
    }
  });

  it('lists the versions in maven-metadata.xml, because a plain repository does not', async () => {
    await writeJarAndPom('1.5.0');
    await publishJars({ repositoryUrl: server.address, credentials, targetFolder, version: '1.5.0' });

    const metadata = await readFile(join(repository, 'com', 'acme', 'business-cockpit-ui', 'maven-metadata.xml'), 'utf8');
    assert.match(metadata, /<version>1\.4\.0<\/version>\s*<version>1\.5\.0<\/version>/);
    assert.match(metadata, /<release>1\.5\.0<\/release>/);
  });

  it('refuses to overwrite a release that is there already', async () => {
    await writeFile(join(targetFolder, 'business-cockpit-ui-1.4.0.jar'), 'another jar of 1.4.0');

    await assert.rejects(publishJars({ repositoryUrl: server.address, credentials, targetFolder, version: '1.4.0' }), RefusedUpload);
    assert.equal(await readFile(join(folderOfTheVersion(repository, '1.4.0'), 'business-cockpit-ui-1.4.0.jar'), 'utf8'), 'the jar of 1.4.0');
  });

  it('uploads no snapshot', async () => {
    await writeJarAndPom('1.6.0-SNAPSHOT');

    await assert.rejects(publishJars({ repositoryUrl: server.address, credentials, targetFolder, version: '1.6.0-SNAPSHOT' }), RefusedUpload);
    assert.equal(existsSync(folderOfTheVersion(repository, '1.6.0-SNAPSHOT')), false);
  });

  it('takes a version for trying something out like a release', async () => {
    await writeJarAndPom('1.6.0-snapshot.7');
    await publishJars({ repositoryUrl: server.address, credentials, targetFolder, version: '1.6.0-snapshot.7' });

    assert.equal(existsSync(join(folderOfTheVersion(repository, '1.6.0-snapshot.7'), 'business-cockpit-ui-1.6.0-snapshot.7.jar')), true);
  });

  it('sends the credentials, and fails without them', async () => {
    await writeJarAndPom('1.7.0');

    await assert.rejects(publishJars({ repositoryUrl: server.address, targetFolder, version: '1.7.0' }), /answers 401/);
    assert.equal(existsSync(folderOfTheVersion(repository, '1.7.0')), false);
  });
});
