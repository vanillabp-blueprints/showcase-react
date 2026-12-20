import { Navigate, Route, Routes } from 'react-router';
import { ListScreen } from './lists/ListScreen';
import { NotificationsScreen } from './notifications/NotificationsScreen';
import { pathOf, startPage } from './screens';
import { NotFoundScreen } from './shell/NotFoundScreen';
import { TaskScreen } from './tasks/TaskScreen';

// The screens of the cockpit. The router changes the screen with the history API of the browser,
// so moving between screens never loads a page.
export function ScreenRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to={startPage} replace />} />
      <Route path={pathOf.myTasks} element={<ListScreen name="lists.myTasks" />} />
      <Route path={pathOf.allTasks} element={<ListScreen name="lists.allTasks" />} />
      <Route path={pathOf.task(':userTaskId')} element={<TaskScreen />} />
      <Route path={pathOf.cases} element={<ListScreen name="lists.cases" />} />
      <Route path={pathOf.notifications} element={<NotificationsScreen />} />
      <Route path="*" element={<NotFoundScreen />} />
    </Routes>
  );
}
