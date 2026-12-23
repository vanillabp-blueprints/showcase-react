import { Box } from '@mui/material';
import type { Workflow } from '../api/generated/official-gui-api';
import { useLanguage, useTexts } from '../i18n/i18n';
import { CellText } from '../lists/cells/CellText';
import { caseHeaderInformation } from './caseHeaderInformation';
import { NoteField } from './NoteField';

interface WorkflowHeaderProps {
  workflow: Workflow;
  writeNote: (text: string) => void;
}

// The part of the application header while a case is open: the information about the case of the
// interview (`Q-WORKFLOW-HEADER-INFO`) and its actions (`Q-WORKFLOW-HEADER-ACTIONS`), which is the
// note only. There are no actions on tasks here. Each value of the information has its own share of
// the width, so the note stands in the same place for every kind of case.
export function WorkflowHeader({ workflow, writeNote }: WorkflowHeaderProps) {
  const texts = useTexts();
  const { language } = useLanguage();
  const values = caseHeaderInformation.map((valueOf) => valueOf(workflow, language) ?? '');

  return (
    <Box role="toolbar" aria-label={texts('caseHeader.title')} sx={{ display: 'flex', alignItems: 'center', gap: 1, flex: 1, minWidth: 0 }}>
      <Box data-case-information sx={{ display: 'flex', gap: 2, flex: 1, minWidth: 0 }}>
        {values.map((value, index) => (
          <Box key={index} sx={{ flex: '1 1 0', minWidth: 0 }}>
            <CellText text={value} />
          </Box>
        ))}
      </Box>
      {/* The cockpit refuses to change the note of an ended case. */}
      <NoteField note={workflow.note} isDisabled={workflow.endedAt !== undefined} writeNote={writeNote} />
    </Box>
  );
}
