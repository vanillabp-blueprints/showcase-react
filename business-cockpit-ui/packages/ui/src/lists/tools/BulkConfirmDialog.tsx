import { Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle } from '@mui/material';
import { useState } from 'react';
import type { UserTask } from '../../api/generated/official-gui-api';
import { useTexts, type TextKey } from '../../i18n/i18n';
import { planOfTheBulkAction, type ActionThatAsksFirst } from './bulkActions';

const questionOf: Record<ActionThatAsksFirst, TextKey> = {
  claim: 'bulk.askBeforeClaim',
  propose: 'bulk.askBeforePropose',
};

interface WaitingAction {
  action: ActionThatAsksFirst;
  tasksToSend: UserTask[];
  send: (userTasks: UserTask[]) => void;
}

// A bulk claim or proposal whose selection holds ended or suspended tasks asks first, worded for the
// action. On yes it goes out without these tasks, on no nothing goes out. Without such tasks it goes
// out at once.
export function useQuestionAboutEndedAndSuspendedTasks() {
  const texts = useTexts();
  const [waiting, setWaiting] = useState<WaitingAction>();

  const sendOrAskFirst = (action: ActionThatAsksFirst, selectedTasks: UserTask[], send: (userTasks: UserTask[]) => void) => {
    const { tasksToSend, asksFirst } = planOfTheBulkAction(action, selectedTasks);
    if (asksFirst) {
      setWaiting({ action, tasksToSend, send });
    } else {
      send(selectedTasks);
    }
  };

  const answer = (isYes: boolean) => {
    if (isYes && waiting) {
      waiting.send(waiting.tasksToSend);
    }
    setWaiting(undefined);
  };

  const dialog = (
    <Dialog open={waiting !== undefined} onClose={() => answer(false)} aria-labelledby="ended-or-suspended-title">
      <DialogTitle id="ended-or-suspended-title">{texts('bulk.endedOrSuspendedTitle')}</DialogTitle>
      <DialogContent>
        <DialogContentText>{waiting && texts(questionOf[waiting.action])}</DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={() => answer(false)}>{texts('bulk.no')}</Button>
        <Button variant="contained" onClick={() => answer(true)} autoFocus>
          {texts('bulk.yes')}
        </Button>
      </DialogActions>
    </Dialog>
  );

  return { sendOrAskFirst, dialog };
}
