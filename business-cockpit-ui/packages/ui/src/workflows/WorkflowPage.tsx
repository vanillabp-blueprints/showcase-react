import { Alert, Box, Button, CircularProgress, Typography } from '@mui/material';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useParams } from 'react-router';
import { WORKFLOW_PAGE, type BcPageParts } from '@acme/bc-module-kit';
import { GuiApiError } from '../api/client';
import { OfficialWorkflowlistApi } from '../api/clients';
import type { Workflow } from '../api/generated/official-gui-api';
import { usePageHeaderPlace } from '../header/pageHeaderPlace';
import { useHeaderInTheLookOf } from '../header/stateOfTheOpenPage';
import { WorkflowHeader } from '../header/WorkflowHeader';
import { textInLanguage, useLanguage, useTexts } from '../i18n/i18n';
import { stateOf } from '../lists/rowLook';
import { visuallyHidden } from '../lists/visuallyHidden';
import { ModulePart } from '../modules/ModulePart';
import { useModuleHost } from '../modules/moduleHost';
import { useCurrentUser } from '../shell/currentUser';
import { ActionToast } from '../tasks/ActionToast';
import { frameOfThePageAreas, pageThatFillsTheRoom } from '../tasks/TaskFrame';
import { ChangeByOthersToast } from '../updates/ChangeByOthersToast';
import { otherUserWhoChanged, shortNameOf } from '../updates/changeByOthers';
import { listenToWorkflowUpdates } from '../updates/updateStream';
import { useDocumentTitle } from '../useDocumentTitle';

const workflowlist = new OfficialWorkflowlistApi();
const notFound = 404;

// The page is drawn for the case as it was loaded. A note in the header changes the case, but must
// not draw the page again, which would lose what the user entered in it. The parts get the changed
// case as their property instead.
type LoadOfTheCase =
  | { state: 'loading' }
  | { state: 'notFound' }
  | { state: 'failed' }
  | { state: 'loaded'; workflow: Workflow; workflowAsLoaded: Workflow };

// Loads the case. A failed load can be tried again. A case that does not exist, or that the user
// may not see, answers 404; that is no fault of the cockpit, and trying again would not help.
function useCase(workflowId: string | undefined) {
  const [load, setLoad] = useState<LoadOfTheCase>({ state: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (workflowId === undefined) return;
    let isLeft = false;
    setLoad({ state: 'loading' });
    workflowlist.getWorkflow({ workflowId }).then(
      (workflow) => {
        if (!isLeft) setLoad({ state: 'loaded', workflow, workflowAsLoaded: workflow });
      },
      (error: unknown) => {
        if (isLeft) return;
        if (error instanceof GuiApiError && error.status === notFound) {
          setLoad({ state: 'notFound' });
          return;
        }
        console.error(`The case ${workflowId} could not be loaded.`, error);
        setLoad({ state: 'failed' });
      },
    );
    return () => {
      isLeft = true;
    };
  }, [workflowId, attempt]);

  const change = useCallback((changeOfTheCase: (workflow: Workflow) => Workflow) => {
    setLoad((before) => (before.state === 'loaded' ? { ...before, workflow: changeOfTheCase(before.workflow) } : before));
  }, []);
  const tryAgain = useCallback(() => setAttempt((before) => before + 1), []);
  return { load, change, tryAgain };
}

// The persons the page has of a case, for the name in the toast about a change by others.
const personsOf = (workflow: Workflow | undefined) => [workflow?.initiator, ...(workflow?.accessibleToUsers ?? [])];

// An update event of the open case: the page reads the case again, and the parts get the new case.
// When another user made the change, the user hears of it at once (`tellAboutAChangeBy`), with the
// short name of that user from the persons of the case, before or after reading it again.
function useChangesOfTheCase(workflowId: string | undefined, load: LoadOfTheCase, change: (changeOfTheCase: (workflow: Workflow) => Workflow) => void, tellAboutAChangeBy: (name: string) => void) {
  const currentUser = useCurrentUser();
  // The case as the page shows it when an event comes. A ref, so a new state of the case does not
  // start a new subscription, which would lose the answer to an event in between.
  const caseBefore = useRef<Workflow>(undefined);
  caseBefore.current = load.state === 'loaded' ? load.workflow : undefined;
  useEffect(() => {
    if (workflowId === undefined) return;
    // An answer that comes after the user left the case changes nothing.
    let isLeft = false;
    const stopListening = listenToWorkflowUpdates(({ event }) => {
      if (event.type === 'RELOAD' || event.id !== workflowId) return;
      const otherUser = otherUserWhoChanged(event, currentUser.id);
      const personsBefore = personsOf(caseBefore.current);
      const tellTheUser = (caseAfter?: Workflow) => otherUser && tellAboutAChangeBy(shortNameOf(otherUser, [...personsBefore, ...personsOf(caseAfter)]));
      workflowlist.getWorkflow({ workflowId }).then(
        (workflow) => {
          if (isLeft) return;
          change(() => workflow);
          tellTheUser(workflow);
        },
        (error: unknown) => {
          if (isLeft) return;
          console.error(`The case ${workflowId} could not be read again after an update.`, error);
          tellTheUser();
        },
      );
    });
    return () => {
      isLeft = true;
      stopListening();
    };
  }, [workflowId, change, currentUser.id, tellAboutAChangeBy]);
}

