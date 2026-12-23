import { Link } from '@mui/material';
import { Link as RouterLink } from 'react-router';
import { lookOfTheTitle, type RowState } from '../lists/rowLook';
import { usePaths } from '../routes/useLocalisedAddress';

// The title of a case. It is a real link, so "open in new tab" works. A plain click opens the page
// of the case inside the application, in the same tab. A case always leads to the cockpit's own
// case page, whatever the type of its address says.
export function CaseTitleLink({ workflowId, title, state }: { workflowId: string; title: string; state: RowState }) {
  const paths = usePaths();
  return (
    <Link component={RouterLink} to={paths.workflow(workflowId)} underline="hover" sx={lookOfTheTitle(state)}>
      {title}
    </Link>
  );
}
