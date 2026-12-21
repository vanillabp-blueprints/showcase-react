import DoneAllIcon from '@mui/icons-material/DoneAll';
import { Button } from '@mui/material';
import { useTexts } from '../i18n/i18n';
import type { RowOfAList } from './listKind';
import { markerOf } from './rowMarkers';
import { rowsOf, type PageWindow } from './window/pageWindow';
import { useWindowContent } from './window/windowHooks';

// Acknowledges the changes the list shows (`Q-LIVE-MODE` is `live`). The list reads its rows again
// with a new start timestamp, so the markers go, and so do the removed rows and the ended rows a
// list of open rows still showed. The button stands next to the legend that explains the markers,
// and it is active only while a row has one.
export function AcknowledgeButton<Row extends RowOfAList>({ pageWindow }: { pageWindow?: PageWindow<Row> }) {
  const texts = useTexts();
  const content = useWindowContent(pageWindow);
  const aRowHasAMarker = rowsOf(content).some((row) => markerOf(row, content.changes) !== 'INITIAL');
  return (
    <Button size="small" variant="outlined" startIcon={<DoneAllIcon />} disabled={!aRowHasAMarker} onClick={() => pageWindow?.acknowledge()}>
      {texts('lists.acknowledge')}
    </Button>
  );
}
