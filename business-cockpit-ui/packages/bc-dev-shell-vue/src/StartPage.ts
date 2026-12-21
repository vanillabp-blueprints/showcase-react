// The start page of the dev shell: the choice of the workflow module, a way to each part, each
// extension point, each page of `devShellPages` and the page of the columns.
import { defineComponent, h, type Component, type PropType, type VNode } from 'vue';
import { VAlert, VList, VListItem, VSelect } from 'vuetify/components';
import { extensionPointsOf, textOf, titleOfThePage, type DevShell, type DevShellState, type ExtensionPoint } from './generated/shared';

type VueDevShell = DevShell<Component>;

function linkInTheShell(shell: VueDevShell, path: string, text: string, testId?: string): VNode {
  return h(
    'a',
    {
      href: path,
      'data-testid': testId,
      onClick: (event: Event) => {
        event.preventDefault();
        shell.navigate(path);
      },
    },
    text,
  );
}

function choiceOfTheModule(shell: VueDevShell, state: DevShellState): VNode | null {
  const modules = state.startPage?.modules;
  if (modules === undefined) return null;
  if (modules.length === 0) return h(VAlert, { type: 'info', 'data-testid': 'no-module-seen' }, () => textOf('noModuleSeen', state.language));
  const ids = modules.map((module) => module.id);
  return h(VSelect, {
    'data-testid': 'module-choice',
    style: { maxWidth: '320px' },
    density: 'compact',
    label: textOf('workflowModule', state.language),
    items: ids,
    // The choice is empty while the chosen module is not one the user sees.
    modelValue: ids.includes(state.chosenModuleId) ? state.chosenModuleId : null,
    'onUpdate:modelValue': (chosen: string) => shell.chooseModule(chosen),
  });
}

function wayToThePart(shell: VueDevShell, state: DevShellState, name: string): VNode | string {
  const way = state.startPage?.waysToTheParts[name];
  if (way?.kind === 'page') return linkInTheShell(shell, way.path, name);
  if (!way) return name;
  return `${name}: ${textOf(way.kind === 'header' ? 'partInTheHeader' : 'partNotShown', state.language)}`;
}

function wayToTheExtensionPoint(shell: VueDevShell, state: DevShellState, point: ExtensionPoint): VNode | string {
  const path = point === 'userTaskPage' ? state.startPage?.newestUserTaskPath : point === 'workflowPage' ? state.startPage?.newestWorkflowPath : undefined;
  return path ? linkInTheShell(shell, path, textOf(point, state.language)) : textOf(point, state.language);
}

export const StartPage = defineComponent({
  props: {
    shell: { type: Object as PropType<VueDevShell>, required: true },
    state: { type: Object as PropType<DevShellState>, required: true },
  },
  setup(props) {
    return () => {
      const { shell, state } = props;
      const language = state.language;
      const devShellPages = shell.options.devShellPages ?? [];
      return h('div', [
        state.chosenUserId === undefined ? h(VAlert, { type: 'info' }, () => textOf('chooseAUser', language)) : choiceOfTheModule(shell, state),
        h('h2', textOf('partsOfTheModule', language)),
        h(VList, { 'data-testid': 'parts-of-the-module' }, () =>
          Object.keys(shell.options.componentsByName).map((name) => h(VListItem, { key: name, 'data-part': name }, () => wayToThePart(shell, state, name))),
        ),
        h('h2', textOf('extensionPoints', language)),
        h(VList, { 'data-testid': 'extension-points' }, () =>
          extensionPointsOf(shell.options).map((point) => h(VListItem, { key: point, 'data-extension-point': point }, () => wayToTheExtensionPoint(shell, state, point))),
        ),
        devShellPages.length > 0 ? h('h2', textOf('pagesOfTheDevShell', language)) : null,
        devShellPages.length > 0
          ? h(VList, { 'data-testid': 'dev-shell-pages' }, () =>
              devShellPages.map((page) => h(VListItem, { key: page.id }, () => linkInTheShell(shell, `/dev-shell-pages/${page.id}`, titleOfThePage(page, language)))),
            )
          : null,
        linkInTheShell(shell, '/columns', textOf('columnsOfTheLists', language), 'link-to-the-columns'),
      ]);
    };
  },
});
