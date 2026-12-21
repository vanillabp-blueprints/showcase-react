import AssignmentIndIcon from '@mui/icons-material/AssignmentInd';
import EditNoteIcon from '@mui/icons-material/EditNote';
import EventIcon from '@mui/icons-material/Event';
import PersonAddIcon from '@mui/icons-material/PersonAdd';
import type { ReactNode } from 'react';
import type { UserTask } from '../api/generated/official-gui-api';
import { useTexts } from '../i18n/i18n';
import { ListToolbar, Tool, ToolWithDetails } from '../lists/ListToolbar';
import { NoteEditor } from '../lists/NoteEditor';
import { FollowUpDetails } from '../lists/tools/FollowUpTool';
import { ProposeDetails } from '../lists/tools/ProposeTool';
import { useQuestionAboutEndedAndSuspendedTasks } from '../lists/tools/BulkConfirmDialog';
import { ReadTools } from '../lists/tools/ReadTool';
import { tasksThatAllow, type TaskAction } from './actionAvailability';
import type { TaskActions } from './taskActions';

// The tools of a task list, the bulk actions of the interview (`Q-BULK-ACTIONS`). Give back is not
// among them. Each acts on the selected rows, also when only one row is selected, and also on
// selected rows that left the window of loaded rows. A tool is disabled while no selected row
// allows its action, for example while no row is selected, or only ended tasks for a claim. The
// tools of the search come after them.
interface TaskToolsProps {
  selectedTasks: UserTask[];
  actions: Omit<TaskActions, 'claim'>;
  claim: (userTasks: UserTask[]) => void;
  searchTools: ReactNode;
}

export function TaskTools({ selectedTasks, actions, claim, searchTools }: TaskToolsProps) {
  const texts = useTexts();
  const nothingAllows = (action: TaskAction) => tasksThatAllow(selectedTasks, action).length === 0;
  const { sendOrAskFirst, dialog: questionAboutEndedAndSuspendedTasks } = useQuestionAboutEndedAndSuspendedTasks();

  return (
    <ListToolbar>
      <Tool label={texts('tools.claim')} icon={<AssignmentIndIcon />} isDisabled={nothingAllows('claim')} onClick={() => sendOrAskFirst('claim', selectedTasks, claim)} />
      <ToolWithDetails
        label={texts('tools.proposeTo')}
        icon={<PersonAddIcon />}
        isDisabled={nothingAllows('propose')}
        details={(close) => (
          <ProposeDetails
            propose={(person) => {
              close();
              sendOrAskFirst('propose', selectedTasks, (userTasks) => actions.propose(userTasks, person));
            }}
          />
        )}
      />
      <ReadTools isDisabled={nothingAllows('markAsRead')} markAsRead={(isRead) => actions.markAsRead(selectedTasks, isRead)} />
      <ToolWithDetails
        label={texts('tools.followUp')}
        icon={<EventIcon />}
        isDisabled={nothingAllows('followUp')}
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
        isDisabled={nothingAllows('note')}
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
      {searchTools}
      {questionAboutEndedAndSuspendedTasks}
    </ListToolbar>
  );
}
