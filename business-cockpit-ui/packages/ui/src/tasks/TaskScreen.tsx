import { Alert, Box, Typography } from '@mui/material';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router';
import { UI_URI_TYPE_ES_MODULES, USER_TASK_FORM, type BcPageParts } from '@acme/bc-module-kit';
import { OfficialTasklistApi } from '../api/clients';
import type { UserTask } from '../api/generated/official-gui-api';
import { useTexts } from '../i18n/i18n';
import { canBeOpenedHere } from '../lists/UnknownUiUriType';
import { ModulePart } from '../modules/ModulePart';
import { useModuleHost } from '../modules/moduleHost';
import { useDocumentTitle } from '../useDocumentTitle';

const tasklist = new OfficialTasklistApi();

// The page of one user task. It reads the task and lets the module host draw the form of the
// task's module. Only the module of the task is asked. A task of a type this cockpit does not
// know gets a note instead, and nothing of its module is loaded.
export function TaskScreen() {
  const texts = useTexts();
  useDocumentTitle(texts('screens.task'));
  const moduleHost = useModuleHost();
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

  // The function of the data entry and the web components get the plain user task of the GUI API.
  const args = useMemo(() => [userTask], [userTask]);
  const properties = useMemo(() => ({ userTask }), [userTask]);
  const partsOf = useCallback(
    (answer: unknown) => {
      const form = answer as BcPageParts;
      return [{ entry: form.entry, areas: moduleHost.pickAreas(form.element) }];
    },
    [moduleHost],
  );

  return (
    <Box component="main" sx={{ padding: 2 }}>
      <Typography variant="h5" component="h1">
        {texts('screens.task')}
      </Typography>
      {/* An EXTERNAL task has a page of its module's own. The cockpit loads nothing for it. */}
      {userTask?.uiUriType === UI_URI_TYPE_ES_MODULES && (
        <ModulePart
          moduleId={userTask.workflowModuleId}
          dataEntry={USER_TASK_FORM}
          args={args}
          properties={properties}
          partsOf={partsOf}
          label={texts('screens.taskForm')}
          testId="task-form"
          notMine={texts('screens.taskFormNotMine', { module: userTask.workflowModuleId })}
        />
      )}
      {userTask && !canBeOpenedHere(userTask.uiUriType) && (
        <Alert severity="info" sx={{ marginTop: 2 }}>
          {texts('lists.taskCannotBeOpenedHere')}
        </Alert>
      )}
    </Box>
  );
}
