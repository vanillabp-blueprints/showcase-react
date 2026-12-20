import { useMemo } from 'react';
import { OfficialTasklistApi } from '../api/clients';
import type { Person, User, UserTask } from '../api/generated/official-gui-api';
import { useTexts } from '../i18n/i18n';
import { useCurrentUser } from '../shell/currentUser';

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

// The actions on the user tasks of a list. One task goes out in the form for one task, several in
// the list form, so twenty selected rows cause one request. The update stream confirms an action
// only a moment later, so the rows show its effect as soon as the server accepted it.
export function useTaskActions(rows: RowsOfTheList, tellTheUser: (text: string) => void) {
  const currentUser = useCurrentUser();
  const texts = useTexts();

  return useMemo(() => {
    async function act(userTasks: UserTask[], send: (ids: string[]) => Promise<unknown>, change: ChangeOfARow) {
      const ids = idsOf(userTasks);
      if (ids.length === 0) {
        return;
      }
      try {
        await send(ids);
        rows.changeRows(ids, change);
      } catch (error) {
        console.warn('An action on user tasks was refused.', error);
        tellTheUser(texts('actions.failed'));
      }
    }

    return {
      claim: (userTasks: UserTask[]) =>
        act(
          userTasks,
          (ids) => (ids.length === 1 ? tasklist.claimTask({ userTaskId: ids[0] }) : tasklist.claimTasks({ userTaskIds: { userTaskIds: ids } })),
          (userTask) => ({ ...userTask, assignee: personOf(currentUser) }),
        ),
      giveBack: (userTask: UserTask) =>
        act(
          [userTask],
          ([userTaskId]) => tasklist.claimTask({ userTaskId, unclaim: true }),
          ({ assignee: _givenBack, ...givenBackTask }) => givenBackTask,
        ),
      removeCandidate: (userTask: UserTask, candidate: Person) =>
        act(
          [userTask],
          ([userTaskId]) => tasklist.assignTask({ userTaskId, userId: candidate.id, unassign: true }),
          (changed) => ({ ...changed, candidateUsers: (changed.candidateUsers ?? []).filter(({ id }) => id !== candidate.id) }),
        ),
      // The person becomes a candidate user. The assignee stays as it is.
      propose: (userTasks: UserTask[], person: Person) =>
        act(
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
          userTasks,
          (ids) => Promise.all(ids.map((userTaskId) => tasklist.setFollowUpDate({ userTaskId, followUpDateRequest: { timestamp } }))),
          (changed) => ({ ...changed, followUpDate: timestamp }),
        ),
      // An empty text clears the note.
      writeNote: (userTasks: UserTask[], text: string) =>
        act(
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