// Writes the note of the open case and shows it, once the server accepted it. An empty text clears
// the note.
function useNoteOfTheCase(workflow: Workflow | undefined, change: (changeOfTheCase: (workflow: Workflow) => Workflow) => void, tellTheUser: (text: string) => void) {
  const texts = useTexts();
  return useCallback(
    async (text: string) => {
      if (!workflow) return;
      try {
        await workflowlist.setWorkflowNote({ workflowId: workflow.id, noteRequest: { text } });
        change((before) => ({ ...before, note: text || undefined }));
      } catch (error) {
        console.warn(`The note of the case ${workflow.id} was refused.`, error);
        tellTheUser(texts('actions.failed'));
      }
    },
    [workflow, change, tellTheUser, texts],
  );
}

// The page of one case. It opens inside the application, in the same tab, and has no red button
// back to the list. It loads the case and lets the module host draw the page of the case's module,
// in one web component or in the areas of the interview (`Q-WORKFLOW-PAGE-AREAS`). The parts get the
// case with `getUserTasks`, so they can show the tasks of the case. The actions on the case sit in
// the application header; the page has no header or footer of its own. When the case changes, the
// page reads it again and the parts get the new case, without drawing them again.
export function WorkflowPage() {
  const texts = useTexts();
  const moduleHost = useModuleHost();
  const headerPlace = usePageHeaderPlace();
  const { workflowId } = useParams();
  const { load, change, tryAgain } = useCase(workflowId);
  const [toast, setToast] = useState<string>();
  const closeToast = useCallback(() => setToast(undefined), []);
  const workflow = load.state === 'loaded' ? load.workflow : undefined;
  const workflowAsLoaded = load.state === 'loaded' ? load.workflowAsLoaded : undefined;
  const { language } = useLanguage();
  // The tab shows the word until the data has loaded, and keeps it when the data does not load.
  useDocumentTitle((workflow && textInLanguage(workflow.title, language)) || texts('screens.case'));
  const writeNote = useNoteOfTheCase(workflow, change, setToast);
  const [changeByOthers, setChangeByOthers] = useState<string>();
  const closeChangeByOthers = useCallback(() => setChangeByOthers(undefined), []);
  const tellAboutAChangeBy = useCallback((name: string) => setChangeByOthers(texts('case.changedByOthers', { name })), [texts]);
  useChangesOfTheCase(workflowId, load, change, tellAboutAChangeBy);
  useHeaderInTheLookOf(workflow && stateOf(workflow));
  const args = useMemo(() => [workflowAsLoaded], [workflowAsLoaded]);
  const properties = useMemo(() => ({ workflow }), [workflow]);
  const partsOf = useCallback(
    (answer: unknown) => {
      const page = answer as BcPageParts;
      return [{ entry: page.entry, areas: moduleHost.pickAreas(page.element) }];
    },
    [moduleHost],
  );

  return (
    <Box component="main" sx={pageThatFillsTheRoom}>
      <Typography variant="h5" component="h1" sx={visuallyHidden}>
        {texts('screens.case')}
      </Typography>
      {load.state === 'loading' && <CircularProgress aria-label={texts('case.loading')} />}
      {load.state === 'notFound' && <Alert severity="info">{texts('case.notFound')}</Alert>}
      {load.state === 'failed' && (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={tryAgain}>
              {texts('parts.tryAgain')}
            </Button>
          }
        >
          {texts('case.notLoaded')}
        </Alert>
      )}
      {workflow && headerPlace && createPortal(<WorkflowHeader workflow={workflow} writeNote={writeNote} />, headerPlace)}
      {/* A case always shows the cockpit's own page, whatever the type of its address says. */}
      {workflowAsLoaded && (
        <ModulePart
          moduleId={workflowAsLoaded.workflowModuleId}
          dataEntry={WORKFLOW_PAGE}
          args={args}
          properties={properties}
          partsOf={partsOf}
          label={texts('screens.casePage')}
          testId="workflow-page"
          sx={frameOfThePageAreas}
          notMine={texts('screens.casePageNotMine', { module: workflowAsLoaded.workflowModuleId })}
        />
      )}
      <ActionToast message={toast} close={closeToast} />
      <ChangeByOthersToast message={changeByOthers} close={closeChangeByOthers} />
    </Box>
  );
}
