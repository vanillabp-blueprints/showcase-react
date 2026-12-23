import { Navigate, Route, Routes } from 'react-router';
import type { ReactElement } from 'react';
import { ListScreen } from './lists/ListScreen';
import { NotificationsScreen } from './notifications/NotificationsScreen';
import { routePatternsOf, type Screen } from './routes/paths';
import { useLocalisedAddress, usePaths } from './routes/useLocalisedAddress';
import { NotFoundScreen } from './shell/NotFoundScreen';
import { TaskScreen } from './tasks/TaskScreen';
import { WorkflowPage } from './workflows/WorkflowPage';

const elementOfTheScreen: Record<Screen, ReactElement> = {
  myTasks: <ListScreen name="lists.myTasks" />,
  allTasks: <ListScreen name="lists.allTasks" />,
  task: <TaskScreen />,
  cases: <ListScreen name="lists.cases" />,
  workflow: <WorkflowPage />,
  notifications: <NotificationsScreen />,
};

// The screens of the cockpit. The router changes the screen with the history API of the browser,
// so moving between screens never loads a page. Each screen answers the path of every language.
export function ScreenRoutes() {
  const paths = usePaths();
  useLocalisedAddress();
  return (
    <Routes>
      {/* Without a dashboard the start page is the list of the user's own tasks. */}
      <Route path="/" element={<Navigate to={paths.myTasks} replace />} />
      {(Object.keys(elementOfTheScreen) as Screen[]).flatMap((screen) =>
        routePatternsOf(screen).map((pattern) => <Route key={pattern} path={pattern} element={elementOfTheScreen[screen]} />),
      )}
      <Route path="*" element={<NotFoundScreen />} />
    </Routes>
  );
}
