import FilterAltOffIcon from '@mui/icons-material/FilterAltOff';
import { useTexts } from '../../i18n/i18n';
import { Tool } from '../ListToolbar';
import type { ListSearch } from './searchState';

// The tool that resets the full-text search and the filters of all columns at once. It is disabled
// while the list searches for nothing.
export function ResetSearchesTool({ search }: { search: ListSearch }) {
  const texts = useTexts();
  return <Tool label={texts('search.resetAll')} icon={<FilterAltOffIcon />} isDisabled={!search.isSearching} onClick={search.resetAll} />;
}
