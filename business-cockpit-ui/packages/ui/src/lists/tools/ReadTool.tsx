import DraftsIcon from '@mui/icons-material/Drafts';
import MarkEmailUnreadIcon from '@mui/icons-material/MarkEmailUnread';
import { useTexts } from '../../i18n/i18n';
import { Tool } from '../ListToolbar';

// The two tools that mark the selected rows as read, which takes the bold away, or as unread.
export function ReadTools({ isDisabled, markAsRead }: { isDisabled: boolean; markAsRead: (isRead: boolean) => void }) {
  const texts = useTexts();
  return (
    <>
      <Tool label={texts('tools.markAsRead')} icon={<DraftsIcon />} isDisabled={isDisabled} onClick={() => markAsRead(true)} />
      <Tool label={texts('tools.markAsUnread')} icon={<MarkEmailUnreadIcon />} isDisabled={isDisabled} onClick={() => markAsRead(false)} />
    </>
  );
}
