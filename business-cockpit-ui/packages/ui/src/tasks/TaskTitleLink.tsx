import { Link } from '@mui/material';
import type { MouseEvent } from 'react';
import { UI_URI_TYPE_EXTERNAL } from '@acme/bc-module-kit';
import type { UserTask } from '../api/generated/official-gui-api';
import { lookOfTheTitle, type RowState } from '../lists/rowLook';
import { pathOf } from '../screens';
import { useModuleHost } from '../modules/moduleHost';

// The name the task tab looks for when it goes back to the list and has no other way to find it.
const nameOfTheListTab = 'bc-list';

function isAPlainClick(event: MouseEvent) {
  return event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey;
}

// The title of a task. It is a real link, so "open in new tab" works. A plain click opens the task
// in a tab of its own (`Q-OWN-WINDOW`) and keeps this tab as its opener, so the task tab can come
// back to the list. That is why the tab opens without `noopener`.
//
// A task of the type `EXTERNAL` has a page of its module's own. Its title opens that address in a
// tab of its own, as a plain link does, and the list stays.
export function TaskTitleLink({ userTask, title, state }: { userTask: UserTask; title: string; state: RowState }) {
  const moduleHost = useModuleHost();
  if (userTask.uiUriType === UI_URI_TYPE_EXTERNAL) {
    return (
      <Link href={moduleHost.addressOf(userTask)} target="_blank" rel="noopener" underline="hover" sx={lookOfTheTitle(state)}>
        {title}
      </Link>
    );
  }
  return <TitleOfATaskPage userTaskId={userTask.id} title={title} state={state} />;
}

function TitleOfATaskPage({ userTaskId, title, state }: { userTaskId: string; title: string; state: RowState }) {
  const taskPath = pathOf.task(userTaskId);
  const openInATabOfItsOwn = (event: MouseEvent) => {
    if (!isAPlainClick(event)) {
      return;
    }
    event.preventDefault();
    window.name = nameOfTheListTab;
    window.open(taskPath);
  };
  return (
    <Link href={taskPath} onClick={openInATabOfItsOwn} underline="hover" sx={lookOfTheTitle(state)}>
      {title}
    </Link>
  );
}
