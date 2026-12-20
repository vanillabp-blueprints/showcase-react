import { describe, expect, it } from 'vitest';
import { columnsOfTheList, filterPathOf, fixedTaskColumns, sortPathOf } from './fixedColumns';

const moduleColumn = (path: string, priority: number, show = true) => ({ path, priority, show });

describe('COL-015 the columns of a list', () => {
  it('keeps every fixed column and drops a module column with the path of one', () => {
    const columns = columnsOfTheList(fixedTaskColumns, [moduleColumn('title', 1), moduleColumn('details.amount', 2)]);

    expect(columns.slice(0, fixedTaskColumns.length)).toEqual(fixedTaskColumns);
    expect(columns.map(({ path }) => path).filter((path) => path === 'title')).toHaveLength(1);
    expect(columns[fixedTaskColumns.length]).toEqual(moduleColumn('details.amount', 2));
  });

  it('puts the module columns after the fixed ones by priority and leaves out hidden ones', () => {
    const columns = columnsOfTheList(fixedTaskColumns, [
      moduleColumn('details.b', 20),
      moduleColumn('details.hidden', 1, false),
      moduleColumn('details.a', 10),
    ]);

    expect(columns.slice(fixedTaskColumns.length).map(({ path }) => path)).toEqual(['details.a', 'details.b']);
  });
});

describe('COL-021 the paths of the fixed columns', () => {
  it('are the paths the end-to-end test of COL-021 sends, in the order of Q-TASK-COLUMNS', () => {
    expect(fixedTaskColumns.map((column) => [sortPathOf(column, 'en'), filterPathOf(column, 'en')])).toEqual([
      ['id', 'id'],
      ['businessId', 'businessId'],
      ['workflowTitle.en', 'workflowTitle.en'],
      ['title.en', 'title.en'],
      ['dueDate', 'dueDate'],
      ['assignee.sort,assignee.id', 'assignee.fulltext'],
      ['candidateUsers.sort,candidateUsers.id', 'candidateUsers.fulltext'],
      ['note', 'note'],
      ['followUpDate', 'followUpDate'],
      ['endedAt', 'endedAt'],
    ]);
  });

  it('name the language of the user for a text per language', () => {
    const caseKind = fixedTaskColumns.find((column) => column.name === 'caseKind')!;

    expect(sortPathOf(caseKind, 'de')).toBe('workflowTitle.de');
  });
});
