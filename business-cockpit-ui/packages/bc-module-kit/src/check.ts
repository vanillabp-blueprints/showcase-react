// The code behind bc-check-entries. A data entry tells the cockpit something, for example the
// columns of a row, and the cockpit loads the data entries of many modules at once. So a data entry
// must stay small and must not carry a framework. This check runs in the build of a module and
// fails it when a data entry breaks that rule. It runs in Node.js and needs no package to install.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { EXPORT_NAMES } from '@acme/bc-types';
import { checkManifest } from './manifest.js';

/** Q-DATA-ENTRY-LIMIT: 32 KB before compression, a kilobyte being 1024 bytes. */
export const DEFAULT_LIMIT_BYTES = 32 * 1024;

/** An input of the bundler from one of these packages is code of a framework. A name ending in '/' is a whole scope. */
export const FRAMEWORK_PACKAGES: readonly string[] = Object.freeze([
  'react',
  'react-dom',
  'scheduler',
  'vue',
  '@vue/',
  '@angular/',
  'zone.js',
  'preact',
  'svelte',
  'solid-js',
  'lit',
  'lit-html',
  'lit-element',
  '@lit/',
]);

/** Text a framework leaves in a bundle, also in a minified one. */
export const FRAMEWORK_MARKERS: ReadonlyArray<{ framework: string; marker: string }> = Object.freeze([
  { framework: 'react', marker: '@license React' },
  { framework: 'react', marker: 'react.transitional.element' },
  { framework: 'react', marker: '__CLIENT_INTERNALS_' },
  { framework: 'react', marker: '__SECRET_INTERNALS_' },
  { framework: 'vue', marker: '__vue_app__' },
  { framework: 'vue', marker: '__v_isRef' },
  { framework: 'angular', marker: '@license Angular' },
  { framework: 'angular', marker: 'ɵɵdefineComponent' },
  { framework: 'zone.js', marker: '__zone_symbol__' },
  { framework: 'lit', marker: 'litHtmlVersions' },
]);

const unitsInBytes: Record<string, number> = { b: 1, kb: 1024, mb: 1024 * 1024 };

/** Turns `32kb`, `0.5mb` or a number of bytes into bytes. */
export function parseLimit(value: string | number): number {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return Math.floor(value);
  }
  // Trimmed first, so the expression has one place for blanks. With two of them, a long row of blanks
  // could be split in many ways, and the check would take quadratic time.
  const parts = /^(\d+(?:\.\d+)?)\s*(b|kb|mb)?$/i.exec(String(value).trim());
  if (!parts) {
    throw new TypeError(`The limit '${value}' is not a size. Write it as 32kb, 0.5mb or a number of bytes.`);
  }
  return Math.floor(Number(parts[1]) * unitsInBytes[(parts[2] ?? 'b').toLowerCase()]);
}

/** The names of the frameworks whose markers the source contains, in lower case, for example `react`. */
export function findFrameworkCode(source: string): string[] {
  const frameworks = FRAMEWORK_MARKERS.filter(({ marker }) => source.includes(marker)).map(({ framework }) => framework);
  return [...new Set(frameworks)];
}

