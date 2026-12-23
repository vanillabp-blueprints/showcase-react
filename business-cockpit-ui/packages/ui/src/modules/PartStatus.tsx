import { Alert, Box, Button, CircularProgress } from '@mui/material';
import { ALREADY_DEFINED, BAD_MANIFEST, CREATE_FAILED, LOAD_FAILED, NOT_DEFINED_IN_TIME, WRONG_ELEMENT_NAME, type PartState } from '@acme/bc-module-host';
import { elementPrefix } from '@acme/bc-module-kit';
import { useTexts, type TextKey } from '../i18n/i18n';

type FailedState = Extract<PartState, { status: 'failed' }>;

/** What went wrong with a part, as much as a note to the user needs. */
export type ProblemOfAPart = Pick<FailedState, 'problem' | 'moduleId' | 'element' | 'entry'>;

/** The note to the user about a part that cannot be shown, on a page or in a dialog. */
export function noteOf(state: ProblemOfAPart, texts: ReturnType<typeof useTexts>) {
  const values = { module: state.moduleId, element: state.element ?? '', entry: state.entry, prefix: elementPrefix(state.moduleId) };
  const keyOfTheProblem: Record<string, TextKey> = {
    [LOAD_FAILED]: 'parts.loadFailed',
    [BAD_MANIFEST]: 'parts.badManifest',
    [WRONG_ELEMENT_NAME]: 'parts.wrongName',
    [NOT_DEFINED_IN_TIME]: 'parts.notDefinedInTime',
    [ALREADY_DEFINED]: 'parts.updated',
    [CREATE_FAILED]: 'parts.createFailed',
  };
  return texts(keyOfTheProblem[state.problem] ?? 'parts.loadFailed', values);
}

// What a place of a module part shows while its part is not there: a spinner while the data entry
// or the visual entry loads, and a note when a step failed. A failed load may be tried again once;
// when it fails again, only a reload of the page is offered. A new build of the module also needs
// a reload. Every other failure is a fault of the module, which trying again does not fix.
export function PartStatus({ state, notMine, retry, testId, size = 'large' }: {
  state: PartState;
  /** What the place says when the module has no part here; nothing when undefined. */
  notMine?: string;
  retry: () => void;
  testId: string;
  size?: 'large' | 'small';
}) {
  const texts = useTexts();
  if (state.status === 'shown' || (state.status === 'notMine' && notMine === undefined)) {
    return null;
  }
  if (state.status === 'loading') {
    const label = texts(state.step === 'ask' ? 'parts.asking' : 'parts.loading');
    return (
      <Box data-testid={testId} sx={{ display: 'flex', justifyContent: 'center', padding: size === 'large' ? 2 : 0 }}>
        <CircularProgress size={size === 'large' ? 40 : 20} color="inherit" aria-label={label} />
      </Box>
    );
  }
  if (state.status === 'notMine') {
    return (
      <Alert data-testid={testId} severity="info" sx={{ marginTop: 2 }}>
        {notMine}
      </Alert>
    );
  }
  const mayTryAgain = state.problem === LOAD_FAILED && state.failures < 2;
  const needsAReload = state.problem === ALREADY_DEFINED || (state.problem === LOAD_FAILED && !mayTryAgain);
  const action = mayTryAgain ? (
    <Button color="inherit" size="small" onClick={retry}>
      {texts('parts.tryAgain')}
    </Button>
  ) : needsAReload ? (
    <Button color="inherit" size="small" onClick={() => window.location.reload()}>
      {texts('parts.reloadPage')}
    </Button>
  ) : undefined;
  return (
    <Alert data-testid={testId} severity="error" action={action} sx={size === 'large' ? { marginTop: 2 } : { paddingY: 0 }}>
      {noteOf(state, texts)}
    </Alert>
  );
}
