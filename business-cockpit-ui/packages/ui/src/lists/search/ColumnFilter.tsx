import FilterAltIcon from '@mui/icons-material/FilterAlt';
import FilterAltOutlinedIcon from '@mui/icons-material/FilterAltOutlined';
import { Box, Button, IconButton, TextField } from '@mui/material';
import { useState } from 'react';
import { useTexts } from '../../i18n/i18n';
import { ToolPopover } from '../ToolPopover';

interface ColumnFilterProps {
  heading: string;
  // The term the column filters by now, or undefined when it does not filter.
  term: string | undefined;
  filter: (term: string) => void;
}

// The filter of one column, a button in its header. A click shows a field for the term, which the
// Enter key or the button sets. The button looks filled while the column filters.
export function ColumnFilter({ heading, term, filter }: ColumnFilterProps) {
  const texts = useTexts();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [input, setInput] = useState('');
  const isFiltering = term !== undefined;
  const label = texts('search.filterColumn', { column: heading });
  const close = () => setAnchor(null);
  const filterAndClose = (newTerm: string) => {
    close();
    filter(newTerm);
  };

  return (
    <>
      <IconButton
        size="small"
        aria-label={label}
        aria-pressed={isFiltering}
        color={isFiltering ? 'primary' : 'default'}
        onClick={(event) => {
          setInput(term ?? '');
          setAnchor(event.currentTarget);
        }}
      >
        {isFiltering ? <FilterAltIcon fontSize="small" /> : <FilterAltOutlinedIcon fontSize="small" />}
      </IconButton>
      <ToolPopover label={label} anchor={anchor} close={close}>
        <TextField
          label={label}
          size="small"
          value={input}
          autoFocus
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              // Closing gives the focus back to the filter button. Without this, the browser would
              // take the same key as a click on that button and open the field again.
              event.preventDefault();
              filterAndClose(input);
            }
          }}
        />
        <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
          <Button disabled={!isFiltering} onClick={() => filterAndClose('')}>
            {texts('search.removeFilter')}
          </Button>
          <Button variant="contained" onClick={() => filterAndClose(input)}>
            {texts('search.setFilter')}
          </Button>
        </Box>
      </ToolPopover>
    </>
  );
}
