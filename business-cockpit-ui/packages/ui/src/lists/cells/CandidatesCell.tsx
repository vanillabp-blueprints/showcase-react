import { Box, IconButton, Tooltip } from '@mui/material';
import DeleteIcon from '@mui/icons-material/Delete';
import GroupIcon from '@mui/icons-material/Group';
import PersonIcon from '@mui/icons-material/Person';
import type { Person } from '../../api/generated/official-gui-api';
import { useTexts } from '../../i18n/i18n';
import { PersonName } from '../PersonName';
import { visuallyHidden } from '../visuallyHidden';

// The column of the candidate users is as wide as an icon.
export const widthOfTheCandidatesColumn = 48;

// The heading is an icon of several people. Its text stays for screen readers only.
export function CandidatesHeading() {
  const texts = useTexts();
  return (
    <>
      <GroupIcon fontSize="small" aria-hidden sx={{ verticalAlign: 'middle' }} />
      <Box component="span" sx={visuallyHidden}>
        {texts('columns.candidateUsers')}
      </Box>
    </>
  );
}

interface CandidatesCellProps {
  candidates: Person[];
  mayRemove: boolean;
  removeCandidate: (candidate: Person) => void;
}

// One person shows the icon of one person, several the icon of several people. On mouse-over the
// list of all persons appears, each with a bin icon that removes the person from the task.
export function CandidatesCell({ candidates, mayRemove, removeCandidate }: CandidatesCellProps) {
  const texts = useTexts();
  if (candidates.length === 0) {
    return null;
  }
  const Icon = candidates.length === 1 ? PersonIcon : GroupIcon;
  const label = texts(candidates.length === 1 ? 'columns.oneCandidate' : 'columns.severalCandidates', { count: candidates.length });
  const allPersons = (
    <Box component="ul" aria-label={texts('columns.candidateUsers')} sx={{ margin: 0, padding: 0, listStyle: 'none' }}>
      {candidates.map((person) => (
        <Box component="li" key={person.id} sx={{ display: 'flex', alignItems: 'center', gap: 1, justifyContent: 'space-between' }}>
          <PersonName person={person} />
          <IconButton
            size="small"
            color="inherit"
            disabled={!mayRemove}
            aria-label={texts('actions.removeCandidate', { name: person.displayShort || person.display || person.id })}
            onClick={() => removeCandidate(person)}
          >
            <DeleteIcon fontSize="small" />
          </IconButton>
        </Box>
      ))}
    </Box>
  );
  // The list describes the icon and does not rename it, so the icon keeps its name while the list
  // is open.
  return (
    <Tooltip title={allPersons} describeChild>
      <Icon fontSize="small" titleAccess={label} />
    </Tooltip>
  );
}
