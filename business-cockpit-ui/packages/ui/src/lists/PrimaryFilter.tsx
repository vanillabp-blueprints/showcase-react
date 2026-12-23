import { ToggleButton, ToggleButtonGroup } from '@mui/material';
import { useFormats, useTexts } from '../i18n/i18n';
import type { PrimaryFilters } from './listKind';
import { CountWithCapNotice } from './window/CapNotice';

export type PrimaryFilterCounts<Mode extends string> = Partial<Record<Mode, number>>;

interface PrimaryFilterProps<Mode extends string> {
  filters: PrimaryFilters<Mode>;
  chosen: Mode;
  counts: PrimaryFilterCounts<Mode>;
  choose: (primaryFilter: Mode) => void;
  // Tells when the mouse enters or leaves the button of the filter that is counted on mouse-over.
  mouseOver: (isOver: boolean) => void;
}

// The buttons on the left of the status line. Each one shows its short label and its count in
// brackets, once the count is known.
export function PrimaryFilter<Mode extends string>({ filters, chosen, counts, choose, mouseOver }: PrimaryFilterProps<Mode>) {
  const texts = useTexts();
  const formats = useFormats();
  const labelWithCount = (primaryFilter: Mode) => {
    const label = texts(filters.labelOf[primaryFilter]!);
    const count = counts[primaryFilter];
    return count === undefined ? label : texts('primaryFilters.withCount', { label, count: formats.number(count) });
  };
  return (
    <ToggleButtonGroup
      exclusive
      size="small"
      color="primary"
      value={chosen}
      aria-label={texts(filters.title)}
      onChange={(_event, primaryFilter: Mode | null) => primaryFilter && choose(primaryFilter)}
    >
      {filters.offered.map((primaryFilter) => {
        const isCountedOnMouseOver = primaryFilter === filters.countedOnMouseOver;
        return (
          <ToggleButton
            key={primaryFilter}
            value={primaryFilter}
            sx={{ textTransform: 'none', paddingY: 0.25 }}
            onMouseEnter={isCountedOnMouseOver ? () => mouseOver(true) : undefined}
            onMouseLeave={isCountedOnMouseOver ? () => mouseOver(false) : undefined}
          >
            <CountWithCapNotice count={counts[primaryFilter]}>
              <span>{labelWithCount(primaryFilter)}</span>
            </CountWithCapNotice>
          </ToggleButton>
        );
      })}
    </ToggleButtonGroup>
  );
}
