import AssignmentIndIcon from '@mui/icons-material/AssignmentInd';
import EditNoteIcon from '@mui/icons-material/EditNote';
import EventIcon from '@mui/icons-material/Event';
import PersonAddIcon from '@mui/icons-material/PersonAdd';
import type { UserTask } from '../api/generated/official-gui-api';
import { useTexts } from '../i18n/i18n';
import { ListToolbar, Tool, ToolWithDetails } from '../lists/ListToolbar';
import { NoteEditor } from '../lists/NoteEditor';
import { FollowUpDetails } from '../lists/tools/FollowUpTool';
import { ProposeDetails } from '../lists/tools/ProposeTool';
import { ReadTools } from '../lists/tools/ReadTool';
import type { TaskActions } from './taskActions';

// The tools of a task list, the bulk actions of the interview (`Q-BULK-ACTIONS`). Each acts on the
// selected rows, also when only one row is selected, and is disabled while no row is selected.
export function TaskTools({ selectedTasks, actions }: { selectedTasks: UserTask[]; actions: TaskActions }) {
  const texts = useTexts();
  const nothingSelected = selectedTasks.length === 0;

  return (
    <ListToolbar>
      <Tool label={texts('tools.claim')} icon={<AssignmentIndIcon />} isDisabled={nothingSelected} onClick={() => actions.claim(selectedTasks)} />
      <ToolWithDetails
        label={texts('tools.proposeTo')}
        icon={<PersonAddIcon />}
        isDisabled={nothingSelected}
        details={(close) => (
          <ProposeDetails
            propose={(person) => {
              close();
              actions.propose(selectedTasks, person);
            }}
          />
        )}
      />
      <ReadTools isDisabled={nothingSelected} markAsRead={(isRead) => actions.markAsRead(selectedTasks, isRead)} />
      <ToolWithDetails
        label={texts('tools.followUp')}
        icon={<EventIcon />}
        isDisabled={nothingSelected}
        details={(close) => (
          <FollowUpDetails
            setFollowUp={(timestamp) => {
              close();
              actions.setFollowUp(selectedTasks, timestamp);
            }}
          />
        )}
      />
      <ToolWithDetails
        label={texts('tools.note')}
        icon={<EditNoteIcon />}
        isDisabled={nothingSelected}
        details={(close) => (
          <NoteEditor
            note=""
            save={(text) => {
              close();
              actions.writeNote(selectedTasks, text);
            }}
          />
        )}
      />
    </ListToolbar>
  );
}
