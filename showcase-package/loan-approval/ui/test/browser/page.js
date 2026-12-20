// The script of the test page. It puts the host of the module kit into the page, the way a
// cockpit loads its workflow modules, and hands the tests what they need.
//
// ?header makes the page a cockpit with a header, which asks the data entry Header of every module
// the user may see. Without it, the page is a cockpit without a header and never asks the entry.
//
// ?modules=loan-approval,module-without-header is the list of modules the user may see. A cockpit
// gets it from GET /gui/api/v1/workflow-module, which leaves out every module whose groups the user
// is not in. By default the list holds loan-approval only.
//
// ?user=lea is the user signed in, one of USERS below. By default it is Alice.

import { answerRequests, createModuleHost, createPageBus } from '@acme/bc-module-host';

const notifications = [];
const errors = [];
const query = new URLSearchParams(location.search);
const visibleModules = (query.get('modules') ?? 'loan-approval').split(',').filter(Boolean);
/**
 * The users signed in, with their groups as GET /gui/api/v1/app/current-user answers them. Alice is
 * an advisor, Lea is a team lead: both see the module, and only Alice sees the button. John is in
 * no group, so no module is listed for him.
 */
const USERS = {
  alice: { id: 'alice', groups: [{ id: 'ADVISORS' }] },
  lea: { id: 'lea', groups: [{ id: 'TEAM_LEADS' }] },
  john: { id: 'john', groups: [] },
};
const currentUser = USERS[query.get('user') ?? 'alice'];
/** What a cockpit hands every web component of a module outside a case page. */
const language = query.get('language') ?? 'en';

console.error = (...messages) => errors.push(messages.join(' '));
const host = createModuleHost();
for (const id of visibleModules) host.register(id, `/wm/${id}`);

/** The module each web component on the page belongs to. */
const moduleOf = new WeakMap();
/** The dialog which is open, with the function which ends the wait of openDialog(). */
let open;

/** Puts a web component of a module on the page, with the properties and the answers a cockpit gives it. */
function place(moduleId, element, container, more = {}) {
  Object.assign(element, { workflowModule: { id: moduleId }, language, currentUser });
  moduleOf.set(element, moduleId);
  answerRequests(element, { ...actions, ...more });
  container.append(element);
}

/** The open tasks of a case, which the test sets, and the ids of the tasks the page asked the cockpit to open. */
const caseTasks = { list: [], opened: [], navigated: [] };

const actions = {
  // The cockpit answers with the user tasks of the case. The test says which.
  'workflow.getUserTasks': () => caseTasks.list,
  'userTask.open': ({ userTaskId }) => { caseTasks.opened.push(userTaskId); },
  'workflow.navigateToWorkflow': ({ workflowId }) => { caseTasks.navigated.push(workflowId); },
  'cockpit.showNotification': (notification, element) => {
    notifications.push({ moduleId: moduleOf.get(element), ...notification });
  },
  // The cockpit draws the form in a modal dialog and answers the request when the dialog closes.
  'cockpit.openDialog': async ({ entry, element: name }, _element) => {
    const moduleId = moduleOf.get(_element);
    const drawn = await host.draw(moduleId, { entry, element: name });
    const dialog = document.createElement('dialog');
    dialog.setAttribute('data-bc-dialog', name);
    place(moduleId, drawn.all, dialog);
    document.body.append(dialog);
    dialog.showModal();
    return new Promise((resolve) => { open = { dialog, resolve }; });
  },
  'cockpit.closeDialog': ({ result }) => {
    const { dialog, resolve } = open;
    open = undefined;
    dialog.remove();
    resolve(result);
  },
};

/**
 * Draws the form of a user task the way a cockpit does: it asks the data entry UserTaskForm of the
 * module, draws the web component the answer names, and gives it the user task.
 *
 * @returns the answer of the entry, or undefined if the module has no form for the task
 */
async function showTaskForm(moduleId, userTask) {
  const parts = await host.ask(moduleId, 'UserTaskForm', userTask);
  if (parts === undefined) return undefined;
  const drawn = await host.draw(moduleId, parts);
  Object.assign(drawn.all, { userTask });
  place(moduleId, drawn.all, document.getElementById('page'));
  return parts;
}

/**
 * Draws the page of a case the way a cockpit does: it asks the data entry WorkflowPage of the
 * module, draws the web component of every area the answer names, gives each the case, and lets
 * the areas talk to each other through the message bus of the page.
 *
 * @returns the answer of the entry and the areas drawn, or undefined if the module has no page for the case
 */
async function showCasePage(moduleId, workflow) {
  const parts = await host.ask(moduleId, 'WorkflowPage', workflow);
  if (parts === undefined) return undefined;
  const drawn = await host.draw(moduleId, parts);
  const bus = createPageBus();
  for (const [area, element] of Object.entries(drawn)) {
    Object.assign(element, { workflow, area });
    // The area joins before the element is on the page: it subscribes as soon as it is there.
    bus.join(area, element);
    place(moduleId, element, document.getElementById('page'), bus.actions);
  }
  return { parts, areas: Object.keys(drawn) };
}

window.bcTest = {
  caseTasks,
  showTaskForm,
  showCasePage,
  host,
  notifications,
  errors,
  /**
   * Draws the header the way a cockpit with a header does: it asks the entry Header of every
   * module the user may see, and draws the web components the answers name side by side. A module
   * without the entry answers undefined and is skipped. A cockpit without a header does not ask.
   *
   * @returns {Promise<Array<{ moduleId: string, element: string }>>} what was drawn
   */
  async showHeader() {
    const drawn = [];
    if (!query.has('header')) return drawn;
    for (const moduleId of host.registeredIds()) {
      const buttons = await host.ask(moduleId, 'Header', currentUser);
      for (const parts of buttons ?? []) {
        const areas = await host.draw(moduleId, parts);
        place(moduleId, areas.all, document.getElementById('header'));
        drawn.push({ moduleId, element: parts.element });
      }
    }
    return drawn;
  },
};
