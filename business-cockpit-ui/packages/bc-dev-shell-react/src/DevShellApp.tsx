// The dev shell in React with MUI: a bar with the dev shell's own controls, the header with the
// buttons of the module, and the page of the address.
import { useMemo, useSyncExternalStore, type ComponentType } from 'react';
import { Alert, AppBar, CircularProgress, CssBaseline, Dialog, DialogContent, Link, Snackbar, ThemeProvider, Toolbar } from '@mui/material';
import { textOf, translated, type DevShell, type DevShellState, type PageOfAnEntry } from './generated/shared';
import { ColumnsPage } from './ColumnsPage';
import { StartPage } from './StartPage';
import { ChoiceOfLanguage, ChoiceOfUser, EntryPicker } from './DevShellControls';
import { PartBox } from './PartBox';
import { devShellTheme } from './theme';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ReactDevShell = DevShell<ComponentType<any>>;

export function DevShellApp({ shell }: { shell: ReactDevShell }) {
  const state = useSyncExternalStore(shell.subscribe, shell.getState);
  if (state.stopNote) {
    return (
      <ThemeProvider theme={devShellTheme}>
        <CssBaseline />
        <Alert severity="error" data-testid="dev-shell-stopped">
          {state.stopNote}
        </Alert>
      </ThemeProvider>
    );
  }
  return (
    <ThemeProvider theme={devShellTheme}>
      <CssBaseline />
      <div className="bc-dev-shell-frame">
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
        <div className="bc-dev-shell-content">
          <main className="bc-dev-shell-page" data-testid="dev-shell-page" data-page={state.route.page}>
            {state.route.page === 'start' && <StartPage shell={shell} state={state} />}
            {(state.route.page === 'userTask' || state.route.page === 'workflow') && <PageOfAnEntryView shell={shell} state={state} page={state.page} />}
            {state.route.page === 'columns' && <ColumnsPage state={state} />}
            {state.route.page === 'devShellPage' && <DevShellPageView shell={shell} state={state} pageId={state.route.pageId} />}
          </main>
        </div>
      </div>
      <Toasts shell={shell} state={state} />
      <DialogOfAPart shell={shell} state={state} />
    </ThemeProvider>
  );
}

// The application header of the cockpit, with the title of the open task or case and the buttons
// of the module, in the same boxes as the cockpit's.
function HeaderOfTheCockpit({ shell, state }: { shell: ReactDevShell; state: DevShellState }) {
  const properties = useMemo(
    () => ({ workflowModule: state.workflowModule, currentUser: state.currentUser, language: state.language }),
    [state.workflowModule, state.currentUser, state.language],
  );
  const place = useMemo(() => ({ area: 'all' }), []);
  return (
    <header className="bc-dev-shell-app-header" data-testid="cockpit-header">
      <div className="bc-dev-shell-toolbar">
        <span className="bc-dev-shell-title">{shell.options.workflowModuleId}</span>
        <div className="bc-dev-shell-page-header-place" data-testid="page-header-place">
          {titleOfThePage(state)}
        </div>
        <div className="bc-dev-shell-header-parts">
          {state.headerButtons.map((button) => (
            <PartBox key={button.element} shell={shell} name={button.element} properties={properties} place={place} />
          ))}
        </div>
        <span>{state.currentUser?.displayShort ?? state.currentUser?.id}</span>
      </div>
    </header>
  );
}

// A page of `devShellPages`, drawn by the dev shell itself and not in a shadow root: it is a tool
// of the developer. It gets the user chosen and the language.
function DevShellPageView({ shell, state, pageId }: { shell: ReactDevShell; state: DevShellState; pageId: string }) {
  const page = shell.options.devShellPages?.find(({ id }) => id === pageId);
  if (!page) {
    return <Alert severity="warning">{textOf('notFound', state.language)}</Alert>;
  }
  const Component = page.component;
  return <Component currentUser={state.currentUser} language={state.language} />;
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
  const partsByArea = page.parts.form === 'all-in-one' ? { all: page.parts.name } : page.parts.areas;
  return (
    <div className="bc-dev-shell-areas" data-testid="dev-shell-areas">
      {Object.entries(partsByArea).map(([area, name]) => name && <PartBox key={area} shell={shell} name={name} properties={propertiesOf(area)} place={placeOf(area)} />)}
    </div>
  );
}

function titleOfThePage(state: DevShellState): string {
  const page = state.page;
  if (page?.status !== 'ready') return '';
  return translated(page.kind === 'userTask' ? page.userTask.title : page.workflow.title, state.language);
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
