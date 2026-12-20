import { Box, Checkbox } from '@mui/material';
import type { Person } from '../../api/generated/official-gui-api';
import { useTexts } from '../../i18n/i18n';
import { useCurrentUser } from '../../shell/currentUser';
import { PersonName } from '../PersonName';

// The width of the bar that marks a task the user has claimed. Every assignee cell keeps this room,
// so the names to the right of the bar stay aligned with the names of all other rows.
const widthOfTheBar = '3px';

// The checkbox shows on mouse-over of the cell, whether or not the details of the person show, and
// while it has the focus of the keyboard. It keeps its room when hidden, so the names stay aligned.
const claimCheckboxOnMouseOver = {
  '& .claim-checkbox': { visibility: 'hidden' },
  'td:hover & .claim-checkbox, & .claim-checkbox.Mui-focusVisible': { visibility: 'visible' },
};

interface AssigneeCellProps {
  assignee?: Person;
  taskTitle: string;
  mayClaim: boolean;
  claim: () => void;
  giveBack: () => void;
}

// The assignee of a task, and the checkbox that claims the task. A task the user has claimed shows
// the bar, and its checked checkbox gives the task back. The checkbox is disabled where the task
// takes no claim, for example when it has ended.
export function AssigneeCell({ assignee, taskTitle, mayClaim, claim, giveBack }: AssigneeCellProps) {
  const texts = useTexts();
  const currentUser = useCurrentUser();
  const isClaimedByTheUser = assignee?.id === currentUser.id;
  return (
    <Box sx={[{ display: 'flex', alignItems: 'center' }, claimCheckboxOnMouseOver]}>
      <Checkbox
        size="small"
        className="claim-checkbox"
        checked={isClaimedByTheUser}
        disabled={!mayClaim}
        onChange={isClaimedByTheUser ? giveBack : claim}
        sx={{ padding: 0.25 }}
        slotProps={{ input: { 'aria-label': texts('actions.claimTask', { title: taskTitle }) } }}
      />
      <Box
        data-claimed-by-me={isClaimedByTheUser}
        sx={{
          borderLeft: `${widthOfTheBar} solid`,
          borderLeftColor: isClaimedByTheUser ? 'primary.main' : 'transparent',
          paddingLeft: 1,
          minHeight: '1.5em',
        }}
      >
        {assignee && <PersonName person={assignee} />}
      </Box>
    </Box>
  );
}
