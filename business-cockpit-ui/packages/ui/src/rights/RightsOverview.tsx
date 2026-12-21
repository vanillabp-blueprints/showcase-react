import { useEffect, useRef, useState } from 'react';
import {
  Box,
  Paper,
  Popper,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import type { User } from '../api/generated/official-gui-api';
import type { GroupHierarchyOfUser as AnswerOfTheCockpit } from '../api/generated/cockpit-gui-api';
import { UserRightsApi } from '../api/clients';
import { useTexts } from '../i18n/i18n';
import { UserBadge } from '../menu/UserBadge';
import { tablesOfRights, type TableOfRights } from './rightsRows';

const userRights = new UserRightsApi();

// The answer is asked on the first mouse-over, not when the application starts, and kept until the
// page is loaded again. A request that failed is forgotten, so the next mouse-over asks again.
let answerOfTheCockpit: Promise<AnswerOfTheCockpit> | undefined;

function askForTheRightsOnce() {
  answerOfTheCockpit ??= userRights.getGroupHierarchyOfCurrentUser().catch((error: unknown) => {
    answerOfTheCockpit = undefined;
    throw error;
  });
  return answerOfTheCockpit;
}

type StateOfTheRights = { loading: true } | { loading: false; tables: TableOfRights[] };

// The mouse needs a moment to cross from the name into the overview. Closing at once would close
// the overview on the way.
const delayBeforeClosing = 150;

// The name of the user in the menu. On mouse-over the overview of roles and rights opens below
// it, aligned to its right edge. It answers why the user may do something, or why not.
export function NameWithRightsOverview({ user }: { user: User }) {
  const texts = useTexts();
  const [name, setName] = useState<HTMLElement | null>(null);
  const [isOpen, setOpen] = useState(false);
  const [rights, setRights] = useState<StateOfTheRights>({ loading: true });
  const closing = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(closing.current), []);

  const open = () => {
    window.clearTimeout(closing.current);
    if (!isOpen) {
      setOpen(true);
      askForTheRightsOnce().then(
        (answer) => setRights({ loading: false, tables: tablesOfRights(answer) }),
        () => setRights({ loading: false, tables: [] }),
      );
    }
  };
  const closeSoon = () => {
    window.clearTimeout(closing.current);
    closing.current = window.setTimeout(() => setOpen(false), delayBeforeClosing);
  };

  return (
    <>
      <Typography ref={setName} component="span" onMouseEnter={open} onMouseLeave={closeSoon}>
        {user.displayShort ?? user.id}
      </Typography>
      <Popper
        open={isOpen}
        anchorEl={name}
        placement="bottom-end"
        // In a portal on the body. Inside the drawer of the menu, its scroll area would cut the
        // overview, and its sliding paper would move it away from the name.
        sx={{ zIndex: (theme) => theme.zIndex.modal + 1 }}
      >
        <Paper
          role="dialog"
          aria-label={texts('rights.title')}
          elevation={8}
          onMouseEnter={open}
          onMouseLeave={closeSoon}
          sx={{ maxHeight: '66vh', overflowY: 'auto', maxWidth: 'min(560px, 90vw)', padding: 2 }}
        >
          <RightsOverview user={user} rights={rights} />
        </Paper>
      </Popper>
    </>
  );
}

function RightsOverview({ user, rights }: { user: User; rights: StateOfTheRights }) {
  const texts = useTexts();
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <UserBadge user={user} />
      <Typography variant="h6" component="h2">
        {texts('rights.title')}
      </Typography>
      <Typography variant="body2">{texts('rights.explanation')}</Typography>
      {rights.loading && <Typography>{texts('rights.loading')}</Typography>}
      {!rights.loading && rights.tables.length === 0 && <Typography>{texts('rights.noneKnown')}</Typography>}
      {!rights.loading && rights.tables.map((table) => <TableOfOneModule key={table.workflowModuleId ?? ''} table={table} />)}
    </Box>
  );
}

// The names are ids and stay as they are. Only the titles and the kinds are translated.
function TableOfOneModule({ table: { workflowModuleId, rows } }: { table: TableOfRights }) {
  const texts = useTexts();
  const headingId = workflowModuleId && `rights-of-${workflowModuleId}`;
  return (
    <Box component="section" aria-labelledby={headingId}>
      {workflowModuleId && (
        <Typography id={headingId} variant="subtitle1" component="h3">
          {workflowModuleId}
        </Typography>
      )}
      <Table size="small" aria-label={workflowModuleId ?? texts('rights.organisation')}>
        <TableHead>
          <TableRow>
            <TableCell>{texts('rights.name')}</TableCell>
            <TableCell>{texts('rights.kind')}</TableCell>
            <TableCell>{texts('rights.givenBy')}</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map(({ name, kind, givenBy }) => (
            <TableRow key={`${name} ${givenBy ?? ''}`}>
              <TableCell>{name}</TableCell>
              <TableCell>{texts(kind === 'role' ? 'rights.role' : 'rights.right')}</TableCell>
              <TableCell>{givenBy ?? texts('rights.organisation')}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Box>
  );
}
