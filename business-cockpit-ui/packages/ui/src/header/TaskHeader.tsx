import AssignmentIndIcon from '@mui/icons-material/AssignmentInd';
import AssignmentReturnIcon from '@mui/icons-material/AssignmentReturn';
import EventIcon from '@mui/icons-material/Event';
import MarkEmailUnreadIcon from '@mui/icons-material/MarkEmailUnread';
import PersonAddIcon from '@mui/icons-material/PersonAdd';
import { Box, IconButton, TextField, Tooltip } from '@mui/material';
import { useEffect, useState, type ReactNode } from 'react';
import type { UserTask } from '../api/generated/official-gui-api';
import { useLanguage, useTexts } from '../i18n/i18n';
import { CellText } from '../lists/cells/CellText';
import { ToolPopover } from '../lists/ToolPopover';
import { FollowUpDetails } from '../lists/tools/FollowUpTool';
import { ProposeDetails } from '../lists/tools/ProposeTool';
import { useCurrentUser } from '../shell/currentUser';
import { mayActOn } from '../tasks/actionAvailability';
import type { TaskActions } from '../tasks/taskActions';
import { taskHeaderInformation } from './taskHeaderInformation';

// Each action is an icon with its name on mouse-over, so the header has room for all of them.
function HeaderAction({ label, icon, isDisabled, onClick }: { label: string; icon: ReactNode; isDisabled: boolean; onClick: (button: HTMLElement) => void }) {
  return (
    <Tooltip title={label}>
      {/* A disabled button gets no mouse events, so the span keeps the name on mouse-over. */}
      <span>
        <IconButton color="inherit" aria-label={label} disabled={isDisabled} onClick={(event) => onClick(event.currentTarget)}>
          {icon}
        </IconButton>
      </span>
    </Tooltip>
  );
}

// An action which needs more input first, for example the person to propose the task to.
function HeaderActionWithDetails({ label, icon, isDisabled, details }: { label: string; icon: ReactNode; isDisabled: boolean; details: (close: () => void) => ReactNode }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const close = () => setAnchor(null);
  return (
    <>
      <HeaderAction label={label} icon={icon} isDisabled={isDisabled} onClick={setAnchor} />
      <ToolPopover label={label} anchor={anchor} close={close}>
        {anchor && details(close)}
      </ToolPopover>
    </>
  );
}

// The note of the task as a field in the header, visible at once. It is saved when the user leaves
// the field. Enter leaves it as well, so the note is saved once.
function NoteField({ userTask, writeNote }: { userTask: UserTask; writeNote: (text: string) => void }) {
  const texts = useTexts();
  const noteOnTheServer = userTask.note ?? '';
  const [draft, setDraft] = useState(noteOnTheServer);
  useEffect(() => setDraft(noteOnTheServer), [noteOnTheServer]);
  const saveWhenChanged = () => {
    if (draft !== noteOnTheServer) writeNote(draft);
  };
  return (
    <TextField
      size="small"
      name="note"
      placeholder={texts('tools.note')}
      value={draft}
      disabled={!mayActOn(userTask, 'note')}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={saveWhenChanged}
      onKeyDown={(event) => {
        if (event.key === 'Enter') (event.target as HTMLInputElement).blur();
      }}
      slotProps={{ htmlInput: { 'aria-label': texts('tools.note') }, input: { sx: { backgroundColor: 'background.paper' } } }}
      sx={{ width: 240, flexShrink: 0 }}
    />
  );
}

interface TaskHeaderProps {
  userTask: UserTask;
  actions: TaskActions;
  // Claims the task, and asks first when another user holds it.
  claim: (userTasks: UserTask[]) => void;
}

// The part of the application header while a task is open: the information about the task of the
// interview (`Q-TASK-HEADER-INFO`) and its actions (`Q-TASK-HEADER-ACTIONS`). Each value of the
// information has its own share of the width and is cut on its own, so a long value never pushes
// the actions away. The actions stand in the same place for every kind of task.
export function TaskHeader({ userTask, actions, claim }: TaskHeaderProps) {
  const texts = useTexts();
  const { language } = useLanguage();
  const currentUser = useCurrentUser();
  const isHeldByTheUser = userTask.assignee?.id === currentUser.id;
  const values = taskHeaderInformation.map((valueOf) => valueOf(userTask, language) ?? '');

  return (
    <Box role="toolbar" aria-label={texts('taskHeader.title')} sx={{ display: 'flex', alignItems: 'center', gap: 1, flex: 1, minWidth: 0 }}>
      <Box data-task-information sx={{ display: 'flex', gap: 2, flex: 1, minWidth: 0 }}>
        {values.map((value, index) => (
          <Box key={index} sx={{ flex: '1 1 0', minWidth: 0 }}>
            <CellText text={value} />
          </Box>
        ))}
      </Box>
      <NoteField userTask={userTask} writeNote={(text) => actions.writeNote([userTask], text)} />
      {isHeldByTheUser ? (
        <HeaderAction label={texts('taskHeader.giveBack')} icon={<AssignmentReturnIcon />} isDisabled={!mayActOn(userTask, 'giveBack')} onClick={() => actions.giveBack(userTask)} />
      ) : (
        <HeaderAction label={texts('tools.claim')} icon={<AssignmentIndIcon />} isDisabled={!mayActOn(userTask, 'claim')} onClick={() => claim([userTask])} />
      )}
      <HeaderActionWithDetails
        label={texts('tools.proposeTo')}
        icon={<PersonAddIcon />}
        isDisabled={!mayActOn(userTask, 'propose')}
        details={(close) => (
          <ProposeDetails
            propose={(person) => {
              close();
              actions.propose([userTask], person);
            }}
          />
        )}
      />
      <HeaderActionWithDetails
        label={texts('tools.followUp')}
        icon={<EventIcon />}
        isDisabled={!mayActOn(userTask, 'followUp')}
        details={(close) => (
          <FollowUpDetails
            setFollowUp={(timestamp) => {
              close();
              actions.setFollowUp([userTask], timestamp);
            }}
          />
        )}
      />
      <HeaderAction
        label={texts('tools.markAsUnread')}
        icon={<MarkEmailUnreadIcon />}
        isDisabled={!mayActOn(userTask, 'markAsRead')}
        onClick={() => actions.markAsRead([userTask], false)}
      />
    </Box>
  );
}
