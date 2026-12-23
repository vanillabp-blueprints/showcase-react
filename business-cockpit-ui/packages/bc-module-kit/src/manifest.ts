// bc-manifest.json names the file of each entry of a module. These functions check, read and write
// it. The cockpit's loader applies the same rules before it loads anything.
import { MANIFEST_VERSION, type BcManifest } from '@acme/bc-types';

export class BcManifestError extends Error {
  readonly problems: string[];

  constructor(problems: string[]) {
    super(`bc-manifest.json is not valid: ${problems.join('; ')}`);
    this.name = 'BcManifestError';
    this.problems = problems;
  }
}

const startsWithAScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;

const withoutQueryAndFragment = (file: string) => file.replace(/[?#].*$/, '');

/** A file must stay below the web path of the module, so it is a plain relative path. */
function problemOfTheFile(entry: string, file: unknown): string | undefined {
  if (typeof file !== 'string' || file.trim() === '') {
    return `the file of entry '${entry}' is not a name of a file`;
  }
  if (startsWithAScheme.test(file)) {
    return `the file of entry '${entry}' is a whole address: '${file}'`;
  }
  if (file.startsWith('/')) {
    return `the file of entry '${entry}' starts with '/': '${file}'`;
  }
  if (withoutQueryAndFragment(file).split(/[/\\]/).includes('..')) {
    return `the file of entry '${entry}' contains '..': '${file}'`;
  }
  return undefined;
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Lists every rule the manifest breaks. An empty list means the manifest is valid. */
export function checkManifest(manifest: unknown): string[] {
  if (!isPlainObject(manifest)) {
    return ['the manifest is not a JSON object'];
  }
  const problems: string[] = [];
  if (manifest.manifestVersion !== MANIFEST_VERSION) {
    problems.push(`manifestVersion is ${JSON.stringify(manifest.manifestVersion)}, but this cockpit knows only ${MANIFEST_VERSION}`);
  }
  for (const field of ['buildVersion', 'buildTimestamp']) {
    if (manifest[field] !== undefined && typeof manifest[field] !== 'string') {
      problems.push(`${field} is not a string`);
    }
  }
  if (!isPlainObject(manifest.entries)) {
    problems.push('entries is not an object of entry names to files');
    return problems;
  }
  for (const [entry, file] of Object.entries(manifest.entries)) {
    const problem = problemOfTheFile(entry, file);
    if (problem) {
      problems.push(problem);
    }
  }
  return problems;
}

/** Reads a manifest from its JSON text or from the parsed object, and throws when it breaks a rule. */
export function readManifest(source: string | object): BcManifest {
  let manifest: unknown = source;
  if (typeof source === 'string') {
    try {
      manifest = JSON.parse(source);
    } catch (error) {
      throw new BcManifestError([`the manifest is no JSON: ${(error as Error).message}`]);
    }
  }
  const problems = checkManifest(manifest);
  if (problems.length > 0) {
    throw new BcManifestError(problems);
  }
  return manifest as BcManifest;
}

/** Builds the manifest a module's build writes. It throws when a file breaks a rule. */
export function createManifest(options: {
  entries: Record<string, string>;
  buildVersion?: string;
  buildTimestamp?: string | Date;
}): BcManifest {
  const manifest: BcManifest = { manifestVersion: MANIFEST_VERSION, entries: { ...options.entries } };
  if (options.buildVersion !== undefined) {
    manifest.buildVersion = options.buildVersion;
  }
  if (options.buildTimestamp !== undefined) {
    manifest.buildTimestamp =
      options.buildTimestamp instanceof Date ? options.buildTimestamp.toISOString() : options.buildTimestamp;
  }
  return readManifest(manifest);
}

/** The address of the file of an entry, or undefined when the manifest does not name the entry. */
export function entryUrl(manifest: BcManifest, entry: string, manifestUrl: string | URL): string | undefined {
  const file = manifest.entries[entry];
  return file === undefined ? undefined : new URL(file, manifestUrl).href;
}
