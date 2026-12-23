import { useMemo } from 'react';
import { OfficialTasklistApi } from '../api/clients';
import { GuiApiError } from '../api/client';
import type { Person, User, UserTask } from '../api/generated/official-gui-api';
import { useTexts } from '../i18n/i18n';
import { stateOf } from '../lists/rowLook';
import { useCurrentUser } from '../shell/currentUser';
import { tasksThatAllow, type TaskAction } from './actionAvailability';

// The actions exist only below the first base path of the GUI API, whichever list the user is in.
const tasklist = new OfficialTasklistApi();

export type ChangeOfARow = (userTask: UserTask) => UserTask;

// What the actions need of the list: a way to draw the effect into the rows.
export interface RowsOfTheList {
  changeRows: (userTaskIds: string[], change: ChangeOfARow) => void;
}

function personOf(user: User): Person {
  return { id: user.id, display: user.display, displayShort: user.displayShort, email: user.email };
}

function idsOf(userTasks: UserTask[]) {
  return userTasks.map(({ id }) => id);
}

const badRequest = 400;
const conflict = 409;

function statusOf(error: unknown) {
  return error instanceof GuiApiError ? error.status : undefined;
}

// The tasks as the server keeps them now. A task the user can no longer see is left out.
async function readAgain(ids: string[]) {
  const answers = await Promise.allSettled(ids.map((userTaskId) => tasklist.getUserTask({ userTaskId })));
  return answers.flatMap((answer) => (answer.status === 'fulfilled' ? [answer.value] : []));
}

// The actions on the user tasks of a list. One task goes out in the form for one task, several in
// the list form, so twenty selected rows cause one request. The update stream confirms an action
// only a moment later, so the rows show its effect as soon as the server accepted it.
export function useTaskActions(rows: RowsOfTheList, tellTheUser: (text: string) => void) {
  const currentUser = useCurrentUser();
  const texts = useTexts();

  return useMemo(() => {
    // Why the server refused an action, told from the tasks read again: a 409 means that a task
    // ended or was suspended in the meantime. Every other refusal gets a text that does not tell
    // whether the task exists.
    async function explainTheRefusal(ids: string[], status: number | undefined, action: TaskAction) {
      if (status !== conflict && !(status === badRequest && action === 'giveBack')) {
        tellTheUser(texts('actions.failed'));
        return;
      }
      const tasksNow = await readAgain(ids);
      for (const userTask of tasksNow) {
        rows.changeRows([userTask.id], () => userTask);
      }
      if (status === badRequest) {
        tellTheUser(texts('actions.heldByAnotherUser'));
        return;
      }
      const hasOneEnded = tasksNow.some((userTask) => ['completed', 'cancelled'].includes(stateOf(userTask)));
      tellTheUser(texts(hasOneEnded ? 'actions.endedMeanwhile' : 'actions.suspendedMeanwhile'));
    }

    // Sends the action for the tasks that allow it, and draws its effect once the server accepted it.
    async function act(action: TaskAction, userTasks: UserTask[], send: (ids: string[]) => Promise<unknown>, change: ChangeOfARow) {
      const ids = idsOf(tasksThatAllow(userTasks, action));
      if (ids.length === 0) {
        return;
      }
      try {
        await send(ids);
        rows.changeRows(ids, change);
      } catch (error) {
        console.warn('An action on user tasks was refused.', error);
        await explainTheRefusal(ids, statusOf(error), action);
      }
    }

    return {
      claim: (userTasks: UserTask[]) =>
        act(
          'claim',
          userTasks,
          (ids) => (ids.length === 1 ? tasklist.claimTask({ userTaskId: ids[0] }) : tasklist.claimTasks({ userTaskIds: { userTaskIds: ids } })),
          (userTask) => ({ ...userTask, assignee: personOf(currentUser) }),
        ),
      giveBack: (userTask: UserTask) =>
        act(
          'giveBack',
          [userTask],
          ([userTaskId]) => tasklist.claimTask({ userTaskId, unclaim: true }),
          ({ assignee: _givenBack, ...givenBackTask }) => givenBackTask,
        ),
      removeCandidate: (userTask: UserTask, candidate: Person) =>
        act(
          'removeCandidate',
          [userTask],
          ([userTaskId]) => tasklist.assignTask({ userTaskId, userId: candidate.id, unassign: true }),
          (changed) => ({ ...changed, candidateUsers: (changed.candidateUsers ?? []).filter(({ id }) => id !== candidate.id) }),
        ),
      // The person becomes a candidate user. The assignee stays as it is.
      propose: (userTasks: UserTask[], person: Person) =>
        act(
          'propose',
          userTasks,
          (ids) =>
            ids.length === 1
              ? tasklist.assignTask({ userTaskId: ids[0], userId: person.id })
              : tasklist.assignTasks({ userId: person.id, userTaskIds: { userTaskIds: ids } }),
          (changed) => ({
            ...changed,
            candidateUsers: [...(changed.candidateUsers ?? []).filter(({ id }) => id !== person.id), person],
          }),
        ),
      markAsRead: (userTasks: UserTask[], isRead: boolean) =>
        act(
          'markAsRead',
          userTasks,
          (ids) =>
            ids.length === 1
              ? tasklist.markTaskAsRead({ userTaskId: ids[0], unread: !isRead })
              : tasklist.markTasksAsRead({ unread: !isRead, userTaskIds: { userTaskIds: ids } }),
          (changed) => ({ ...changed, read: isRead ? new Date().toISOString() : undefined }),
        ),
      // The follow-up date has no list form, so each task gets a request of its own. Without a
      // timestamp the date is deleted.
      setFollowUp: (userTasks: UserTask[], timestamp: string | undefined) =>
        act(
          'followUp',
          userTasks,
          (ids) => Promise.all(ids.map((userTaskId) => tasklist.setFollowUpDate({ userTaskId, followUpDateRequest: { timestamp } }))),
          (changed) => ({ ...changed, followUpDate: timestamp }),
        ),
      // An empty text clears the note.
      writeNote: (userTasks: UserTask[], text: string) =>
        act(
          'note',
          userTasks,
          (ids) =>
            ids.length === 1
              ? tasklist.setUserTaskNote({ userTaskId: ids[0], noteRequest: { text } })
              : tasklist.setUserTasksNote({ userTasksNoteRequest: { userTaskIds: ids, text } }),
          (changed) => ({ ...changed, note: text || undefined }),
        ),
    };
  }, [rows, tellTheUser, currentUser, texts]);
}

export type TaskActions = ReturnType<typeof useTaskActions>;
