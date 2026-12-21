import { Box, Typography } from '@mui/material';
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router';
import type { UserTask as UserTaskOfTheKit } from '@acme/bc-module-kit';
import { OfficialTasklistApi } from '../api/clients';
import type { UserTask } from '../api/generated/official-gui-api';
import { useTexts } from '../i18n/i18n';
import { ModulePart, type ShowParts } from '../modules/ModulePart';
import { useDocumentTitle } from '../useDocumentTitle';

const tasklist = new OfficialTasklistApi();

// The page of one user task. It reads the task and lets the module host draw the form of the
// task's module. Only the module of the task is asked.
export function TaskScreen() {
  const texts = useTexts();
  useDocumentTitle(texts('screens.task'));
  const { userTaskId } = useParams();
  const [userTask, setUserTask] = useState<UserTask>();

  useEffect(() => {
    if (userTaskId === undefined) return;
    let isLeft = false;
    tasklist
      .getUserTask({ userTaskId })
      .then((read) => !isLeft && setUserTask(read))
      .catch((error: unknown) => console.error(`The user task ${userTaskId} could not be read.`, error));
    return () => {
      isLeft = true;
    };
  }, [userTaskId]);

  const showTheForm = useCallback<ShowParts>(
    (moduleHost, container) => moduleHost.showUserTask(userTask!.workflowModuleId, userTask as unknown as UserTaskOfTheKit, container),
    [userTask],
  );

  return (
    <Box component="main" sx={{ padding: 2 }}>
      <Typography variant="h5" component="h1">
        {texts('screens.task')}
      </Typography>
      {userTask && <ModulePart show={showTheForm} label={texts('screens.taskForm')} testId="task-form" />}
    </Box>
  );
}
