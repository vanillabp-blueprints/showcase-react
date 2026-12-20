import { Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle } from '@mui/material';
import { useState } from 'react';
import type { UserTask } from '../api/generated/official-gui-api';
import { useTexts } from '../i18n/i18n';
import { useCurrentUser } from '../shell/currentUser';
import { tasksThatAllow } from './actionAvailability';

// Claiming overwrites the assignee, and the server does not ask. So a claim that would take tasks
// away from colleagues asks first, every time. The question has no "don't ask again".
export function useClaimThatAsksFirst(claim: (userTasks: UserTask[]) => void) {
  const texts = useTexts();
  const currentUser = useCurrentUser();
  const [waitingTasks, setWaitingTasks] = useState<UserTask[]>();

  const askFirst = (userTasks: UserTask[]) => {
    const heldByColleagues = tasksThatAllow(userTasks, 'claim').filter(({ assignee }) => assignee && assignee.id !== currentUser.id);
    if (heldByColleagues.length === 0) {
      claim(userTasks);
    } else {
      setWaitingTasks(userTasks);
    }
  };

  const heldByColleagues = (waitingTasks ?? []).filter(({ assignee }) => assignee && assignee.id !== currentUser.id).length;
  const answer = (isYes: boolean) => {
    if (isYes && waitingTasks) {
      claim(waitingTasks);
    }
    setWaitingTasks(undefined);
  };
  const question =
    waitingTasks?.length === 1 ? texts('claim.askForOneTask') : texts('claim.askForSelectedTasks', { count: heldByColleagues });

  const dialog = (
    <Dialog open={waitingTasks !== undefined} onClose={() => answer(false)} aria-labelledby="confirm-claim-title">
      <DialogTitle id="confirm-claim-title">{texts('claim.title')}</DialogTitle>
      <DialogContent>
        <DialogContentText>{question}</DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={() => answer(false)}>{texts('claim.no')}</Button>
        <Button variant="contained" onClick={() => answer(true)} autoFocus>
          {texts('claim.yes')}
        </Button>
      </DialogActions>
    </Dialog>
  );

  return { claim: askFirst, dialog };
}
