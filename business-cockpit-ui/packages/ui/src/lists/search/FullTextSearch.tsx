import ClearIcon from '@mui/icons-material/Clear';
import SearchIcon from '@mui/icons-material/Search';
import { Autocomplete, IconButton, InputAdornment, TextField } from '@mui/material';
import { useEffect, useState } from 'react';
import { useTexts } from '../../i18n/i18n';

// The server suggests nothing below three characters, so the field does not ask before.
const shortestInputToSuggest = 3;
// The field asks only when the user has stopped typing for this long, not at every key.
const pauseBeforeSuggesting = 300;
// The server answers up to 21 words, so the list can tell that there may be more. It shows 20.
const mostSuggestionsShown = 20;

// The words the server suggests for the input, in the order the server gives them, the most
// frequent first. An answer for an older input shows nothing.
function useSuggestions(input: string, suggest: (query: string) => Promise<string[]>) {
  const [suggestions, setSuggestions] = useState<string[]>([]);
  useEffect(() => {
    if (input.length < shortestInputToSuggest) {
      setSuggestions([]);
      return;
    }
    let isStillWanted = true;
    const timer = setTimeout(() => {
      suggest(input).then(
        (words) => isStillWanted && setSuggestions(words.slice(0, mostSuggestionsShown)),
        (error: unknown) => console.warn('The suggestions for the search could not be loaded.', error),
      );
    }, pauseBeforeSuggesting);
    return () => {
      isStillWanted = false;
      clearTimeout(timer);
    };
  }, [input, suggest]);
  return suggestions;
}

interface FullTextSearchProps {
  // The text the list searches for now. The input may differ while the user types.
  searchedText: string;
  search: (text: string) => void;
  suggest: (query: string) => Promise<string[]>;
}

// The full-text search of a list. A click takes a suggestion, the Enter key takes the input, and
// the x button clears the search. The field takes the rest of the width of the toolbar.
export function FullTextSearch({ searchedText, search, suggest }: FullTextSearchProps) {
  const texts = useTexts();
  const [input, setInput] = useState(searchedText);
  const suggestions = useSuggestions(input, suggest);

  return (
    <Autocomplete
      freeSolo
      options={suggestions}
      // The server has chosen and ordered the words already.
      filterOptions={(words) => words}
      value={searchedText || null}
      onChange={(_event, text) => search(text ?? '')}
      inputValue={input}
      onInputChange={(_event, typed) => setInput(typed)}
      sx={{ flex: 1, minWidth: 240 }}
      renderInput={(field) => (
        <TextField
          {...field}
          size="small"
          placeholder={texts('search.fullText')}
          slotProps={{
            ...field.slotProps,
            htmlInput: { ...field.slotProps.htmlInput, 'aria-label': texts('search.fullText') },
            input: {
              ...field.slotProps.input,
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" />
                </InputAdornment>
              ),
              // This x button replaces the one of the component, so it shows whenever there is input,
              // not only while the mouse is over the field.
              endAdornment: input !== '' && (
                <InputAdornment position="end">
                  <IconButton
                    size="small"
                    aria-label={texts('search.clear')}
                    onClick={() => {
                      setInput('');
                      search('');
                    }}
                  >
                    <ClearIcon fontSize="small" />
                  </IconButton>
                </InputAdornment>
              ),
            },
          }}
        />
      )}
    />
  );
}
