// The page `/columns`: the columns the module returns for the first block of user tasks and of
// cases, one table each. Nothing else draws them in the dev shell, so a wrong `path` shows here
// as a marked empty cell and not first in the cockpit.
import { defineComponent, h, type PropType, type VNode } from 'vue';
import { VAlert, VProgressCircular, VTable } from 'vuetify/components';
import { textOf, type ColumnsOfAKind, type DevShellState } from './generated/shared';

function tableOfAKind(columns: ColumnsOfAKind, testId: string, language: string, noFunction: 'noUserTaskList' | 'noWorkflowList'): VNode {
  if (columns.status === 'no-function') {
    return h(VAlert, { type: 'info', 'data-testid': testId }, () => textOf(noFunction, language));
  }
  const { table } = columns;
  return h(VTable, { density: 'compact', 'data-testid': testId }, () => [
    h('thead', [h('tr', [h('th', textOf('titleOfTheEntry', language)), ...table.columns.map((column) => h('th', { key: column.path, 'data-path': column.path }, `${column.title} (${column.path})`))])]),
    h(
      'tbody',
      table.rows.map((row) =>
        h('tr', { key: row.id, 'data-entry': row.id }, [
          h('th', { scope: 'row' }, row.title),
          ...(row.cells === undefined
            ? [h('td', { colspan: Math.max(table.columns.length, 1), 'data-no-columns': 'true' }, textOf('noColumnsForTheEntry', language))]
            : row.cells.map((cell, index) =>
                'text' in cell
                  ? h('td', { key: table.columns[index].path }, cell.text)
                  : h('td', { key: table.columns[index].path, 'data-has-no-value': 'true', style: { fontStyle: 'italic', opacity: 0.7 } }, textOf('noValue', language)),
              )),
        ]),
      ),
    ),
  ]);
}

export const ColumnsPage = defineComponent({
  props: { state: { type: Object as PropType<DevShellState>, required: true } },
  setup(props) {
    return () => {
      const page = props.state.columnsPage;
      const language = props.state.language;
      if (!page || page.status === 'loading') return h(VProgressCircular, { indeterminate: true, 'aria-label': 'loading' });
      if (page.status === 'no-user') return h(VAlert, { type: 'info' }, () => textOf('chooseAUser', language));
      return h('div', [
        h('h2', textOf('userTasks', language)),
        tableOfAKind(page.userTasks, 'columns-of-user-tasks', language, 'noUserTaskList'),
        h('h2', textOf('cases', language)),
        tableOfAKind(page.workflows, 'columns-of-cases', language, 'noWorkflowList'),
      ]);
    };
  },
});
