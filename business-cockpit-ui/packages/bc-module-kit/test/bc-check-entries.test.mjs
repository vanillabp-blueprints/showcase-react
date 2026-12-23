// bc-check-entries fails the build of a module when an entry of its manifest has no file, or when a
// data entry with the files it imports is too large or carries a framework.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkEntries, importsOf, parseLimit, DEFAULT_LIMIT_BYTES } from '@acme/bc-module-kit/check';
import { aBuiltModule, columnsEntry, runTheScript } from './fixtures.mjs';

const aCleanModule = () =>
  aBuiltModule({
    entries: { UserTaskList: 'user-task-list-1a2b.js', LoanForm: 'loan-form-3c4d.js' },
    files: {
      'dist/user-task-list-1a2b.js': columnsEntry,
      'dist/shared/texts.js': "export const title = { en: 'Amount' };\n",
      'dist/loan-form-3c4d.js': '/** @license React */ customElements.define("x-y", class extends HTMLElement {});\n',
    },
  });

test('PKG-039 a module whose data entries are small and plain passes, though its visual entry carries React', () => {
  const { manifest } = aCleanModule();
  const { problems, dataEntries } = checkEntries(manifest);
  assert.deepEqual(problems, []);
  assert.deepEqual(dataEntries.map(({ entry, files }) => [entry, files]), [
    ['UserTaskList', ['user-task-list-1a2b.js', 'shared/texts.js']],
  ]);
});

test('PKG-039 an entry of the manifest without a file fails', () => {
  const { manifest } = aBuiltModule({
    entries: { UserTaskList: 'user-task-list-1a2b.js', LoanForm: 'loan-form-gone.js' },
    files: { 'dist/user-task-list-1a2b.js': 'export const userTaskListColumns = () => undefined;\n' },
  });
  assert.match(checkEntries(manifest).problems.join('\n'), /entry 'LoanForm' names the file 'loan-form-gone.js', which does not exist/);
});

test('PKG-039 a data entry larger than 32 KB together with the files it imports fails', () => {
  const halfOfTheLimit = `export const padding = '${'x'.repeat(DEFAULT_LIMIT_BYTES / 2)}';\n`;
  const { manifest } = aBuiltModule({
    entries: { WorkflowList: 'workflow-list.js' },
    files: {
      'dist/workflow-list.js': "import { padding } from './a.js';\nimport('./b.js');\nexport const workflowListColumns = () => padding && undefined;\n",
      'dist/a.js': halfOfTheLimit,
      'dist/b.js': halfOfTheLimit,
    },
  });
  const { problems, dataEntries } = checkEntries(manifest);
  assert.equal(dataEntries[0].files.length, 3);
  assert.match(problems.join('\n'), /data entry 'WorkflowList' is \d+ bytes with the files it imports, more than the limit of 32768 bytes/);
});

test('PKG-039 a data entry with React code in a file it imports fails', () => {
  const { manifest } = aBuiltModule({
    entries: { UserTaskForm: 'user-task-form.js' },
    files: {
      'dist/user-task-form.js': "import './chunk-react.js';\nexport const userTaskForm = () => undefined;\n",
      'dist/chunk-react.js': 'var e=Symbol.for("react.transitional.element");export{e};\n',
    },
  });
  assert.match(checkEntries(manifest).problems.join('\n'), /data entry 'UserTaskForm' contains code of react in chunk-react.js/);
});

test('PKG-039 Header is a data entry of this cockpit and is checked without --data-entry', () => {
  const { manifest } = aBuiltModule({
    entries: { Header: 'header.js' },
    files: { 'dist/header.js': 'const v={__v_isRef:true};export const header=()=>undefined;\n' },
  });
  assert.match(checkEntries(manifest).problems.join('\n'), /data entry 'Header' contains code of vue/);
});

test('PKG-039 the limit is read as 32kb, 0.5mb or a number of bytes, with 1024 bytes to a kilobyte', () => {
  assert.equal(parseLimit('32kb'), 32768);
  assert.equal(parseLimit('0.5mb'), 524288);
  assert.equal(parseLimit('1000'), 1000);
  assert.equal(parseLimit(2048), 2048);
  assert.throws(() => parseLimit('big'), TypeError);
});

test('PKG-039 the script fails the build with exit code 1 and names the problem', () => {
  const { folder } = aBuiltModule({
    entries: { UserTaskList: 'missing.js' },
    files: {},
  });
  const { exitCode, output } = runTheScript(['dist/bc-manifest.json', '--limit', '32kb'], folder);
  assert.equal(exitCode, 1);
  assert.match(output, /entry 'UserTaskList' names the file 'missing.js', which does not exist/);
});

test('PKG-039 the script passes a clean module with exit code 0', () => {
  const { folder } = aCleanModule();
  const { exitCode, output } = runTheScript(['dist/bc-manifest.json'], folder);
  assert.equal(exitCode, 0, output);
  assert.match(output, /data entry UserTaskList: \d+ bytes in 2 file\(s\)/);
});

