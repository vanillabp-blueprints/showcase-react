// The paths of the screens of the interview (`Q-ROUTES`). No other code names them.
export const pathOf = {
  myTasks: '/my-tasks',
  allTasks: '/tasks',
  task: (userTaskId: string) => `/tasks/${encodeURIComponent(userTaskId)}`,
  cases: '/workflows',
  workflow: (workflowId: string) => `/workflows/${encodeURIComponent(workflowId)}`,
  notifications: '/notifications',
} as const;

// The patterns of the router for the screens with a parameter. `pathOf.task(':userTaskId')` would
// encode the colon, and the route would match no address.
export const routeOf = {
  task: `${pathOf.allTasks}/:userTaskId`,
  workflow: `${pathOf.cases}/:workflowId`,
} as const;

// Without a dashboard the start page is the list of the user's own tasks.
export const startPage = pathOf.myTasks;
