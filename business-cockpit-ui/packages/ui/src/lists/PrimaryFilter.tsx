import { ToggleButton, ToggleButtonGroup } from '@mui/material';
import type { UserTaskRetrieveMode } from '../api/generated/official-gui-api';
import { useFormats, useTexts, type TextKey } from '../i18n/i18n';
import { CountWithCapNotice } from './window/CapNotice';

// The primary filters of the interview (`Q-PRIMARY-FILTERS`), in their order. `OpenTaskOnlyFollowUp`
// is not offered.
export const offeredPrimaryFilters: UserTaskRetrieveMode[] = ['OpenTasksWithoutFollowUp', 'OpenTasksWithFollowUp', 'ClosedTasksOnly'];

export const defaultPrimaryFilter: UserTaskRetrieveMode = 'OpenTasksWithoutFollowUp';

const labelOf: Partial<Record<UserTaskRetrieveMode, TextKey>> = {
  OpenTasksWithoutFollowUp: 'primaryFilters.open',
  OpenTasksWithFollowUp: 'primaryFilters.allOpen',
  OpenTaskOnlyFollowUp: 'primaryFilters.followUp',
  ClosedTasksOnly: 'primaryFilters.closed',
};

export type PrimaryFilterCounts = Partial<Record<UserTaskRetrieveMode, number>>;

interface PrimaryFilterProps {
  chosen: UserTaskRetrieveMode;
  counts: PrimaryFilterCounts;
  choose: (primaryFilter: UserTaskRetrieveMode) => void;
  // The count of the closed tasks grows without end and is rarely needed, so it is asked only while
  // the mouse is over its button.
  mouseOverClosed: (isOver: boolean) => void;
}

// The buttons on the left of the status line. Each one shows its short label and its count in
// brackets, once the count is known.
export function PrimaryFilter({ chosen, counts, choose, mouseOverClosed }: PrimaryFilterProps) {
  const texts = useTexts();
  const formats = useFormats();
  const labelWithCount = (primaryFilter: UserTaskRetrieveMode) => {
    const label = texts(labelOf[primaryFilter]!);
    const count = counts[primaryFilter];
    return count === undefined ? label : texts('primaryFilters.withCount', { label, count: formats.number(count) });
  };
  return (
    <ToggleButtonGroup
      exclusive
      size="small"
      color="primary"
      value={chosen}
      aria-label={texts('primaryFilters.title')}
      onChange={(_event, primaryFilter: UserTaskRetrieveMode | null) => primaryFilter && choose(primaryFilter)}
    >
      {offeredPrimaryFilters.map((primaryFilter) => (
        <ToggleButton
          key={primaryFilter}
          value={primaryFilter}
          sx={{ textTransform: 'none', paddingY: 0.25 }}
          onMouseEnter={primaryFilter === 'ClosedTasksOnly' ? () => mouseOverClosed(true) : undefined}
          onMouseLeave={primaryFilter === 'ClosedTasksOnly' ? () => mouseOverClosed(false) : undefined}
        >
          <CountWithCapNotice count={counts[primaryFilter]}>
            <span>{labelWithCount(primaryFilter)}</span>
          </CountWithCapNotice>
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}
