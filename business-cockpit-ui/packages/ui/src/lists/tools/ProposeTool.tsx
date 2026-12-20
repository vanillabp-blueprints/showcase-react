import { Autocomplete, Button, TextField } from '@mui/material';
import { useEffect, useState } from 'react';
import { OfficialTasklistApi } from '../../api/clients';
import type { Person } from '../../api/generated/official-gui-api';
import { useTexts } from '../../i18n/i18n';

const tasklist = new OfficialTasklistApi();

// The search asks the server for this many persons at most.
const mostPersonsFound = 10;

function nameOf(person: Person) {
  return person.display || person.displayShort || person.id;
}

// The persons whose id, name or email holds the words typed so far.
function usePersonsFound(words: string) {
  const [persons, setPersons] = useState<Person[]>([]);
  useEffect(() => {
    let isStillWanted = true;
    tasklist.findUsers({ query: words, limit: mostPersonsFound }).then(
      (answer) => isStillWanted && setPersons(answer.users ?? []),
      (error: unknown) => console.warn('The search for persons failed.', error),
    );
    return () => {
      isStillWanted = false;
    };
  }, [words]);
  return persons;
}

// The details of the tool "propose to": the search for a person, and the button that makes the
// person a candidate user of the selected tasks.
export function ProposeDetails({ propose }: { propose: (person: Person) => void }) {
  const texts = useTexts();
  const [words, setWords] = useState('');
  const [chosen, setChosen] = useState<Person | null>(null);
  const persons = usePersonsFound(words);
  return (
    <>
      <Autocomplete
        options={persons}
        value={chosen}
        onChange={(_event, person) => setChosen(person)}
        inputValue={words}
        onInputChange={(_event, typed) => setWords(typed)}
        getOptionLabel={nameOf}
        getOptionKey={(person) => person.id}
        isOptionEqualToValue={(option, value) => option.id === value.id}
        filterOptions={(found) => found}
        noOptionsText={texts('tools.noPersonFound')}
        renderInput={(input) => <TextField {...input} label={texts('tools.person')} autoFocus />}
      />
      <Button variant="contained" disabled={!chosen} onClick={() => chosen && propose(chosen)}>
        {texts('tools.proposeTo')}
      </Button>
    </>
  );
}
