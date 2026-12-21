import { useEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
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

const focusableElements = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

// The element after the name in the order of the keyboard, so the focus goes on there when it
// leaves the overview. The overview itself is in a portal at the end of the page.
function elementAfter(name: HTMLElement) {
  const container = name.closest('nav') ?? document.body;
  const elements = [...container.querySelectorAll<HTMLElement>(focusableElements)];
  return elements[elements.indexOf(name) + 1];
}

// The name of the user in the menu. The overview of roles and rights opens below it, aligned to
// its right edge: on mouse-over, when the name gets the focus, and on a tap on a touch screen. It
// answers why the user may do something, or why not.
export function NameWithRightsOverview({ user }: { user: User }) {
  const texts = useTexts();
  const [name, setName] = useState<HTMLElement | null>(null);
  const overview = useRef<HTMLDivElement>(null);
  const [isOpen, setOpen] = useState(false);
  const [rights, setRights] = useState<StateOfTheRights>({ loading: true });
  const closing = useRef<number | undefined>(undefined);
  // A tap opens and closes the overview by the click. The focus a tap gives the name, and the
  // mouse-over a tap pretends, must not open it a moment before.
  const lastPointerWasTouch = useRef(false);
  // The focus goes back to the name after `Escape` or `Shift+Tab` in the overview. That focus must
  // not open the overview again.
  const focusComesBackFromTheOverview = useRef(false);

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
  const close = () => {
    window.clearTimeout(closing.current);
    setOpen(false);
  };
  const closeSoon = () => {
    window.clearTimeout(closing.current);
    closing.current = window.setTimeout(() => setOpen(false), delayBeforeClosing);
  };
  const isInside = (element: EventTarget | null) =>
    element instanceof Node && (!!name?.contains(element) || !!overview.current?.contains(element));

  // A tap outside the name and the overview closes it.
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const closeOnATapOutside = (event: PointerEvent) => {
      if (event.pointerType === 'touch' && !isInside(event.target)) {
        close();
      }
    };
    document.addEventListener('pointerdown', closeOnATapOutside);
    return () => document.removeEventListener('pointerdown', closeOnATapOutside);
  });

  const openOnMouseOver = (event: ReactPointerEvent<HTMLElement>) => event.pointerType === 'mouse' && open();
  const closeOnMouseLeave = (event: ReactPointerEvent<HTMLElement>) => event.pointerType === 'mouse' && closeSoon();
  const closeWhenTheFocusLeavesBoth = (event: FocusEvent<HTMLElement>) => !isInside(event.relatedTarget) && close();
  const closeOnEscape = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Escape' && isOpen) {
      // Only the overview closes, not the menu around it.
      event.stopPropagation();
      close();
      focusComesBackFromTheOverview.current = true;
      name?.focus();
    }
  };

  return (
    <>
      <Typography
        ref={setName}
        component="span"
        tabIndex={0}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onPointerEnter={openOnMouseOver}
        onPointerLeave={closeOnMouseLeave}
        onPointerDown={(event) => {
          lastPointerWasTouch.current = event.pointerType === 'touch';
        }}
        onClick={() => lastPointerWasTouch.current && (isOpen ? close() : open())}
        onFocus={() => {
          if (!focusComesBackFromTheOverview.current && !lastPointerWasTouch.current) {
            open();
          }
          focusComesBackFromTheOverview.current = false;
        }}
        onBlur={closeWhenTheFocusLeavesBoth}
        onKeyDown={(event) => {
          closeOnEscape(event);
          // The overview is not next in the page, so the name hands the focus on to it.
          if (event.key === 'Tab' && !event.shiftKey && isOpen) {
            event.preventDefault();
            overview.current?.focus();
          }
        }}
        sx={{ cursor: 'default', borderRadius: 1, '&:focus-visible': { outline: 2, outlineColor: 'primary.main', outlineStyle: 'solid' } }}
      >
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
          ref={overview}
          role="dialog"
          aria-label={texts('rights.title')}
          tabIndex={-1}
          elevation={8}
          onPointerEnter={openOnMouseOver}
          onPointerLeave={closeOnMouseLeave}
          onBlur={closeWhenTheFocusLeavesBoth}
          onKeyDown={(event) => {
            closeOnEscape(event);
            // The overview holds no control. So the focus goes back to the name, or on to the
            // element after the name, and the overview closes on the way.
            if (event.key === 'Tab' && name) {
              event.preventDefault();
              const next = event.shiftKey ? name : elementAfter(name);
              if (event.shiftKey) {
                focusComesBackFromTheOverview.current = true;
              }
              close();
              next?.focus();
            }
          }}
          sx={{ maxHeight: '66vh', overflowY: 'auto', maxWidth: 'min(560px, 90vw)', padding: 2, outline: 'none' }}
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
