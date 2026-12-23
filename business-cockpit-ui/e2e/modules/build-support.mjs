// The two steps every build of a test module does around its bundler, as module-loading.md of the
// skill describes them: before it, write the module id and the build id into bc-build; after it,
// write bc-manifest.json from the bundler's own list of outputs.
import { readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { createManifest, MANIFEST_FILE_NAME } from '@acme/bc-module-kit';

/** Writes src/bc-build.<extension> and gives back the time of the build. */
export function writeTheBuildId(moduleFolder, extension) {
  const { bc } = JSON.parse(readFileSync(join(moduleFolder, 'package.json'), 'utf8'));
  const builtAt = new Date();
  const buildId = builtAt.getTime().toString(36);
  writeFileSync(
    join(moduleFolder, 'src', `bc-build.${extension}`),
    `// Written by the build. The module id is the one the module registers with at the cockpit.\n` +
      `export const WORKFLOW_MODULE_ID = '${bc.workflowModuleId}';\nexport const BUILD_ID = '${buildId}';\n`,
  );
  return builtAt;
}

/**
 * Writes bc-manifest.json into the output folder. `sourceOfEntry` maps each entry name to its source
 * file; the metafile of esbuild or of the Angular CLI says which output file came out of it.
 */
export function writeTheManifest({ moduleFolder, outputFolder, metafile, sourceOfEntry, builtAt, outputsAreRelativeTo }) {
  const { version } = JSON.parse(readFileSync(join(moduleFolder, 'package.json'), 'utf8'));
  const { outputs } = JSON.parse(readFileSync(metafile, 'utf8'));
  const entries = {};
  for (const [entry, source] of Object.entries(sourceOfEntry)) {
    const output = Object.keys(outputs).find(
      (file) => outputs[file].entryPoint && resolve(moduleFolder, outputs[file].entryPoint) === resolve(moduleFolder, source),
    );
    if (!output) {
      throw new Error(`The bundler wrote no file for the entry ${entry} (${source}).`);
    }
    entries[entry] = relative(outputFolder, resolve(outputsAreRelativeTo, output)).split('\\').join('/');
  }
  const manifest = createManifest({ entries, buildVersion: version, buildTimestamp: builtAt });
  writeFileSync(join(outputFolder, MANIFEST_FILE_NAME), `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}
