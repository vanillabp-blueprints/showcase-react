import { useCallback } from 'react';
import type { CurrentUser } from '@acme/bc-module-kit';
import type { User } from '../api/generated/official-gui-api';
import { useTexts } from '../i18n/i18n';
import { ModulePart, type ShowParts } from '../modules/ModulePart';

// The extension point `Header` (`Q-EXTENSION-POINTS`): every module the user may see is asked for
// its buttons. A module that names no header, or answers with nothing, adds nothing.
export function HeaderParts({ user }: { user: User }) {
  const texts = useTexts();
  const show = useCallback<ShowParts>((moduleHost, container) => moduleHost.showHeader(user as CurrentUser, container), [user]);
  return (
    <ModulePart
      show={show}
      label={texts('header.partsOfTheModules')}
      testId="header-parts"
      sx={{ display: 'flex', alignItems: 'center', gap: 1 }}
    />
  );
}
