// bc-check-entries fails the build of a module when an entry of its manifest has no file, or when a
// data entry with the files it imports is too large or carries a framework.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkEntries, parseLimit, DEFAULT_LIMIT_BYTES } from '@acme/bc-module-kit/check';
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
  assert.match(checkEntries(manifest).problems.join('\n'), /data entry 'UserTaskForm' contains code of React in chunk-react.js/);
});

test('PKG-039 Header is a data entry of this cockpit and is checked without --data-entry', () => {
  const { manifest } = aBuiltModule({
    entries: { Header: 'header.js' },
    files: { 'dist/header.js': 'const v={__v_isRef:true};export const header=()=>undefined;\n' },
  });
  assert.match(checkEntries(manifest).problems.join('\n'), /data entry 'Header' contains code of Vue/);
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
