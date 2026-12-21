import { Alert, Box, Button, CircularProgress, Typography } from '@mui/material';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useParams } from 'react-router';
import { UI_URI_TYPE_ES_MODULES, USER_TASK_FORM, type BcPageParts } from '@acme/bc-module-kit';
import { OfficialTasklistApi } from '../api/clients';
import type { UserTask } from '../api/generated/official-gui-api';
import { TaskHeader } from '../header/TaskHeader';
import { useHeaderInTheLookOf } from '../header/stateOfTheOpenPage';
import { useTaskHeaderPlace } from '../header/taskHeaderPlace';
import { useTexts } from '../i18n/i18n';
import { stateOf } from '../lists/rowLook';
import { canBeOpenedHere } from '../lists/UnknownUiUriType';
import { visuallyHidden } from '../lists/visuallyHidden';
import { ModulePart } from '../modules/ModulePart';
import { useModuleHost } from '../modules/moduleHost';
import { useCurrentUser } from '../shell/currentUser';
import { useDocumentTitle } from '../useDocumentTitle';
import { ActionToast } from './ActionToast';
import { useClaimThatAsksFirst } from './ConfirmClaimDialog';
import { guardTheInput, mayLoseInput } from './leaveGuard';
import { useTaskActions, type ChangeOfARow } from './taskActions';
import { tellTheListsThatTheTaskChanged } from './taskChannel';
import { frameOfThePageAreas, pageThatFillsTheRoom } from './TaskFrame';

const tasklist = new OfficialTasklistApi();

// The form is drawn for the task as it was loaded. An action in the header changes the task, but
// must not draw the form again, which would lose the input of the user.
type LoadOfTheTask = { state: 'loading' } | { state: 'failed' } | { state: 'loaded'; userTask: UserTask; taskAsLoaded: UserTask };

// Loads the user task and marks it as read, and tells the lists in other tabs that it is read now.
// A failed load can be tried again.
function useTaskMarkedAsRead(userTaskId: string | undefined) {
  const [load, setLoad] = useState<LoadOfTheTask>({ state: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (userTaskId === undefined) return;
    let isLeft = false;
    setLoad({ state: 'loading' });
    tasklist.getUserTask({ userTaskId, markAsRead: true }).then(
      (userTask) => {
        if (isLeft) return;
        setLoad({ state: 'loaded', userTask, taskAsLoaded: userTask });
        tellTheListsThatTheTaskChanged(userTask.id);
      },
      (error: unknown) => {
        console.error(`The user task ${userTaskId} could not be loaded.`, error);
        if (!isLeft) setLoad({ state: 'failed' });
      },
    );
    return () => {
      isLeft = true;
    };
  }, [userTaskId, attempt]);

  // The actions draw their effect into the open task, once the server accepted it, and the lists in
  // other tabs read the task again.
  const change = useCallback((changeOfTheTask: ChangeOfARow) => {
    setLoad((before) => (before.state === 'loaded' ? { ...before, userTask: changeOfTheTask(before.userTask) } : before));
  }, []);
  const tryAgain = useCallback(() => setAttempt((before) => before + 1), []);
  return { load, change, tryAgain };
}

// Warns on closing the tab while the user may lose input on this task, and follows each change of
// the task: an action that gives the task away ends the warning at once.
function useInputGuardedWhileItMayBeLost(userTask: UserTask | undefined) {
  const currentUser = useCurrentUser();
  const mayInputBeLost = userTask !== undefined && mayLoseInput(userTask, currentUser);
  useEffect(() => {
    guardTheInput(mayInputBeLost);
    return () => guardTheInput(false);
  }, [mayInputBeLost]);
}

// The page of one user task. It loads the task, marks it as read and lets the module host draw the
// form of the task's module. Only the module of the task is asked. The actions on the task sit in
// the application header; the page has no header or footer of its own. A task of a type this
// cockpit does not know gets a note instead, and nothing of its module is loaded.
export function TaskScreen() {
  const texts = useTexts();
  useDocumentTitle(texts('screens.task'));
  const moduleHost = useModuleHost();
  const headerPlace = useTaskHeaderPlace();
  const { userTaskId } = useParams();
  const { load, change, tryAgain } = useTaskMarkedAsRead(userTaskId);
  const [toast, setToast] = useState<string>();
  const closeToast = useCallback(() => setToast(undefined), []);
  const openTask = useMemo(
    () => ({
      changeRows: (ids: string[], changeOfTheTask: ChangeOfARow) => {
        change(changeOfTheTask);
        ids.forEach(tellTheListsThatTheTaskChanged);
      },
    }),
    [change],
  );
  const actions = useTaskActions(openTask, setToast);
  const { claim, dialog: questionBeforeClaim } = useClaimThatAsksFirst(actions.claim);
  const userTask = load.state === 'loaded' ? load.userTask : undefined;
  const taskAsLoaded = load.state === 'loaded' ? load.taskAsLoaded : undefined;
  useHeaderInTheLookOf(userTask && stateOf(userTask));
  useInputGuardedWhileItMayBeLost(userTask);
  const args = useMemo(() => [taskAsLoaded], [taskAsLoaded]);
  const properties = useMemo(() => ({ userTask: taskAsLoaded }), [taskAsLoaded]);
  const partsOf = useCallback(
    (answer: unknown) => {
      const form = answer as BcPageParts;
      return [{ entry: form.entry, areas: moduleHost.pickAreas(form.element) }];
    },
    [moduleHost],
  );

  return (
    <Box component="main" sx={pageThatFillsTheRoom}>
      <Typography variant="h5" component="h1" sx={visuallyHidden}>
        {texts('screens.task')}
      </Typography>
      {load.state === 'loading' && <CircularProgress aria-label={texts('task.loading')} />}
      {load.state === 'failed' && (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={tryAgain}>
              {texts('parts.tryAgain')}
            </Button>
          }
        >
          {texts('task.notLoaded')}
        </Alert>
      )}
      {userTask && headerPlace && createPortal(<TaskHeader userTask={userTask} actions={actions} claim={claim} />, headerPlace)}
      {/* An EXTERNAL task has a page of its module's own. The cockpit loads nothing for it. */}
      {taskAsLoaded?.uiUriType === UI_URI_TYPE_ES_MODULES && (
        <ModulePart
          moduleId={taskAsLoaded.workflowModuleId}
          dataEntry={USER_TASK_FORM}
          args={args}
          properties={properties}
          partsOf={partsOf}
          label={texts('screens.taskForm')}
          testId="task-form"
          sx={frameOfThePageAreas}
          notMine={texts('screens.taskFormNotMine', { module: taskAsLoaded.workflowModuleId })}
        />
      )}
      {userTask && !canBeOpenedHere(userTask.uiUriType) && (
        <Alert severity="info" sx={{ marginTop: 2 }}>
          {texts('lists.taskCannotBeOpenedHere')}
        </Alert>
      )}
      <ActionToast message={toast} close={closeToast} />
      {questionBeforeClaim}
    </Box>
  );
}
