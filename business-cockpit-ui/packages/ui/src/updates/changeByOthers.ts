import type { Person } from '../api/generated/official-gui-api';
import type { InitiatorKind } from '../api/generated/cockpit-gui-api';

interface WhoMadeTheChange {
  initiatorKind?: InitiatorKind;
  initiator?: string;
}

// The id of the other user who made the change of an update event, or undefined when nobody else
// did. The page decides from the event alone: reading the task or the case again would come too
// late, because a second change in between could have changed the initiator. A change by the
// workflow module (`SYSTEM`) or by the cockpit itself (`COCKPIT`) is nobody else's work.
export function otherUserWhoChanged({ initiatorKind, initiator }: WhoMadeTheChange, currentUserId: string): string | undefined {
  if (initiatorKind !== 'USER' || initiator === undefined || initiator === currentUserId) {
    return undefined;
  }
  return initiator;
}

// The name a toast shows for a user id: the short form of a person the page already has with that
// id, else the id itself. No endpoint is asked for the name.
export function shortNameOf(userId: string, personsOfThePage: Array<Person | undefined>): string {
  const person = personsOfThePage.find((known) => known?.id === userId);
  return person?.displayShort ?? userId;
}

// A change is the user's own when a user made it and that user is the current one. A change by the
// workflow module or by the cockpit is never the user's own.
export function isTheUsersOwnChange({ initiatorKind, initiator }: WhoMadeTheChange, currentUserId: string): boolean {
  return initiatorKind === 'USER' && initiator === currentUserId;
}
