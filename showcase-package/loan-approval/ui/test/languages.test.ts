import { describe, expect, it } from 'vitest';
import { allTexts } from '../src/shared/texts';

/** The paths of all texts in a group, e.g. `fields.amount`. */
const pathsOf = (group: unknown, prefix = ''): string[] =>
  Object.entries(group as Record<string, unknown>).flatMap(([key, value]) =>
    typeof value === 'object' && value !== null ? pathsOf(value, `${prefix}${key}.`) : [`${prefix}${key}`],
  );

const valueAt = (group: unknown, path: string): unknown =>
  path.split('.').reduce((where, key) => (where as Record<string, unknown> | undefined)?.[key], group);

describe('AC-50 every text of the parts exists in English and in German', () => {
  const groups = Object.entries(allTexts) as [string, { en: unknown; de: unknown }][];

  it('has groups to check', () => {
    expect(groups.length).toBeGreaterThan(2);
  });

  it.each(groups)('group %s has the same keys in en and de', (_name, group) => {
    const english = pathsOf(group.en).sort();
    const german = pathsOf(group.de).sort();

    expect(german.filter((path) => !english.includes(path)), 'only in German').toEqual([]);
    expect(english.filter((path) => !german.includes(path)), 'missing in German').toEqual([]);
  });

  it.each(groups)('group %s has no empty text and no German text that is a copy of a long English text', (_name, group) => {
    for (const path of pathsOf(group.en)) {
      const english = valueAt(group.en, path);
      const german = valueAt(group.de, path);

      expect(typeof german, path).toBe(typeof english);
      if (typeof english === 'string') {
        expect(english.trim(), `en ${path}`).not.toBe('');
        expect((german as string).trim(), `de ${path}`).not.toBe('');
        if (english.length > 40) {
          expect(german, `de ${path} is still English`).not.toBe(english);
        }
      }
    }
  });
});

describe('AC-50 every column of the lists has a title in English and in German', () => {
  const processes = ['loan_approval', 'document_check', 'credit_check', 'overdraft_request'];

  it.each(processes)('the columns of the case list and the task list of %s', async (bpmnProcessId) => {
    const { workflowListColumns } = await import('../src/data/workflow-list');
    const { userTaskListColumns } = await import('../src/data/user-task-list');
    const columns = [
      ...((workflowListColumns({ bpmnProcessId } as never) as { title: { en: string; de: string } }[] | undefined) ?? []),
      ...((userTaskListColumns({ bpmnProcessId } as never) as { title: { en: string; de: string } }[] | undefined) ?? []),
    ];

    expect(columns.length).toBeGreaterThan(0);
    for (const { title } of columns) {
      expect(title.en.trim()).not.toBe('');
      expect(title.de.trim()).not.toBe('');
    }
  });
});
