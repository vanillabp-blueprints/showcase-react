// The shared test users. The end-to-end tests, the dev shells and the realm of the backend
// (`keycloak/realm.json`) use the same ids and groups.
//
// - `visitor` is in no group, so the cockpit lists no workflow module that names groups for them.
// - The other users come from `docker/dev-shell-simulator.yaml` of the Business Cockpit
//   blueprint applications. All blueprints report to the one cockpit, so a user that several
//   applications name gets the groups of all of them: `jane` is a loan officer in the header
//   extension, in risk assessment in the user task and in loan approval in the case details.
// - `officer` is the loan officer of the earlier blueprints, kept for the tests that use it.
//
// No group of the interview needs a user of its own: everybody sees the same screens, and there
// are no sub-lists.

export interface TestUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  groups: string[];
}

export const testUsers: TestUser[] = [
  { id: 'visitor', firstName: 'Vera', lastName: 'Visitor', email: 'visitor@acme.com', groups: [] },
  { id: 'officer', firstName: 'Oscar', lastName: 'Officer', email: 'officer@acme.com', groups: ['LOAN_OFFICERS'] },
  {
    id: 'jane',
    firstName: 'Jane',
    lastName: 'Doe',
    email: 'jane@doe.com',
    groups: ['LOAN_OFFICERS', 'RISK_ASSESSMENT', 'LOAN_APPROVAL'],
  },
  { id: 'mary', firstName: 'Mary', lastName: 'Doe', email: 'mary@doe.com', groups: ['LOAN_APPROVAL_USERS'] },
  { id: 'john', firstName: 'John', lastName: 'Doe', email: 'john@doe.com', groups: ['CUSTOMER_SERVICE'] },
];

export function testUserById(userId: string | undefined) {
  return testUsers.find((user) => user.id === userId);
}
