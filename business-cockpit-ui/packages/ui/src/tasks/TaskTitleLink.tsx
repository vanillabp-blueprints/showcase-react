import { Link } from '@mui/material';
import type { MouseEvent } from 'react';
import { lookOfTheTitle, type RowState } from '../lists/rowLook';
import { pathOf } from '../screens';

// The name the task tab looks for when it goes back to the list and has no other way to find it.
const nameOfTheListTab = 'bc-list';

function isAPlainClick(event: MouseEvent) {
  return event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey;
}

// The title of a task. It is a real link, so "open in new tab" works. A plain click opens the task
// in a tab of its own (`Q-OWN-WINDOW`) and keeps this tab as its opener, so the task tab can come
// back to the list. That is why the tab opens without `noopener`.
export function TaskTitleLink({ userTaskId, title, state }: { userTaskId: string; title: string; state: RowState }) {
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
