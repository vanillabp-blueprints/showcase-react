// The dev shell in React with MUI: a bar with the dev shell's own controls, the header with the
// buttons of the module, and the page of the address.
import { useMemo, useSyncExternalStore, type ComponentType } from 'react';
import { Alert, AppBar, Box, CircularProgress, CssBaseline, Dialog, DialogContent, Link, List, ListItem, Snackbar, ThemeProvider, Toolbar, Typography } from '@mui/material';
import { textOf, type DevShell, type DevShellState, type PageOfAnEntry } from './generated/shared';
import { ChoiceOfLanguage, ChoiceOfUser, EntryPicker } from './DevShellControls';
import { PartBox } from './PartBox';
import { devShellTheme } from './theme';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ReactDevShell = DevShell<ComponentType<any>>;

export function DevShellApp({ shell }: { shell: ReactDevShell }) {
  const state = useSyncExternalStore(shell.subscribe, shell.getState);
  return (
    <ThemeProvider theme={devShellTheme}>
      <CssBaseline />
      <AppBar position="static" color="default" data-testid="dev-shell-bar">
        <Toolbar sx={{ gap: 2, flexWrap: 'wrap' }}>
          <Link href="/" onClick={(event) => { event.preventDefault(); shell.navigate('/'); }} data-testid="dev-shell-start">
            {textOf('startPage', state.language)}
          </Link>
          <EntryPicker shell={shell} state={state} />
          <ChoiceOfUser shell={shell} state={state} />
          <ChoiceOfLanguage shell={shell} state={state} />
        </Toolbar>
      </AppBar>
      <HeaderOfTheCockpit shell={shell} state={state} />
      <Box component="main" data-testid="dev-shell-page" data-page={state.route.page}>
        {state.route.page === 'start' && <StartPage shell={shell} state={state} />}
        {(state.route.page === 'userTask' || state.route.page === 'workflow') && <PageOfAnEntryView shell={shell} state={state} page={state.page} />}
      </Box>
      <Toasts shell={shell} state={state} />
      <DialogOfAPart shell={shell} state={state} />
    </ThemeProvider>
  );
}

function HeaderOfTheCockpit({ shell, state }: { shell: ReactDevShell; state: DevShellState }) {
  const properties = useMemo(
    () => ({ workflowModule: state.workflowModule, currentUser: state.currentUser, language: state.language }),
    [state.workflowModule, state.currentUser, state.language],
  );
  const place = useMemo(() => ({ area: 'header' }), []);
  return (
    <Box component="header" data-testid="cockpit-header" sx={{ display: 'flex', gap: 1, p: 1 }}>
      {state.headerButtons.map((button) => (
        <PartBox key={button.element} shell={shell} name={button.element} properties={properties} place={place} />
      ))}
    </Box>
  );
}

function StartPage({ shell, state }: { shell: ReactDevShell; state: DevShellState }) {
  return (
    <Box sx={{ p: 2 }}>
      {state.chosenUserId === undefined && <Alert severity="info">{textOf('chooseAUser', state.language)}</Alert>}
      <Typography variant="h6" component="h2">
        {textOf('partsOfTheModule', state.language)}
      </Typography>
      <List data-testid="parts-of-the-module">
        {Object.keys(shell.options.componentsByName).map((name) => (
          <ListItem key={name}>{name}</ListItem>
        ))}
      </List>
    </Box>
  );
}

function PageOfAnEntryView({ shell, state, page }: { shell: ReactDevShell; state: DevShellState; page?: PageOfAnEntry }) {
  const areas = page?.status === 'ready' && page.parts.form === 'laid-out' ? Object.keys(page.parts.areas) : ['all'];
  const messages = useMemo(() => shell.messagesOfAPage(areas), [shell, page]);
  const data = useMemo(
    () => (page?.status === 'ready' ? (page.kind === 'userTask' ? { userTask: page.userTask } : { workflow: page.workflow }) : {}),
    [page],
  );
  const propertiesOf = useMemo(() => {
    const cache = new Map<string, object>();
    return (area: string) => {
      if (!cache.has(area)) cache.set(area, { ...data, area, language: state.language, currentUser: state.currentUser });
      return cache.get(area)!;
    };
  }, [data, state.language, state.currentUser]);
  const placeOf = useMemo(() => {
    const cache = new Map<string, { area: string; messages: typeof messages }>();
    return (area: string) => {
      if (!cache.has(area)) cache.set(area, { area, messages });
      return cache.get(area)!;
    };
  }, [messages]);

  if (!page || page.status === 'loading') {
    return <CircularProgress aria-label="loading" />;
  }
  if (page.status === 'no-user') {
    return <Alert severity="info">{textOf('chooseAUser', state.language)}</Alert>;
  }
  if (page.status === 'missing') {
    return <Alert severity="warning">{textOf('notFound', state.language)}</Alert>;
  }
  if (page.problems.length > 0) {
    return (
      <>
        {page.problems.map((problem) => (
          <Alert key={problem} severity="error" data-testid="dev-shell-note">
            {problem}
          </Alert>
        ))}
      </>
    );
  }
  if (page.parts.form === 'none') {
    return <Alert severity="info">{textOf('notTheModules', state.language)}</Alert>;
  }
  if (page.parts.form === 'all-in-one') {
    return <PartBox shell={shell} name={page.parts.name} properties={propertiesOf('all')} place={placeOf('all')} />;
  }
  const { body, information, actions } = page.parts.areas;
  return (
    <Box sx={{ display: 'flex', gap: 2 }} data-layout="laid-out">
      <Box sx={{ flex: 1, overflow: 'auto' }}>{body && <PartBox shell={shell} name={body} properties={propertiesOf('body')} place={placeOf('body')} />}</Box>
      <Box component="aside" sx={{ width: 320, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
        <div>{information && <PartBox shell={shell} name={information} properties={propertiesOf('information')} place={placeOf('information')} />}</div>
        <div>{actions && <PartBox shell={shell} name={actions} properties={propertiesOf('actions')} place={placeOf('actions')} />}</div>
      </Box>
    </Box>
  );
}

function Toasts({ shell, state }: { shell: ReactDevShell; state: DevShellState }) {
  return (
    <>
      {state.toasts.map((toast, index) => (
        <Snackbar key={toast.id} open anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }} sx={{ mb: index * 8 }}>
          <Alert severity={toast.level} variant="filled" onClose={() => shell.dismissToast(toast.id)} data-testid="dev-shell-toast" data-level={toast.level} data-sticky={toast.sticky}>
            {toast.text}
          </Alert>
        </Snackbar>
      ))}
    </>
  );
}

function DialogOfAPart({ shell, state }: { shell: ReactDevShell; state: DevShellState }) {
  const dialog = state.dialog;
  const properties = useMemo(() => ({ data: dialog?.data, language: state.language, currentUser: state.currentUser }), [dialog, state.language, state.currentUser]);
  const place = useMemo(() => ({ area: 'dialog', dialogId: dialog?.id }), [dialog]);
  return (
    <Dialog open={dialog !== undefined} onClose={shell.dismissDialog} data-testid="dev-shell-dialog">
      <DialogContent>{dialog && <PartBox shell={shell} name={dialog.name} properties={properties} place={place} />}</DialogContent>
    </Dialog>
  );
}
