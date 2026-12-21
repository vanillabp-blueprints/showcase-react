// The test application of the Angular dev shell: the Angular test module of the cockpit's tests,
// run in its dev shell the way a module developer runs their own module. Everything is imported
// from the source files of the module, so `ng serve` swaps a component while the developer types.
// The test module takes the newest Angular release, the dev shell stays on Angular 20, so the paths
// of tsconfig.json bring the components to the one Angular of this application.
import { bootstrapDevShell } from '@acme/bc-dev-shell-angular';
import { WORKFLOW_MODULE_ID } from '../../../e2e/modules/angular-module/src/bc-build';
import { header } from '../../../e2e/modules/angular-module/src/data/header';
import { userTaskForm } from '../../../e2e/modules/angular-module/src/data/user-task-form';
import { userTaskListColumns } from '../../../e2e/modules/angular-module/src/data/user-task-list';
import { workflowListColumns } from '../../../e2e/modules/angular-module/src/data/workflow-list';
import { workflowPage } from '../../../e2e/modules/angular-module/src/data/workflow-page';
import { componentsByName } from '../../../e2e/modules/angular-module/src/visual/components-by-name';
import { style } from '../../../e2e/modules/angular-module/src/visual/style';
import { devShellPagesForTheTests, entriesForTheTests } from '../../../e2e/modules/dev-shell-test-entries';
import { TestDataPage } from './test-data-page.component';

bootstrapDevShell({
  workflowModuleId: WORKFLOW_MODULE_ID,
  // The tests read the calls of the data entries, see dev-shell-test-entries.ts.
  entries: entriesForTheTests(WORKFLOW_MODULE_ID, { userTaskForm, workflowPage, header, userTaskListColumns, workflowListColumns }),
  componentsByName,
  style,
  devShellPages: devShellPagesForTheTests(TestDataPage),
}).catch((error: unknown) => console.error('The dev shell did not start', error));
