// The entry point of the Angular CLI. The cockpit never loads it; it loads only the entries the
// manifest names. Each import() makes the CLI write the entry as a file of its own.
export const entries = {
  UserTaskList: () => import('./data/user-task-list'),
  WorkflowList: () => import('./data/workflow-list'),
  UserTaskForm: () => import('./data/user-task-form'),
  WorkflowPage: () => import('./data/workflow-page'),
  Header: () => import('./data/header'),
  ConfirmRideForm: () => import('./visual/confirm-ride-form'),
  RidePage: () => import('./visual/ride-page'),
  HeaderButton: () => import('./visual/header-button'),
  SecondOpinionDialog: () => import('./visual/second-opinion-dialog'),
  InvoicePage: () => import('./visual/invoice-page'),
};
