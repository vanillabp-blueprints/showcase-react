import { Box, Tooltip } from '@mui/material';
import type { Person } from '../api/generated/official-gui-api';
import { useTexts } from '../i18n/i18n';

// The short form of a person, else the email address, else the user id, as in a person column of
// a module. On mouse-over of the name the long form, the user id and the email address.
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
      <Box component="span">{person.displayShort || person.email || person.id}</Box>
    </Tooltip>
  );
}
