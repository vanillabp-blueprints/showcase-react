import { Box, Tooltip } from '@mui/material';
import type { Person } from '../../api/generated/official-gui-api';

const isAPerson = (value: unknown): value is Person =>
  value !== null && typeof value === 'object' && typeof (value as Person).id === 'string';

// One person of a column of a module: the short form, else the email address, else the user id.
// On mouse-over the long form, an empty line, the user id and the email address.
function OnePerson({ person }: { person: Person }) {
  const details = (
    <Box data-person-details>
      <div>{person.display ?? ''}</div>
      <div>&nbsp;</div>
      <div>{person.id}</div>
      <div>{person.email ?? ''}</div>
    </Box>
  );
  return (
    <Tooltip title={details}>
      <Box component="span" data-person={person.id}>
        {person.displayShort || person.email || person.id}
      </Box>
    </Tooltip>
  );
}

// A person, or a list of persons, at the path of a column of a module.
export function PersonCell({ value }: { value: unknown }) {
  const persons = (Array.isArray(value) ? value : [value]).filter(isAPerson);
  return (
    <>
      {persons.map((person, index) => (
        <span key={person.id}>
          {index > 0 && ', '}
          <OnePerson person={person} />
        </span>
      ))}
    </>
  );
}
