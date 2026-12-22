// The cockpit with the probe of the cells. It builds the user interface of packages/ui unchanged,
// except for two imports of the one list (RowList.tsx): its module cell and its module columns come
// from this folder. So the cockpit as the skill generated it stays as it is.
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const probeFolder = dirname(fileURLToPath(import.meta.url));
const userInterface = resolve(probeFolder, '..', '..', '..', '..', 'packages', 'ui');
const theOneList = join(userInterface, 'src', 'lists', 'RowList.tsx');

const replacedImportsOfTheList: Record<string, string> = {
  './cells/ModuleCell': join(probeFolder, 'ProbeModuleCell.tsx'),
  './moduleColumns': join(probeFolder, 'probeModuleColumns.ts'),
};

const cellsOfTheProbe: Plugin = {
  name: 'cells-of-the-probe',
  enforce: 'pre',
  resolveId: (source, importer) => (importer === theOneList ? replacedImportsOfTheList[source] : undefined),
};

export default defineConfig({
  root: userInterface,
  plugins: [cellsOfTheProbe, react()],
  base: '/',
  appType: 'spa',
  resolve: { dedupe: ['react', 'react-dom', '@mui/material', '@emotion/react'] },
  build: { assetsDir: 'assets' },
});
