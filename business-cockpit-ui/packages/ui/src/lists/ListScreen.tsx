import { Box, Typography } from '@mui/material';
import { useEffect } from 'react';
import { useTexts, type TextKey } from '../i18n/i18n';
import { answerAsAList } from '../tasks/taskChannel';
import { TaskList } from '../tasks/TaskList';
import type { TaskListName } from '../tasks/taskLists';
import { useDocumentTitle } from '../useDocumentTitle';
import { WorkflowList } from '../workflows/WorkflowList';

const taskListOfTheScreen: Partial<Record<TextKey, TaskListName>> = {
  'lists.allTasks': 'allTasks',
  'lists.myTasks': 'myTasks',
};

// The screen of one list: a task list or the case list. Both are the one list component, each
// with the kind of its rows.
export function ListScreen({ name }: { name: TextKey }) {
  const texts = useTexts();
  useDocumentTitle(texts(name));
  const tasksOfTheScreen = taskListOfTheScreen[name];
  // A task tab finds its way back to a list by asking on the channel, so every list answers.
  useEffect(answerAsAList, []);
  return (
    <Box component="main" sx={{ padding: 2, flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 1 }}>
      <Typography variant="h5" component="h1">
        {texts(name)}
      </Typography>
      {tasksOfTheScreen && <TaskList key={tasksOfTheScreen} list={tasksOfTheScreen} />}
      {name === 'lists.cases' && <WorkflowList />}
    </Box>
  );
}
