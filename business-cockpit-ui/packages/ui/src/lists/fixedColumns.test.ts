import { describe, expect, it } from 'vitest';
import { columnsOfTheList, fixedTaskColumns, sortPathOf } from './fixedColumns';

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

describe('COL-021 the sort path of a fixed column', () => {
  it('names the language for a text per language and the sort field for a person', () => {
    const byName = (name: string) => fixedTaskColumns.find((column) => column.name === name)!;

    expect(sortPathOf(byName('caseKind'), 'de')).toBe('workflowTitle.de');
    expect(sortPathOf(byName('title'), 'en')).toBe('title.en');
    expect(sortPathOf(byName('assignee'), 'en')).toBe('assignee.sort,assignee.id');
    expect(sortPathOf(byName('due'), 'en')).toBe('dueDate');
  });
});
