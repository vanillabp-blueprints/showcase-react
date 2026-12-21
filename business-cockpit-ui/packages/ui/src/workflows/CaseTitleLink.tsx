import { Link } from '@mui/material';
import { Link as RouterLink } from 'react-router';
import { lookOfTheTitle, type RowState } from '../lists/rowLook';
import { pathOf } from '../screens';

// The title of a case. It is a real link, so "open in new tab" works. A plain click opens the page
// of the case inside the application, in the same tab. A case always leads to the cockpit's own
// case page, whatever the type of its address says.
export function CaseTitleLink({ workflowId, title, state }: { workflowId: string; title: string; state: RowState }) {
  return (
    <Link component={RouterLink} to={pathOf.workflow(workflowId)} underline="hover" sx={lookOfTheTitle(state)}>
      {title}
    </Link>
  );
}
