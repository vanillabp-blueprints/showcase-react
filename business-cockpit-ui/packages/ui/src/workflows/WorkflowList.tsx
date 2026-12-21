import EditNoteIcon from '@mui/icons-material/EditNote';
import { useMemo, type ReactNode } from 'react';
import { WORKFLOW_LIST } from '@acme/bc-module-kit';
import { OfficialWorkflowlistApi } from '../api/clients';
import type { Workflow, WorkflowRetrieveMode } from '../api/generated/official-gui-api';
import { textInLanguage, useLanguage, useTexts } from '../i18n/i18n';
import { CellText } from '../lists/cells/CellText';
import { DateCell } from '../lists/cells/DateCell';
import { NoteCell } from '../lists/cells/NoteCell';
import { fixedCaseColumns, type FixedCaseColumnName } from '../lists/fixedColumns';
import type { ListKind, PrimaryFilters, RowsOfTheList } from '../lists/listKind';
import { ListToolbar, ToolWithDetails } from '../lists/ListToolbar';
import { NoteEditor } from '../lists/NoteEditor';
import { RowList } from '../lists/RowList';
import { stateOf } from '../lists/rowLook';
import { CaseTitleLink } from './CaseTitleLink';

const workflowlist = new OfficialWorkflowlistApi();

// The primary filters of the interview (`Q-WORKFLOW-FILTERS`), in their order. Every count shows at
// once; none is asked on mouse-over.
export const casePrimaryFilters: PrimaryFilters<WorkflowRetrieveMode> = {
  offered: ['InProgress', 'Done'],
  default: 'InProgress',
  labelOf: {
    InProgress: 'primaryFilters.inProgress',
    Done: 'primaryFilters.done',
  },
  title: 'primaryFilters.titleOfCases',
};

// The cockpit refuses to change the note of an ended case. So a note is written only for open cases.
const isOpen = (workflow: Workflow) => !workflow.endedAt;

export interface CaseActions {
  writeNote: (workflows: Workflow[], text: string) => void;
}

// The actions on the cases of the list, the bulk actions of the interview (`Q-BULK-ACTIONS`): notes
// only. One case goes out in the form for one case, several in the list form. The rows show the
// effect as soon as the server accepted it.
function useActionsOnCases(rows: RowsOfTheList<Workflow>, tellTheUser: (text: string) => void): { actions: CaseActions } {
  const texts = useTexts();
  const actions = useMemo(
    () => ({
      // An empty text clears the note.
      writeNote: async (workflows: Workflow[], text: string) => {
        const ids = workflows.filter(isOpen).map(({ id }) => id);
        if (ids.length === 0) {
          return;
        }
        try {
          await (ids.length === 1
            ? workflowlist.setWorkflowNote({ workflowId: ids[0], noteRequest: { text } })
            : workflowlist.setWorkflowsNote({ workflowsNoteRequest: { workflowIds: ids, text } }));
          rows.changeRows(ids, (workflow) => ({ ...workflow, note: text || undefined }));
        } catch (error) {
          console.warn('A note on cases was refused.', error);
          tellTheUser(texts('actions.failed'));
        }
      },
    }),
    [rows, tellTheUser, texts],
  );
  return { actions };
}

function CaseCell({ column, row: workflow, actions }: { column: FixedCaseColumnName; row: Workflow; actions: CaseActions }) {
  const { language } = useLanguage();
  const title = textInLanguage(workflow.title, language) ?? workflow.id;
  switch (column) {
    case 'id':
      return null;
    case 'businessId':
      return <CellText text={workflow.businessId ?? ''} />;
    case 'title':
      return (
        <CellText text={title}>
          <CaseTitleLink workflowId={workflow.id} title={title} state={stateOf(workflow)} />
        </CellText>
      );
    case 'notes':
      return <NoteCell note={workflow.note} rowTitle={title} mayWrite={isOpen(workflow)} writeNote={(text) => actions.writeNote([workflow], text)} />;
    case 'created':
      return <DateCell value={workflow.createdAt} />;
    case 'ended':
      return <DateCell value={workflow.endedAt} />;
  }
}

// The tools of the case list: a note for all selected cases. It is disabled while no selected case
// is open. The tools of the search come after it.
function ToolsOfTheCaseList({ selectedRows, actions, searchTools }: { selectedRows: Workflow[]; actions: CaseActions; searchTools: ReactNode }) {
  const texts = useTexts();
  return (
    <ListToolbar>
      <ToolWithDetails
        label={texts('tools.note')}
        icon={<EditNoteIcon />}
        isDisabled={!selectedRows.some(isOpen)}
        details={(close) => (
          <NoteEditor
            note=""
            save={(text) => {
              close();
              actions.writeNote(selectedRows, text);
            }}
          />
        )}
      />
      {searchTools}
    </ListToolbar>
  );
}

// The updates of cases come with the live updates of the lists. Until then a case row changes only
// by the user's own actions.
const listenToChangedCases = () => () => {};

// The kind case of the one list component. It names the endpoints below `/workflow`, the fixed
// columns and primary filters of the case list, and its actions. A case has no read marker.
const caseKind: ListKind<Workflow, WorkflowRetrieveMode, FixedCaseColumnName, CaseActions> = {
  settings: 'cases',
  name: 'lists.cases',
  primaryFilters: casePrimaryFilters,
  fixedColumns: fixedCaseColumns,
  moduleListEntry: WORKFLOW_LIST,
  selectLabel: 'columns.selectCase',
  askForAPage: (workflowsRequest, initialTimestamp) =>
    workflowlist.getWorkflows({ workflowsRequest, ...(initialTimestamp !== undefined && { initialTimestamp }) }).then((answer) => ({
      rows: answer.workflows,
      totalElements: answer.page.totalElements,
      serverTimestamp: answer.serverTimestamp,
    })),
  count: (filters) => workflowlist.countWorkflows({ workflowCountsRequest: { filters } }).then((answer) => answer.counts),
  suggest: (query, searchQueries, startedAt) =>
    workflowlist
      .getKwicResults({ query, initialTimestamp: startedAt, kwicRequest: { searchQueries } })
      .then((answer) => answer.result.map(({ item }) => item)),
  isUnread: () => false,
  readOne: (workflowId) => workflowlist.getWorkflow({ workflowId }),
  listenToChanges: listenToChangedCases,
  useActions: useActionsOnCases,
  Cell: CaseCell,
  Tools: ToolsOfTheCaseList,
};

// The case list: one row per case the backend gives the user, with the fixed columns of the
// interview. It is the list of the task lists, given the kind case.
export function WorkflowList() {
  return <RowList kind={caseKind} />;
}
