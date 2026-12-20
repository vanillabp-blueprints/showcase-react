import { ToggleButton, ToggleButtonGroup } from '@mui/material';
import { useLocation, useNavigate } from 'react-router';
import { CountWithCapNotice } from '../lists/window/CapNotice';
import { useFormats, useTexts, type TextKey } from '../i18n/i18n';
import { pathOf } from '../screens';
import { useCounts, type ListCounts } from './useCounts';

const lists: Array<{ count: keyof ListCounts; label: TextKey; path: string }> = [
  { count: 'myTasks', label: 'lists.myTasks', path: pathOf.myTasks },
  { count: 'allTasks', label: 'lists.allTasks', path: pathOf.allTasks },
  { count: 'cases', label: 'lists.cases', path: pathOf.cases },
];

// The three lists of the main window, each with its count in brackets. A click opens the list
// without any narrowing.
export function ListToggle() {
  const texts = useTexts();
  const formats = useFormats();
  const counts = useCounts();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const pathOfTheOpenList = lists.find(({ path }) => pathname === path)?.path ?? null;

  return (
    <ToggleButtonGroup
      exclusive
      size="small"
      color="primary"
      value={pathOfTheOpenList}
      aria-label={texts('header.lists')}
      onChange={(_event, path: string | null) => path && navigate(path)}
      sx={{ backgroundColor: 'background.paper' }}
    >
      {lists.map(({ count, label, path }) => (
        <ToggleButton key={path} value={path} sx={{ textTransform: 'none' }}>
          <CountWithCapNotice count={counts[count]}>
            <span>
              {counts[count] === undefined
                ? texts(label)
                : texts('header.listWithCount', { list: texts(label), count: formats.number(counts[count]) })}
            </span>
          </CountWithCapNotice>
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}
