import { Avatar, Tooltip } from '@mui/material';
import type { User } from '../api/generated/official-gui-api';
import { useTexts } from '../i18n/i18n';

// The initials of the long form of the name, or of the user id without one: the first letter of
// the first and of the last word, for example `MD` for "Mary Doe" and `J` for "john".
export function initialsOf(user: User) {
  const words = (user.display || user.id).split(/[\s._-]+/).filter(Boolean);
  const firstAndLast = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  return firstAndLast.map((word) => word[0].toUpperCase()).join('');
}

// The round badge of the user at the top of the menu. On mouse-over it shows the long form of the
// name, the user id and the email address.
export function UserBadge({ user }: { user: User }) {
  const texts = useTexts();
  const details = (
    <>
      {user.display && <div>{user.display}</div>}
      <div>{texts('menu.userId', { id: user.id })}</div>
      <div>{user.email ? texts('menu.email', { email: user.email }) : texts('menu.noEmail')}</div>
    </>
  );
  return (
    <Tooltip title={details}>
      <Avatar aria-label={initialsOf(user)} sx={{ bgcolor: 'primary.main' }}>
        {initialsOf(user)}
      </Avatar>
    </Tooltip>
  );
}
