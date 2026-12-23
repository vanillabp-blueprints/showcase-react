// The start page of the dev shell: the choice of the workflow module, a way to each part, each
// extension point, each page of `devShellPages` and the page of the columns.
import type { ComponentType, MouseEvent } from 'react';
import { Alert, FormControl, InputLabel, Link, List, ListItem, MenuItem, Select, Typography } from '@mui/material';
import { extensionPointsOf, textOf, titleOfThePage, type DevShell, type DevShellState, type ExtensionPoint } from './generated/shared';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ReactDevShell = DevShell<ComponentType<any>>;

interface StartPageProps {
  shell: ReactDevShell;
  state: DevShellState;
}

function LinkInTheShell({ shell, path, children, testId }: { shell: ReactDevShell; path: string; children: string; testId?: string }) {
  const go = (event: MouseEvent) => {
    event.preventDefault();
    shell.navigate(path);
  };
  return (
    <Link href={path} onClick={go} data-testid={testId}>
      {children}
    </Link>
  );
}

function ChoiceOfTheModule({ shell, state }: StartPageProps) {
  const modules = state.startPage?.modules;
  if (modules === undefined) {
    return null;
  }
  if (modules.length === 0) {
    return (
      <Alert severity="info" data-testid="no-module-seen">
        {textOf('noModuleSeen', state.language)}
      </Alert>
    );
  }
  return (
    <FormControl size="small" sx={{ minWidth: 240, marginBottom: 2 }} data-testid="module-choice">
      <InputLabel id="dev-shell-module-label">{textOf('workflowModule', state.language)}</InputLabel>
      {/* The choice is empty while the chosen module is not one the user sees. */}
      <Select
        labelId="dev-shell-module-label"
        label={textOf('workflowModule', state.language)}
        value={modules.some((module) => module.id === state.chosenModuleId) ? state.chosenModuleId : ''}
        onChange={(event) => shell.chooseModule(event.target.value)}
      >
        {modules.map((module) => (
          <MenuItem key={module.id} value={module.id}>
            {module.id}
          </MenuItem>
        ))}
      </Select>
    </FormControl>
  );
}

function WayToThePart({ shell, state, name }: StartPageProps & { name: string }) {
  const way = state.startPage?.waysToTheParts[name];
  if (way?.kind === 'page') {
    return <LinkInTheShell shell={shell} path={way.path}>{name}</LinkInTheShell>;
  }
  const where = way?.kind === 'header' ? textOf('partInTheHeader', state.language) : textOf('partNotShown', state.language);
  return <span>{way ? `${name}: ${where}` : name}</span>;
}

function WayToTheExtensionPoint({ shell, state, point }: StartPageProps & { point: ExtensionPoint }) {
  const path = point === 'userTaskPage' ? state.startPage?.newestUserTaskPath : point === 'workflowPage' ? state.startPage?.newestWorkflowPath : undefined;
  return path ? <LinkInTheShell shell={shell} path={path}>{textOf(point, state.language)}</LinkInTheShell> : <span>{textOf(point, state.language)}</span>;
}

export function StartPage({ shell, state }: StartPageProps) {
  const language = state.language;
  const devShellPages = shell.options.devShellPages ?? [];
  return (
    <div>
      {state.chosenUserId === undefined ? <Alert severity="info">{textOf('chooseAUser', language)}</Alert> : <ChoiceOfTheModule shell={shell} state={state} />}
      <Typography variant="h6" component="h2">
        {textOf('partsOfTheModule', language)}
      </Typography>
      <List data-testid="parts-of-the-module">
        {Object.keys(shell.options.componentsByName).map((name) => (
          <ListItem key={name} data-part={name}>
            <WayToThePart shell={shell} state={state} name={name} />
          </ListItem>
        ))}
      </List>
      <Typography variant="h6" component="h2">
        {textOf('extensionPoints', language)}
      </Typography>
      <List data-testid="extension-points">
        {extensionPointsOf(shell.options).map((point) => (
          <ListItem key={point} data-extension-point={point}>
            <WayToTheExtensionPoint shell={shell} state={state} point={point} />
          </ListItem>
        ))}
      </List>
      {devShellPages.length > 0 && (
        <>
          <Typography variant="h6" component="h2">
            {textOf('pagesOfTheDevShell', language)}
          </Typography>
          <List data-testid="dev-shell-pages">
            {devShellPages.map((page) => (
              <ListItem key={page.id}>
                <LinkInTheShell shell={shell} path={`/dev-shell-pages/${page.id}`}>
                  {titleOfThePage(page, language)}
                </LinkInTheShell>
              </ListItem>
            ))}
          </List>
        </>
      )}
      <LinkInTheShell shell={shell} path="/columns" testId="link-to-the-columns">
        {textOf('columnsOfTheLists', language)}
      </LinkInTheShell>
    </div>
  );
}