// `import('./a.js')` with a fixed string.
const dynamicImport = /(?:^|[^\w$.])import\s*\(\s*(['"`])([^'"`$\n]+)\1\s*\)/g;

const quotedText = /(['"])([^'"\n]+)\1/g;
// What may stand between `import` or `export` and the quoted file.
const partOfTheClause = /[\w$*{}\s,]/;
const partOfALongerName = /[\w$.]/;

function isTheKeywordAt(source: string, index: number): boolean {
  return (source.startsWith('import', index) || source.startsWith('export', index))
    && (index === 0 || !partOfALongerName.test(source[index - 1]));
}

/** Whether the quote belongs to `import './a.js'` or to `import ... from './a.js'`, also with `export`. */
function opensAStaticImport(source: string, quote: number): boolean {
  let clauseStart = quote;
  while (clauseStart > 0 && partOfTheClause.test(source[clauseStart - 1])) {
    clauseStart -= 1;
  }
  let clauseEnd = quote;
  while (clauseEnd > clauseStart && /\s/.test(source[clauseEnd - 1])) {
    clauseEnd -= 1;
  }
  if (clauseEnd - 'import'.length >= clauseStart && isTheKeywordAt(source, clauseEnd - 'import'.length)) {
    return true;
  }
  const from = clauseEnd - 'from'.length;
  if (from < clauseStart || !source.startsWith('from', from) || (from > 0 && /\w/.test(source[from - 1]))) {
    return false;
  }
  for (let index = clauseStart; index + 'import'.length <= from; index += 1) {
    if (isTheKeywordAt(source, index)) {
      return true;
    }
  }
  return false;
}

// `import x from './a.js'`, `import './a.js'`, `export { x } from './a.js'`, also minified as
// `import{x}from"./a.js"`. The search starts at the quoted text and reads back. An expression which
// starts at every `import` would read the same text again for each of them, and a hostile file could
// keep it busy for minutes.
function staticImportsOf(source: string): string[] {
  const files: string[] = [];
  quotedText.lastIndex = 0;
  for (let found = quotedText.exec(source); found; found = quotedText.exec(source)) {
    if (opensAStaticImport(source, found.index)) {
      files.push(found[2]);
    } else {
      // This quote may close a text before it, so the next one may start at the quote behind.
      quotedText.lastIndex = found.index + 1;
    }
  }
  return files;
}

/** The imports a file names: static ones and dynamic ones with a fixed string. */
export function importsOf(source: string): string[] {
  const dynamicImports = [...source.matchAll(dynamicImport)].map((match) => match[2]);
  return [...new Set([...staticImportsOf(source), ...dynamicImports])];
}

const isRelative = (specifier: string) => specifier.startsWith('./') || specifier.startsWith('../');

const withoutQueryAndFragment = (file: string) => file.replace(/[?#].*$/, '');

const isInside = (folder: string, file: string) => {
  const path = relative(folder, file);
  return path !== '' && !path.startsWith('..') && !isAbsolute(path);
};

/** The package an input of a bundler comes from, for example `@angular/core` or `react`. */
function packageOf(input: string): string | undefined {
  const parts = input.split(/[/\\]/);
  const at = parts.lastIndexOf('node_modules');
  if (at < 0 || at + 1 >= parts.length) {
    return undefined;
  }
  return parts[at + 1].startsWith('@') ? `${parts[at + 1]}/${parts[at + 2]}` : parts[at + 1];
}

function isFrameworkPackage(name: string): boolean {
  return FRAMEWORK_PACKAGES.some((pattern) =>
    pattern.endsWith('/') ? name.startsWith(pattern) : name === pattern,
  );
}

interface Metafile {
  outputs?: Record<string, { inputs?: Record<string, unknown> }>;
}

/** Output file -> the framework packages among its inputs, from the metafile of esbuild or of the Angular CLI. */
function frameworkInputsByOutput(metafilePath: string, manifestFolder: string): Map<string, string[]> {
  const metafile = JSON.parse(readFileSync(metafilePath, 'utf8')) as Metafile;
  const byOutput = new Map<string, string[]>();
  for (const [output, { inputs = {} } = {}] of Object.entries(metafile.outputs ?? {})) {
    const frameworks = [...new Set(Object.keys(inputs).map(packageOf).filter((name): name is string => !!name && isFrameworkPackage(name)))];
    // esbuild names outputs relative to where it ran, the Angular CLI relative to its output folder.
    for (const path of [resolve(output), resolve(manifestFolder, output)]) {
      byOutput.set(path, frameworks);
    }
  }
  return byOutput;
}

export interface CheckResult {
  /** Empty when the check passes. */
  problems: string[];
  dataEntries: Array<{ entry: string; files: string[]; bytes: number }>;
}

/**
 * Checks the manifest and every data entry it names: the entries of EXPORT_NAMES and those named in
 * `dataEntries`. A data entry with the files it imports must stay below the limit, import files of
 * its own module only and carry no framework.
 */
export function checkEntries(
  manifestPath: string,
  options: { limit?: number | string; dataEntries?: string[]; metafile?: string } = {},
): CheckResult {
  const limit = parseLimit(options.limit ?? DEFAULT_LIMIT_BYTES);
  const manifestFile = resolve(manifestPath);
  const manifestFolder = dirname(manifestFile);
  const result: CheckResult = { problems: [], dataEntries: [] };

  if (!existsSync(manifestFile)) {
    result.problems.push(`${manifestPath} does not exist`);
    return result;
  }
  let manifest: { entries?: Record<string, string> };
  try {
    manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
  } catch (error) {
    result.problems.push(`${manifestPath} is no JSON: ${(error as Error).message}`);
    return result;
  }
  const manifestProblems = checkManifest(manifest);
  result.problems.push(...manifestProblems.map((problem) => `${manifestPath}: ${problem}`));
  if (manifestProblems.length > 0) {
    return result;
  }
  const entries = manifest.entries ?? {};

  for (const [entry, file] of Object.entries(entries)) {
    if (!existsSync(resolve(manifestFolder, withoutQueryAndFragment(file)))) {
      result.problems.push(`entry '${entry}' names the file '${file}', which does not exist`);
    }
  }

  const frameworksOf = options.metafile ? frameworkInputsByOutput(options.metafile, manifestFolder) : new Map<string, string[]>();
  const dataEntryNames = new Set([...Object.keys(EXPORT_NAMES), ...(options.dataEntries ?? [])]);
  for (const entry of dataEntryNames) {
    const file = entries[entry];
    if (file === undefined) {
      continue;
    }
    const start = resolve(manifestFolder, withoutQueryAndFragment(file));
    if (!existsSync(start)) {
      continue;
    }
    const checked = checkOneDataEntry(entry, start, manifestFolder, frameworksOf);
    result.problems.push(...checked.problems);
    if (checked.bytes > limit) {
      result.problems.push(
        `data entry '${entry}' is ${checked.bytes} bytes with the files it imports, more than the limit of ${limit} bytes`,
      );
    }
    result.dataEntries.push({
      entry,
      files: checked.files.map((path) => relative(manifestFolder, path).split(sep).join('/')),
      bytes: checked.bytes,
    });
  }
  return result;
}

/** Follows the imports of one data entry and checks every file it reaches. */
function checkOneDataEntry(entry: string, start: string, manifestFolder: string, frameworksOf: Map<string, string[]>) {
  const problems: string[] = [];
  const files: string[] = [];
  const toVisit = [start];
  const seen = new Set(toVisit);
  let bytes = 0;
  while (toVisit.length > 0) {
    const file = toVisit.shift()!;
    const shownName = relative(manifestFolder, file).split(sep).join('/');
    const source = readFileSync(file, 'utf8');
    files.push(file);
    bytes += statSync(file).size;
    for (const framework of findFrameworkCode(source)) {
      problems.push(`data entry '${entry}' contains code of ${framework} in ${shownName}`);
    }
    for (const framework of frameworksOf.get(file) ?? []) {
      problems.push(`data entry '${entry}' contains code of the package ${framework} in ${shownName}, says the metafile`);
    }
    for (const specifier of importsOf(source)) {
      if (!isRelative(specifier)) {
        problems.push(`data entry '${entry}' imports '${specifier}' in ${shownName}; a data entry imports files of its own module only, by relative paths`);
        continue;
      }
      const target = resolve(dirname(file), withoutQueryAndFragment(specifier));
      if (!isInside(manifestFolder, target)) {
        problems.push(`data entry '${entry}' imports '${specifier}' in ${shownName}, a file outside the folder of the manifest`);
      } else if (!existsSync(target)) {
        problems.push(`data entry '${entry}' imports '${specifier}' in ${shownName}, a file that does not exist`);
      } else if (!seen.has(target)) {
        seen.add(target);
        toVisit.push(target);
      }
    }
  }
  return { problems, files, bytes };
}
