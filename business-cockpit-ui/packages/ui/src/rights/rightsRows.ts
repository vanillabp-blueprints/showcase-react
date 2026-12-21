import type { GroupHierarchyOfUser } from '../api/generated/cockpit-gui-api';

export type KindOfRow = 'role' | 'right';

/** One row of a table of the overview. `givenBy` is undefined for a group the organisation gives. */
export interface RowOfRights {
  name: string;
  kind: KindOfRow;
  givenBy?: string;
}

/** One table of the overview. The table of the organisation's groups has no module and no heading. */
export interface TableOfRights {
  workflowModuleId?: string;
  rows: RowOfRights[];
}

// Roles come before rights, and each part is in the alphabetical order of the name. The kind
// decides the order, so the names need no naming rule.
function inTheOrderOfTheOverview(first: RowOfRights, second: RowOfRights) {
  if (first.kind !== second.kind) {
    return first.kind === 'role' ? -1 : 1;
  }
  return first.name.localeCompare(second.name) || (first.givenBy ?? '').localeCompare(second.givenBy ?? '');
}

// Turns the answer of the cockpit into the tables of the overview. Each row shows one step only,
// so the user follows a right upwards, row by row, to a group the organisation gives.
export function tablesOfRights({ givenByOrganisation, modules }: GroupHierarchyOfUser): TableOfRights[] {
  const groupsOfTheOrganisation = new Set(givenByOrganisation);
  // The cockpit merges the hierarchies of all modules. So a target with an entry in any module
  // stands for more groups and rights, and it is a role in every table.
  const groupsWithAnEntry = new Set(modules.flatMap(({ entries }) => entries.map(({ group }) => group)));
  const kindOf = (target: string): KindOfRow => (groupsWithAnEntry.has(target) ? 'role' : 'right');

  const tablesOfModules = modules.map(({ workflowModuleId, entries }) => {
    const rowsOfTheOrganisation = entries
      .filter(({ group }) => groupsOfTheOrganisation.has(group))
      .map(({ group }): RowOfRights => ({ name: group, kind: 'role' }));
    // A target the organisation gives as well has its row with "Organisation" instead.
    const rowsOfTheTargets = entries.flatMap(({ group, targets }) => targets
      .filter((target) => !groupsOfTheOrganisation.has(target))
      .map((target): RowOfRights => ({ name: target, kind: kindOf(target), givenBy: group })));
    return { workflowModuleId, rows: [...rowsOfTheOrganisation, ...rowsOfTheTargets].sort(inTheOrderOfTheOverview) };
  });

  // A group of the organisation that no module has an entry for still shows, in a first table
  // without a heading. So every role the organisation gives shows at least once.
  const rowsOnlyOfTheOrganisation = givenByOrganisation
    .filter((group) => !groupsWithAnEntry.has(group))
    .map((group): RowOfRights => ({ name: group, kind: 'role' }))
    .sort(inTheOrderOfTheOverview);

  return [{ rows: rowsOnlyOfTheOrganisation }, ...tablesOfModules].filter(({ rows }) => rows.length > 0);
}
