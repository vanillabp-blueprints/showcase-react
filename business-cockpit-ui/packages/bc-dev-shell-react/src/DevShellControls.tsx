// The dev shell's own controls: the drop-down of the user tasks and cases, the choice of the user
// and the choice of the language. They sit in the bar above the page, and none of their styles
// reach into a part.
import { useEffect, useState, type ComponentType } from 'react';
import { Autocomplete, FormControl, InputLabel, MenuItem, Select, TextField, ToggleButton, ToggleButtonGroup } from '@mui/material';
import { languagesOfTheCockpit, textOf, type DevShell, type DevShellState, type EntryChoice, type EntryKind } from './generated/shared';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ReactDevShell = DevShell<ComponentType<any>>;

interface ControlProps {
  shell: ReactDevShell;
  state: DevShellState;
}

const noUser = '---';
const moreEntries: EntryChoice = { kind: 'userTask', id: '', title: '' };

export function EntryPicker({ shell, state }: ControlProps) {
  const [isOpen, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [entries, setEntries] = useState<EntryChoice[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [blockNumber, setBlockNumber] = useState(0);
  const kind = state.entryKind;
  const language = state.language;

  useEffect(() => {
    if (!isOpen || state.chosenUserId === undefined) {
      return undefined;
    }
    let isLeft = false;
    shell.findEntries(kind, text, 0).then(
      (block) => {
        if (isLeft) return;
        setEntries(block.entries);
        setHasMore(block.hasMore);
        setBlockNumber(0);
      },
      (error: unknown) => console.error('The simulator does not list the entries', error),
    );
    return () => {
      isLeft = true;
    };
  }, [shell, isOpen, kind, text, state.chosenUserId, language]);

  const loadTheNextBlock = () =>
    shell.findEntries(kind, text, blockNumber + 1).then((block) => {
      setEntries((loaded) => [...loaded, ...block.entries]);
      setHasMore(block.hasMore);
      setBlockNumber(blockNumber + 1);
    });

  return (
    <>
      <ToggleButtonGroup exclusive size="small" value={kind} onChange={(_, chosen: EntryKind | null) => chosen && shell.chooseEntryKind(chosen)}>
        <ToggleButton value="userTask">{textOf('userTasks', language)}</ToggleButton>
        <ToggleButton value="workflow">{textOf('cases', language)}</ToggleButton>
      </ToggleButtonGroup>
      <Autocomplete<EntryChoice>
        data-testid="entry-picker"
        sx={{ width: 360 }}
        size="small"
        open={isOpen}
        onOpen={() => setOpen(true)}
        onClose={() => setOpen(false)}
        // A click on "More entries" must not close the list: opening it again starts with the first
        // block. A click on an entry closes it in onChange.
        disableCloseOnSelect
        options={hasMore ? [...entries, moreEntries] : entries}
        filterOptions={(options) => options}
        getOptionLabel={(entry) => (entry === moreEntries ? textOf('more', language) : entry.title)}
        getOptionKey={(entry) => (entry === moreEntries ? 'more' : entry.id)}
        isOptionEqualToValue={(one, other) => one.id === other.id}
        value={null}
        inputValue={text}
        onInputChange={(_, typed, reason) => reason === 'input' && setText(typed)}
        onChange={(_, chosen) => {
          if (chosen === moreEntries) {
            void loadTheNextBlock();
          } else if (chosen) {
            setText('');
            setOpen(false);
            shell.openEntry(chosen);
          }
        }}
        noOptionsText={textOf('noEntries', language)}
        renderInput={(params) => <TextField {...params} label={textOf('pickAnEntry', language)} />}
      />
    </>
  );
}

export function ChoiceOfUser({ shell, state }: ControlProps) {
  const language = state.language;
  return (
    <FormControl size="small" sx={{ minWidth: 200 }} data-testid="user-choice">
      <InputLabel id="dev-shell-user-label">{textOf('user', language)}</InputLabel>
      <Select
        labelId="dev-shell-user-label"
        label={textOf('user', language)}
        value={state.chosenUserId ?? noUser}
        onChange={(event) => void shell.chooseUser(event.target.value === noUser ? undefined : event.target.value)}
      >
        <MenuItem value={noUser}>{textOf('noUser', language)}</MenuItem>
        {state.users.map((user) => (
          <MenuItem key={user.id} value={user.id}>
            {user.id}
          </MenuItem>
        ))}
      </Select>
    </FormControl>
  );
}

export function ChoiceOfLanguage({ shell, state }: ControlProps) {
  return (
    <FormControl size="small" sx={{ minWidth: 120 }} data-testid="language-choice">
      <InputLabel id="dev-shell-language-label">{textOf('language', state.language)}</InputLabel>
      <Select labelId="dev-shell-language-label" label={textOf('language', state.language)} value={state.language} onChange={(event) => shell.chooseLanguage(event.target.value)}>
        {languagesOfTheCockpit.map((language) => (
          <MenuItem key={language} value={language}>
            {language}
          </MenuItem>
        ))}
      </Select>
    </FormControl>
  );
}
