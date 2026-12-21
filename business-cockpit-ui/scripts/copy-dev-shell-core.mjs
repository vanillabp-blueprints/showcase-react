// Copies the shared core of the dev shells into `src/generated/shared/` of the dev shell package
// in whose folder it runs. The package compiles it into its own `dist`, so each dev shell is
// published on its own and still answers a part exactly like the other two.
import { cpSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const sharedCore = join(dirname(fileURLToPath(import.meta.url)), '..', 'packages', 'dev-shell-shared', 'src');
const target = join(process.cwd(), 'src', 'generated', 'shared');

rmSync(target, { recursive: true, force: true });
cpSync(sharedCore, target, { recursive: true });
console.log(`The shared core of the dev shells is in ${target}`);
