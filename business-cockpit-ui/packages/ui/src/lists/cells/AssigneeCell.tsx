import { Box } from '@mui/material';
import type { Person } from '../../api/generated/official-gui-api';
import { useCurrentUser } from '../../shell/currentUser';
import { PersonName } from '../PersonName';

// The width of the bar that marks a task the user has claimed. Every assignee cell keeps this room,
// so the names to the right of the bar stay aligned with the names of all other rows.
const widthOfTheBar = '3px';

export function AssigneeCell({ assignee }: { assignee?: Person }) {
  const currentUser = useCurrentUser();
  const isClaimedByTheUser = assignee?.id === currentUser.id;
  return (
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
  );
}
