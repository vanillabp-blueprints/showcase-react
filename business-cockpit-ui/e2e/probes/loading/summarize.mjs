// Writes the medians of e2e/probes/results/probe-loading.json as Markdown tables, for MEASUREMENTS.md.
// Usage: node e2e/probes/loading/summarize.mjs
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const results = JSON.parse(readFileSync(resolve(import.meta.dirname, '..', 'results', 'probe-loading.json'), 'utf8'));
const frameworks = ['react', 'vue', 'angular'];
const steps = [
  ['firstForm', 'the first form, by its address, empty cache'],
  ['listColumns', 'the columns of the list, empty cache'],
  ['firstFormFromTheList', 'the first form from the list (new tab)'],
  ['otherKindInTheTab', 'a form of another kind, in the tab'],
  ['sameKindInTheTab', 'a form of the same kind again, in the tab'],
  ['reload', 'after a reload of the tab'],
  ['newBuildInTheTab', 'a new build, without a reload'],
  ['otherKindFromTheList', 'the next task from the list (new tab, warm cache)'],
];

const median = (values) => {
  const sorted = values.filter((value) => value !== undefined).sort((first, second) => first - second);
  if (sorted.length === 0) return undefined;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};
const runsOf = (framework, line, gzip) => results[`${framework} ${line} ${gzip ? 'gzip' : 'plain'}`] ?? [];
const valueOf = (framework, line, gzip, step, field) => median(runsOf(framework, line, gzip).map((run) => run[step][field]));
const ms = (value) => (value === undefined ? '-' : `${Math.round(value)}`);
const kb = (value) => (value === undefined ? '-' : value < 10 ? value.toFixed(1) : `${Math.round(value)}`);

// How many runs lay within 10 % (or 5 ms) of the median.
let inside = 0;
let all = 0;
for (const key of Object.keys(results)) {
  for (const [step] of steps) {
    const values = results[key].map((run) => run[step].ms);
    const middle = median(values);
    for (const value of values) {
      all++;
      if (Math.abs(value - middle) <= Math.max(middle * 0.1, 5)) inside++;
    }
  }
}

console.log('First form, empty cache: whole page / module part (from the manifest request), local and slow line without / with gzip\n');
console.log('| Module | Transferred, without / with gzip | Local, page / module | Slow, without gzip, page / module | Slow, with gzip, page / module | Heap of the module |');
console.log('|---|---|---|---|---|---|');
for (const framework of frameworks) {
  const value = (line, gzip, field) => valueOf(framework, line, gzip, 'firstForm', field);
  console.log(
    `| ${framework} | ${kb(value('local', false, 'kilobytes'))} KB / ${kb(value('local', true, 'kilobytes'))} KB | ${ms(value('local', false, 'ms'))} / ${ms(value('local', false, 'moduleMs'))} ms | ${ms(value('slow', false, 'ms'))} / ${ms(value('slow', false, 'moduleMs'))} ms | ${ms(value('slow', true, 'ms'))} / ${ms(value('slow', true, 'moduleMs'))} ms | ${value('local', false, 'heapOfTheModuleMb')?.toFixed(2)} MB |`,
  );
}

for (const gzip of [true, false]) {
  console.log(`\nThe ways, slow line ${gzip ? 'with' : 'without'} gzip, local in brackets; module files fetched over the line (KB, requests)\n`);
  console.log('| Way | React | Vue | Angular |');
  console.log('|---|---|---|---|');
  for (const [step, title] of steps) {
    const cells = frameworks.map((framework) => {
      const slow = valueOf(framework, 'slow', gzip, step, 'ms');
      const local = valueOf(framework, 'local', gzip, step, 'ms');
      const bytes = valueOf(framework, 'slow', gzip, step, 'kilobytes');
      const requests = valueOf(framework, 'slow', gzip, step, 'requests');
      return `${ms(slow)} ms (${ms(local)}), ${kb(bytes)} KB in ${requests}`;
    });
    console.log(`| ${title} | ${cells.join(' | ')} |`);
  }
}

console.log('\nModule part of the steps that read the manifest, slow line with gzip (local in brackets)\n');
for (const [step, title] of steps) {
  const cells = frameworks.map((framework) => `${ms(valueOf(framework, 'slow', true, step, 'moduleMs'))} (${ms(valueOf(framework, 'local', true, step, 'moduleMs'))})`);
  console.log(`| ${title} | ${cells.join(' | ')} |`);
}
const newBuildOk = Object.values(results).every((runs) => runs.every((run) => run.newBuildInTheTab.isTheNewBuild));
console.log(`\nEvery run drew the new build after the new build: ${newBuildOk}`);
console.log(`Runs within 10 % (or 5 ms) of their median: ${Math.round((inside / all) * 100)} % of ${all}`);
