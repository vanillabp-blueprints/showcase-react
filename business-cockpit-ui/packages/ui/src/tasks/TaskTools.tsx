import AssignmentIndIcon from '@mui/icons-material/AssignmentInd';
import EditNoteIcon from '@mui/icons-material/EditNote';
import { useState } from 'react';
import type { UserTask } from '../api/generated/official-gui-api';
import { useTexts } from '../i18n/i18n';
import { ListToolbar, Tool } from '../lists/ListToolbar';
import { NoteEditor } from '../lists/NoteEditor';
import { ToolPopover } from '../lists/ToolPopover';
import type { TaskActions } from './taskActions';

type ToolWithDetails = 'note';

// The tools of a task list. Each acts on the selected rows, also when only one row is selected,
// and is disabled while no row is selected.
export function TaskTools({ selectedTasks, actions }: { selectedTasks: UserTask[]; actions: TaskActions }) {
  const texts = useTexts();
  const [openDetails, setOpenDetails] = useState<{ tool: ToolWithDetails; anchor: HTMLElement }>();
  const nothingSelected = selectedTasks.length === 0;
  const close = () => setOpenDetails(undefined);
  const detailsOf = (tool: ToolWithDetails) => (openDetails?.tool === tool ? openDetails.anchor : null);

  return (
    <ListToolbar>
      <Tool label={texts('tools.claim')} icon={<AssignmentIndIcon />} isDisabled={nothingSelected} onClick={() => actions.claim(selectedTasks)} />
      <Tool
        label={texts('tools.note')}
        icon={<EditNoteIcon />}
        isDisabled={nothingSelected}
        onClick={(anchor) => setOpenDetails({ tool: 'note', anchor })}
      />
      <ToolPopover label={texts('tools.note')} anchor={detailsOf('note')} close={close}>
        <NoteEditor
          note=""
          save={(text) => {
            close();
            actions.writeNote(selectedTasks, text);
          }}
        />
      </ToolPopover>
    </ListToolbar>
  );
}
