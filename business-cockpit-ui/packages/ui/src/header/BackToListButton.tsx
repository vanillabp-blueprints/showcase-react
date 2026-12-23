import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, IconButton, Snackbar, Tooltip } from '@mui/material';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useTexts } from '../i18n/i18n';
import { usePaths } from '../routes/useLocalisedAddress';
import { backToTheList } from '../tasks/backToTheList';
import { isInputAtRiskNow } from '../tasks/leaveGuard';

// The red button of the task tab that stands in place of the menu. It asks first in a dialog of the
// cockpit, and not with `window.confirm`, while input may be lost: the click on the confirm button
// gives the browser a fresh click to bring the list to the front, and a user who reads the question
// for long would have used up the time of the first click.
export function BackToListButton() {
  const texts = useTexts();
  const navigate = useNavigate();
  const paths = usePaths();
  const [isAsking, setAsking] = useState(false);
  const [isTheListElsewhere, setTheListElsewhere] = useState(false);
  const goBack = () => {
    setAsking(false);
    void backToTheList({
      showTheListHere: () => navigate(paths.allTasks),
      showWhereTheListIs: () => setTheListElsewhere(true),
    });
  };
  // Checked at the moment of the click: a task that ended or left the user meanwhile goes back at once.
  const askOrGoBack = () => (isInputAtRiskNow() ? setAsking(true) : goBack());

  return (
    <>
      <Tooltip title={texts('backToList.button')}>
        <IconButton
          edge="end"
          aria-label={texts('backToList.button')}
          onClick={askOrGoBack}
          sx={{ backgroundColor: 'error.main', color: 'error.contrastText', '&:hover': { backgroundColor: 'error.dark' } }}
        >
          <ArrowBackIcon />
        </IconButton>
      </Tooltip>
      <Dialog open={isAsking} onClose={() => setAsking(false)} aria-labelledby="back-to-list-question">
        <DialogTitle id="back-to-list-question">{texts('backToList.question')}</DialogTitle>
        <DialogContent>
          <DialogContentText>{texts('backToList.inputMayBeLost')}</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAsking(false)} autoFocus>
            {texts('backToList.stay')}
          </Button>
          <Button color="error" onClick={goBack}>
            {texts('backToList.leave')}
          </Button>
        </DialogActions>
      </Dialog>
      <Snackbar open={isTheListElsewhere} message={texts('backToList.listIsElsewhere')} onClose={() => setTheListElsewhere(false)} />
    </>
  );
}
