#!/usr/bin/env node
// Checks the data entries of a module after its build:
//   bc-check-entries dist/bc-manifest.json --limit 32kb --metafile dist/meta.json --data-entry Extra
import { checkEntries } from '../dist/check.js';

const usage = 'Usage: bc-check-entries <path of bc-manifest.json> [--limit 32kb] [--metafile <file>] [--data-entry <name>]...';

function optionsOf(args) {
  const options = { dataEntries: [] };
  let manifestPath;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const valueOf = () => {
      const value = args[++i];
      if (value === undefined) {
        throw new Error(`${arg} needs a value. ${usage}`);
      }
      return value;
    };
    if (arg === '--limit') options.limit = valueOf();
    else if (arg === '--metafile') options.metafile = valueOf();
    else if (arg === '--data-entry') options.dataEntries.push(valueOf());
    else if (arg.startsWith('--')) throw new Error(`Unknown option ${arg}. ${usage}`);
    else if (manifestPath === undefined) manifestPath = arg;
    else throw new Error(`Only one manifest, please. ${usage}`);
  }
  if (manifestPath === undefined) {
    throw new Error(usage);
  }
  return { manifestPath, options };
}

try {
  const { manifestPath, options } = optionsOf(process.argv.slice(2));
  const { problems, dataEntries } = checkEntries(manifestPath, options);
  for (const { entry, files, bytes } of dataEntries) {
    console.log(`data entry ${entry}: ${bytes} bytes in ${files.length} file(s)`);
  }
  if (problems.length > 0) {
    for (const problem of problems) {
      console.error(`bc-check-entries: ${problem}`);
    }
    process.exitCode = 1;
  } else {
    console.log(`bc-check-entries: ${manifestPath} passes`);
  }
} catch (error) {
  console.error(`bc-check-entries: ${error.message}`);
  process.exitCode = 2;
}
