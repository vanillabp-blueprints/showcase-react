import type { DevShellPage } from '@acme/bc-dev-shell-vue';
import ProcessDriverPage from './ProcessDriverPage.vue';

/** The pages only the dev shell shows. */
export const devShellPages: DevShellPage[] = [
  { id: 'process-driver', title: { en: 'Process driver', de: 'Prozesstreiber' }, component: ProcessDriverPage },
];
