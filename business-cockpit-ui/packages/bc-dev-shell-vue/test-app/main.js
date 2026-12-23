// The test application of the Vue dev shell: the Vue test module of the cockpit's tests, run in its
// dev shell the way a module developer runs their own module. Everything is imported from the
// source files of the module, so the dev server swaps a component while the developer types.
import { createApp } from 'vue';
import { DevShellApp, devShellVuetify } from '@acme/bc-dev-shell-vue';
import { WORKFLOW_MODULE_ID } from '../../../e2e/modules/vue-module/src/bc-build.js';
import { header } from '../../../e2e/modules/vue-module/src/data/header.js';
import { userTaskForm } from '../../../e2e/modules/vue-module/src/data/user-task-form.js';
import { userTaskListColumns } from '../../../e2e/modules/vue-module/src/data/user-task-list.js';
import { workflowListColumns } from '../../../e2e/modules/vue-module/src/data/workflow-list.js';
import { workflowPage } from '../../../e2e/modules/vue-module/src/data/workflow-page.js';
import { componentsByName } from '../../../e2e/modules/vue-module/src/visual/components-by-name.js';
import { style } from '../../../e2e/modules/vue-module/src/visual/style.js';
import { devShellPagesForTheTests, entriesForTheTests } from '../../../e2e/modules/dev-shell-test-entries.ts';
import { TestDataPage } from './TestDataPage.js';

const options = {
  workflowModuleId: WORKFLOW_MODULE_ID,
  // The tests read the calls of the data entries, see dev-shell-test-entries.ts.
  entries: entriesForTheTests(WORKFLOW_MODULE_ID, { userTaskForm, workflowPage, header, userTaskListColumns, workflowListColumns }),
  componentsByName,
  style,
  devShellPages: devShellPagesForTheTests(TestDataPage),
};

createApp(DevShellApp, { options }).use(devShellVuetify).mount('#dev-shell');
