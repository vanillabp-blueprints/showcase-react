import { Box, Tooltip } from '@mui/material';
import { useState, type ReactNode } from 'react';

interface CellTextProps {
  /** The whole text, shown on mouse-over when the cell cuts it. */
  text: string;
  align?: 'left' | 'right';
  children?: ReactNode;
}

// A text in a cell of a list. A text longer than the width of its column is cut at that width with
// an ellipsis, and the cell shows the whole text on mouse-over. The width comes from
// `--column-width`, which a column with a width sets on its cells. A column without a width grows
// with its longest text, so nothing is cut there.
export function CellText({ text, align = 'left', children }: CellTextProps) {
  const [isCut, setIsCut] = useState(false);
  const findOutWhetherItIsCut = (element: HTMLElement) => setIsCut(element.scrollWidth > element.clientWidth);
  return (
    <Tooltip title={isCut ? text : ''}>
      <Box
        component="span"
        data-cell-text
        onMouseEnter={(event) => findOutWhetherItIsCut(event.currentTarget)}
        sx={{
          display: 'block',
          maxWidth: 'var(--column-width, none)',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
          textAlign: align,
        }}
      >
        {children ?? text}
      </Box>
    </Tooltip>
  );
}
