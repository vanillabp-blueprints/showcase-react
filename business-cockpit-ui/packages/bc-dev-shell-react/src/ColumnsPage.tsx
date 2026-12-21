// The page `/columns`: the columns the module returns for the first block of user tasks and of
// cases, one table each. Nothing else draws them in the dev shell, so a wrong `path` shows here
// as a marked empty cell and not first in the cockpit.
import { Alert, CircularProgress, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material';
import { textOf, type ColumnsOfAKind, type DevShellState } from './generated/shared';

function TableOfAKind({ columns, testId, language, noFunction }: { columns: ColumnsOfAKind; testId: string; language: string; noFunction: 'noUserTaskList' | 'noWorkflowList' }) {
  if (columns.status === 'no-function') {
    return <Alert severity="info" data-testid={testId}>{textOf(noFunction, language)}</Alert>;
  }
  const { table } = columns;
  return (
    <Table size="small" data-testid={testId}>
      <TableHead>
        <TableRow>
          <TableCell>{textOf('titleOfTheEntry', language)}</TableCell>
          {table.columns.map((column) => (
            <TableCell key={column.path} data-path={column.path}>
              {column.title} ({column.path})
            </TableCell>
          ))}
        </TableRow>
      </TableHead>
      <TableBody>
        {table.rows.map((row) => (
          <TableRow key={row.id} data-entry={row.id}>
            <TableCell component="th" scope="row">
              {row.title}
            </TableCell>
            {row.cells === undefined ? (
              <TableCell colSpan={Math.max(table.columns.length, 1)} data-no-columns="true">
                {textOf('noColumnsForTheEntry', language)}
              </TableCell>
            ) : (
              row.cells.map((cell, index) =>
                'text' in cell ? (
                  <TableCell key={table.columns[index].path}>{cell.text}</TableCell>
                ) : (
                  <TableCell key={table.columns[index].path} data-has-no-value="true" sx={{ color: 'text.secondary', fontStyle: 'italic', backgroundColor: 'action.hover' }}>
                    {textOf('noValue', language)}
                  </TableCell>
                ),
              )
            )}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export function ColumnsPage({ state }: { state: DevShellState }) {
  const page = state.columnsPage;
  const language = state.language;
  if (!page || page.status === 'loading') {
    return <CircularProgress aria-label="loading" />;
  }
  if (page.status === 'no-user') {
    return <Alert severity="info">{textOf('chooseAUser', language)}</Alert>;
  }
  return (
    <div>
      <Typography variant="h6" component="h2">
        {textOf('userTasks', language)}
      </Typography>
      <TableOfAKind columns={page.userTasks} testId="columns-of-user-tasks" language={language} noFunction="noUserTaskList" />
      <Typography variant="h6" component="h2">
        {textOf('cases', language)}
      </Typography>
      <TableOfAKind columns={page.workflows} testId="columns-of-cases" language={language} noFunction="noWorkflowList" />
    </div>
  );
}
