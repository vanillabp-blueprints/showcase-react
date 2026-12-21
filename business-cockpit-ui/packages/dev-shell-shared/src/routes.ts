// The pages of the dev shell, read from the path of the address. The dev shell needs no router
// library: it has five kinds of pages, and the same code serves all three frameworks.
export type DevShellRoute =
  | { page: 'start' }
  | { page: 'userTask'; userTaskId: string }
  | { page: 'workflow'; workflowId: string }
  | { page: 'columns' }
  | { page: 'devShellPage'; pageId: string };

export function routeOf(path: string): DevShellRoute {
  const [first, second] = path.split('/').filter((segment) => segment !== '').map(decodeURIComponent);
  if (first === 'tasks' && second) {
    return { page: 'userTask', userTaskId: second };
  }
  if (first === 'workflows' && second) {
    return { page: 'workflow', workflowId: second };
  }
  if (first === 'columns') {
    return { page: 'columns' };
  }
  if (first === 'dev-shell-pages' && second) {
    return { page: 'devShellPage', pageId: second };
  }
  return { page: 'start' };
}

export function pathOf(route: DevShellRoute): string {
  switch (route.page) {
    case 'userTask':
      return `/tasks/${encodeURIComponent(route.userTaskId)}`;
    case 'workflow':
      return `/workflows/${encodeURIComponent(route.workflowId)}`;
    case 'columns':
      return '/columns';
    case 'devShellPage':
      return `/dev-shell-pages/${encodeURIComponent(route.pageId)}`;
    default:
      return '/';
  }
}
