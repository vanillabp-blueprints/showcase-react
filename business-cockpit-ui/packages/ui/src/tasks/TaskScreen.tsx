import { Alert, Box, Button, CircularProgress, Typography } from '@mui/material';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useParams } from 'react-router';
import { UI_URI_TYPE_ES_MODULES, USER_TASK_FORM, type BcPageParts } from '@acme/bc-module-kit';
import { GuiApiError } from '../api/client';
import { OfficialTasklistApi } from '../api/clients';
import type { User, UserTask } from '../api/generated/official-gui-api';
import { TaskHeader } from '../header/TaskHeader';
import { useHeaderInTheLookOf } from '../header/stateOfTheOpenPage';
import { usePageHeaderPlace } from '../header/pageHeaderPlace';
import { textInLanguage, useLanguage, useTexts } from '../i18n/i18n';
import { stateOf } from '../lists/rowLook';
import { canBeOpenedHere } from '../lists/UnknownUiUriType';
import { visuallyHidden } from '../lists/visuallyHidden';
import { ModulePart } from '../modules/ModulePart';
import { useModuleHost } from '../modules/moduleHost';
import { useCurrentUser } from '../shell/currentUser';
import { ChangeByOthersToast } from '../updates/ChangeByOthersToast';
import { otherUserWhoChanged, shortNameOf } from '../updates/changeByOthers';
import { listenToUserTaskUpdates } from '../updates/updateStream';
import { useDocumentTitle } from '../useDocumentTitle';
import { ActionToast } from './ActionToast';
import { useClaimThatAsksFirst } from './ConfirmClaimDialog';
import { guardTheInput, mayLoseInput } from './leaveGuard';
import { useTaskActions, type ChangeOfARow } from './taskActions';
import { tellTheListsThatTheTaskChanged } from './taskChannel';
import { frameOfThePageAreas, pageThatFillsTheRoom } from './TaskFrame';

const tasklist = new OfficialTasklistApi();
const notFound = 404;

// The form is drawn for the task as it was loaded. An action in the header or an update changes the
// task, but must not draw the form again, which would lose the input of the user. The parts get the
// changed task as their property instead.
type LoadOfTheTask =
  | { state: 'loading' }
  | { state: 'notFound' }
  | { state: 'failed' }
  | { state: 'loaded'; userTask: UserTask; taskAsLoaded: UserTask };

// The persons the page has of a task, for the name in the toast about a change by others.
const personsOf = (userTask: UserTask | undefined) => [userTask?.assignee, ...(userTask?.candidateUsers ?? [])];

// Loads the user task and marks it as read, and tells the lists in other tabs that it is read now.
// A failed load can be tried again. A task that does not exist, or that the user may not see,
// answers 404; that is no fault of the cockpit, and trying again would not help. The server gives
// the same answer for both, so the page does not tell them apart either. `tellAboutAChangeBy` gets
// the name of another user who changed the open task.
function useTaskMarkedAsRead(userTaskId: string | undefined, tellAboutAChangeBy: (name: string) => void) {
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
        if (isLeft) return;
        if (error instanceof GuiApiError && error.status === notFound) {
          setLoad({ state: 'notFound' });
          return;
        }
        console.error(`The user task ${userTaskId} could not be loaded.`, error);
        setLoad({ state: 'failed' });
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

  // An update event of this task, for example when the BPMS activated it again: the page reads the
  // task again, without marking it as read, and the parts get the new task. When another user made
  // the change, the user hears of it at once, decided from the event alone. The name comes from the
  // persons of the task, before or after reading it again.
  const currentUserId = useCurrentUser().id;
  const taskBefore = useRef<UserTask>(undefined);
  taskBefore.current = load.state === 'loaded' ? load.userTask : undefined;
  useEffect(() => {
    if (userTaskId === undefined) return;
    // An answer that comes after the user left the task changes nothing.
    let isLeft = false;
    const stopListening = listenToUserTaskUpdates(({ event }) => {
      if (event.type === 'RELOAD' || event.id !== userTaskId) return;
      const otherUser = otherUserWhoChanged(event, currentUserId);
      const personsBefore = personsOf(taskBefore.current);
      const tellTheUser = (taskAfter?: UserTask) => otherUser && tellAboutAChangeBy(shortNameOf(otherUser, [...personsBefore, ...personsOf(taskAfter)]));
      tasklist.getUserTask({ userTaskId }).then(
        (userTask) => {
          if (isLeft) return;
          change(() => userTask);
          tellTheUser(userTask);
        },
        (error: unknown) => {
          if (isLeft) return;
          console.error(`The user task ${userTaskId} could not be read again after an update.`, error);
          tellTheUser();
        },
      );
    });
    return () => {
      isLeft = true;
      stopListening();
    };
  }, [userTaskId, change, currentUserId, tellAboutAChangeBy]);
  return { load, change, tryAgain };
}

// Why the barrier lies over the form, or undefined when it does not. A suspended task waits until it
// is activated again, whatever `Q-CLAIM` says. Claiming is hard (`Q-CLAIM`), so an open task waits
// until the user has claimed it. Nobody can work on an ended task any more, so it gets no barrier.
// Whether the form shows itself read-only is the module's business, not the cockpit's.
function barrierOver(userTask: UserTask, currentUser: User): 'suspended' | 'claim' | undefined {
  if (userTask.endedAt) return undefined;
  if (userTask.suspendedAt) return 'suspended';
  return userTask.assignee?.id === currentUser.id ? undefined : 'claim';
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
  const moduleHost = useModuleHost();
  const headerPlace = usePageHeaderPlace();
  const currentUser = useCurrentUser();
  const { userTaskId } = useParams();
  const [changeByOthers, setChangeByOthers] = useState<string>();
  const closeChangeByOthers = useCallback(() => setChangeByOthers(undefined), []);
  const tellAboutAChangeBy = useCallback((name: string) => setChangeByOthers(texts('task.changedByOthers', { name })), [texts]);
  const { load, change, tryAgain } = useTaskMarkedAsRead(userTaskId, tellAboutAChangeBy);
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
  const { language } = useLanguage();
  // The tab shows the word until the data has loaded, and keeps it when the data does not load.
  useDocumentTitle((userTask && textInLanguage(userTask.title, language)) || texts('screens.task'));
  useHeaderInTheLookOf(userTask && stateOf(userTask));
  useInputGuardedWhileItMayBeLost(userTask);
  const args = useMemo(() => [taskAsLoaded], [taskAsLoaded]);
  const properties = useMemo(() => ({ userTask }), [userTask]);
  const barrier = userTask && barrierOver(userTask, currentUser);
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
      {load.state === 'notFound' && <Alert severity="info">{texts('task.notFound')}</Alert>}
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
      {barrier && (
        // A note, not an alarm: it says why the form takes no input.
        <Alert severity="info" role="status" sx={{ marginBottom: 2 }}>
          {texts(barrier === 'suspended' ? 'task.barrierSuspended' : 'task.barrierClaimFirst')}
        </Alert>
      )}
      {/* An EXTERNAL task has a page of its module's own. The cockpit loads nothing for it. */}
      {taskAsLoaded?.uiUriType === UI_URI_TYPE_ES_MODULES && (
        <ModulePart
          moduleId={taskAsLoaded.workflowModuleId}
          dataEntry={USER_TASK_FORM}
          args={args}
          properties={properties}
          hasBarrier={barrier !== undefined}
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
      <ChangeByOthersToast message={changeByOthers} close={closeChangeByOthers} />
      {questionBeforeClaim}
    </Box>
  );
}
