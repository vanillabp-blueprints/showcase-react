// The paths of the screens of the interview (`Q-ROUTES`). No other code names them.
export const pathOf = {
  myTasks: '/my-tasks',
  allTasks: '/tasks',
  task: (userTaskId: string) => `/tasks/${encodeURIComponent(userTaskId)}`,
  cases: '/workflows',
  notifications: '/notifications',
} as const;

// Without a dashboard the start page is the list of the user's own tasks.
export const startPage = pathOf.myTasks;
