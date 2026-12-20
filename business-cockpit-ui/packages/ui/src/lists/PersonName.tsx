import { Box, Tooltip } from '@mui/material';
import type { Person } from '../api/generated/official-gui-api';
import { useTexts } from '../i18n/i18n';

// The short form of a person, and on mouse-over of the name the long form, the user id and the
// email address. A person the user directory does not know shows the user id.
export function PersonName({ person }: { person: Person }) {
  const texts = useTexts();
  const details = (
    <>
      {person.display && <div>{person.display}</div>}
      <div>{texts('menu.userId', { id: person.id })}</div>
      <div>{person.email ? texts('menu.email', { email: person.email }) : texts('menu.noEmail')}</div>
    </>
  );
  return (
    <Tooltip title={details}>
      <Box component="span">{person.displayShort || person.display || person.id}</Box>
    </Tooltip>
  );
}