test('PKG-042 a data entry that imports a bare name fails', () => {
  const { manifest } = aBuiltModule({
    entries: { UserTaskList: 'user-task-list.js' },
    files: { 'dist/user-task-list.js': "import{jsx}from\"react/jsx-runtime\";export const userTaskListColumns=()=>undefined;\n" },
  });
  assert.match(checkEntries(manifest).problems.join('\n'), /data entry 'UserTaskList' imports 'react\/jsx-runtime' in user-task-list.js; a data entry imports files of its own module only/);
});

test('PKG-042 a data entry that imports a file outside the folder of the manifest fails', () => {
  const { manifest } = aBuiltModule({
    entries: { WorkflowPage: 'workflow-page.js' },
    files: {
      'dist/workflow-page.js': "import { names } from '../src/names.js';\nexport const workflowPage = () => names;\n",
      'src/names.js': 'export const names = {};\n',
    },
  });
  assert.match(checkEntries(manifest).problems.join('\n'), /imports '..\/src\/names.js' in workflow-page.js, a file outside the folder of the manifest/);
});

test('PKG-042 a data entry that imports a file that does not exist fails', () => {
  const { manifest } = aBuiltModule({
    entries: { WorkflowList: 'workflow-list.js' },
    files: { 'dist/workflow-list.js': "export { workflowListColumns } from './columns-gone.js';\n" },
  });
  assert.match(checkEntries(manifest).problems.join('\n'), /imports '.\/columns-gone.js' in workflow-list.js, a file that does not exist/);
});

for (const [kind, file] of [
  ['a whole address', 'https://elsewhere.example/a.js'],
  ['an address that starts with //', '//elsewhere.example/a.js'],
  ['a path that starts with /', '/wm/other/a.js'],
  ['a path with ..', 'entries/../../a.js'],
]) {
  test(`PKG-042 a file of the manifest that is ${kind} fails`, () => {
    const { manifest } = aBuiltModule({ entries: { UserTaskList: file }, files: {} });
    assert.notDeepEqual(checkEntries(manifest).problems, []);
  });
}

test('PKG-042 ?v= and # at the end of a file of the manifest are allowed', () => {
  const { manifest } = aBuiltModule({
    entries: { UserTaskList: 'user-task-list.js?v=mvaro4w0#columns' },
    files: { 'dist/user-task-list.js': 'export const userTaskListColumns = () => undefined;\n' },
  });
  assert.deepEqual(checkEntries(manifest).problems, []);
});

test('PKG-040 a data entry that carries a framework is found by the inputs of the metafile, without any marker', () => {
  const { folder } = aBuiltModule({
    entries: { UserTaskForm: 'user-task-form-1.js' },
    files: {
      'dist/user-task-form-1.js': "import './chunk-2.js';\nexport const userTaskForm = () => undefined;\n",
      'dist/chunk-2.js': 'export const h = 1;\n',
      'meta.json': JSON.stringify({
        outputs: {
          'dist/user-task-form-1.js': { inputs: { 'src/data/user-task-form.ts': {} } },
          'dist/chunk-2.js': { inputs: { '../../node_modules/@vue/runtime-core/dist/runtime-core.esm-bundler.js': {} } },
        },
      }),
    },
  });
  const { exitCode, output } = runTheScript(['dist/bc-manifest.json', '--metafile', 'meta.json'], folder);
  assert.equal(exitCode, 1);
  assert.match(output, /data entry 'UserTaskForm' contains code of the package @vue\/runtime-core in chunk-2.js, says the metafile/);
});

test('PKG-041 an entry named with --data-entry is checked like the data entries of EXPORT_NAMES', () => {
  const { folder } = aBuiltModule({
    entries: { PriceChart: 'price-chart.js' },
    files: { 'dist/price-chart.js': "import 'lit';\n" },
  });
  assert.equal(runTheScript(['dist/bc-manifest.json'], folder).exitCode, 0);
  const withTheOption = runTheScript(['dist/bc-manifest.json', '--data-entry', 'PriceChart'], folder);
  assert.equal(withTheOption.exitCode, 1);
  assert.match(withTheOption.output, /data entry 'PriceChart' imports 'lit'/);
});

test('PKG-039 the check finds imports over several lines and skips what only looks like one', () => {
  const source = [
    "import {\n  a,\n  b as c,\n} from './a.js';",
    'import * as all from "./b.js"',
    'export{d}from"./c.js"',
    'export class X {}\nimport "./d.js"',
    'reimport("./no.js"); export default "./no-default.js";',
    'x.import "./no-member.js"; import from;',
    'const later = import("./e.js");',
  ].join('\n');
  assert.deepEqual(importsOf(source).sort(), ['./a.js', './b.js', './c.js', './d.js', './e.js']);
});

test('PKG-039 a long hostile file or limit does not keep the check busy', () => {
  const length = 100_000;
  const hostileInputs = [
    () => importsOf(`import${'\t'.repeat(length)}`),
    () => importsOf('import '.repeat(length)),
    () => importsOf(`import{${'a,'.repeat(length)}`),
    () => importsOf(`"${'import '.repeat(length)}`),
    () => assert.throws(() => parseLimit(`9${' '.repeat(length)}x`)),
  ];
  for (const readTheInput of hostileInputs) {
    const start = performance.now();
    readTheInput();
    assert.ok(performance.now() - start < 1000, `took ${Math.round(performance.now() - start)} ms`);
  }
  assert.equal(parseLimit(' 32 kb '), 32 * 1024);
});
