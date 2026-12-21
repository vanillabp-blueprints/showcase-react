// The dev shell in Vue with Vuetify: a bar with the dev shell's own controls, the header with the
// buttons of the module, and the page of the address.
import { computed, defineComponent, h, onBeforeUnmount, shallowRef, type Component, type PropType } from 'vue';
import { VAlert, VDialog, VProgressCircular, VSnackbar, VCard, VCardText, VToolbar, VBtn } from 'vuetify/components';
import { ColumnsPage } from './ColumnsPage';
import { StartPage } from './StartPage';
import { DevShell, textOf, translated, type DevShellOptions, type DevShellState, type PageOfAnEntry, type PartPlace } from './generated/shared';
import { ChoiceOfLanguage, ChoiceOfUser, EntryPicker } from './DevShellControls';
import { PartBox } from './PartBox';
import { vueRenderer } from './vueRenderer';

export type VueDevShellOptions = DevShellOptions<Component>;

type VueDevShell = DevShell<Component>;

const shellProps = {
  shell: { type: Object as PropType<VueDevShell>, required: true as const },
  state: { type: Object as PropType<DevShellState>, required: true as const },
};

function titleOfThePage(state: DevShellState): string {
  const page = state.page;
  if (page?.status !== 'ready') return '';
  return translated(page.kind === 'userTask' ? page.userTask.title : page.workflow.title, state.language);
}

// The application header of the cockpit, with the title of the open task or case and the buttons
// of the module, in the same boxes as the cockpit's.
const HeaderOfTheCockpit = defineComponent({
  props: shellProps,
  setup(props) {
    const properties = computed(() => ({ workflowModule: props.state.workflowModule, currentUser: props.state.currentUser, language: props.state.language }));
    const place: PartPlace = { area: 'all' };
    return () =>
      h('header', { class: 'bc-dev-shell-app-header', 'data-testid': 'cockpit-header' }, [
        h('div', { class: 'bc-dev-shell-toolbar' }, [
          h('span', { class: 'bc-dev-shell-title' }, props.shell.options.workflowModuleId),
          h('div', { class: 'bc-dev-shell-page-header-place', 'data-testid': 'page-header-place' }, titleOfThePage(props.state)),
          h(
            'div',
            { class: 'bc-dev-shell-header-parts' },
            props.state.headerButtons.map((button) => h(PartBox, { key: button.element, shell: props.shell, name: button.element, properties: properties.value, place })),
          ),
          h('span', props.state.currentUser?.displayShort ?? props.state.currentUser?.id),
        ]),
      ]);
  },
});

// A page of `devShellPages`, drawn by the dev shell itself and not in a shadow root: it is a tool
// of the developer. It gets the user chosen and the language.
const DevShellPageView = defineComponent({
  props: { ...shellProps, pageId: { type: String, required: true } },
  setup(props) {
    return () => {
      const page = props.shell.options.devShellPages?.find(({ id }) => id === props.pageId);
      if (!page) return h(VAlert, { type: 'warning' }, () => textOf('notFound', props.state.language));
      return h(page.component, { currentUser: props.state.currentUser, language: props.state.language });
    };
  },
});

const PageOfAnEntryView = defineComponent({
  props: { ...shellProps, page: { type: Object as PropType<PageOfAnEntry>, required: false } },
  setup(props) {
    const messages = computed(() => {
      const page = props.page;
      const areas = page?.status === 'ready' && page.parts.form === 'laid-out' ? Object.keys(page.parts.areas) : ['all'];
      return props.shell.messagesOfAPage(areas);
    });
    const data = computed(() => {
      const page = props.page;
      return page?.status === 'ready' ? (page.kind === 'userTask' ? { userTask: page.userTask } : { workflow: page.workflow }) : {};
    });
    const properties = computed(() => {
      const of = (area: string) => ({ ...data.value, area, language: props.state.language, currentUser: props.state.currentUser });
      return { all: of('all'), body: of('body'), information: of('information'), actions: of('actions') };
    });
    const places = computed(() => {
      const of = (area: string): PartPlace => ({ area, messages: messages.value });
      return { all: of('all'), body: of('body'), information: of('information'), actions: of('actions') };
    });
    const part = (area: 'all' | 'body' | 'information' | 'actions', name: string | undefined) =>
      name ? h(PartBox, { key: area, shell: props.shell, name, properties: properties.value[area], place: places.value[area] }) : null;
    return () => {
      const page = props.page;
      const language = props.state.language;
      if (!page || page.status === 'loading') return h(VProgressCircular, { indeterminate: true, 'aria-label': 'loading' });
      if (page.status === 'no-user') return h(VAlert, { type: 'info' }, () => textOf('chooseAUser', language));
      if (page.status === 'missing') return h(VAlert, { type: 'warning' }, () => textOf('notFound', language));
      if (page.problems.length > 0) return page.problems.map((problem) => h(VAlert, { key: problem, type: 'error', 'data-testid': 'dev-shell-note' }, () => problem));
      if (page.parts.form === 'none') return h(VAlert, { type: 'info' }, () => textOf('notTheModules', language));
      const partsByArea = page.parts.form === 'all-in-one' ? { all: page.parts.name } : page.parts.areas;
      return h(
        'div',
        { class: 'bc-dev-shell-areas', 'data-testid': 'dev-shell-areas' },
        Object.entries(partsByArea).map(([area, name]) => part(area as keyof typeof properties.value, name)),
      );
    };
  },
});

const Toasts = defineComponent({
  props: shellProps,
  setup(props) {
    return () =>
      props.state.toasts.map((toast, index) =>
        h(
          VSnackbar,
          {
            key: toast.id,
            modelValue: true,
            timeout: -1,
            color: toast.level,
            location: 'bottom',
            style: { marginBottom: `${index * 64}px` },
            'data-testid': 'dev-shell-toast',
            'data-level': toast.level,
            'data-sticky': String(toast.sticky),
          },
          {
            default: () => toast.text,
            actions: () => h(VBtn, { variant: 'text', onClick: () => props.shell.dismissToast(toast.id) }, () => textOf('close', props.state.language)),
          },
        ),
      );
  },
});

const DialogOfAPart = defineComponent({
  props: shellProps,
  setup(props) {
    const properties = computed(() => ({ data: props.state.dialog?.data, language: props.state.language, currentUser: props.state.currentUser }));
    const place = computed((): PartPlace => ({ area: 'dialog', dialogId: props.state.dialog?.id }));
    return () =>
      h(
        VDialog,
        { modelValue: props.state.dialog !== undefined, 'onUpdate:modelValue': (isOpen: boolean) => !isOpen && props.shell.dismissDialog(), width: 'auto' },
        () =>
          h(VCard, { 'data-testid': 'dev-shell-dialog' }, () =>
            h(VCardText, () => (props.state.dialog ? h(PartBox, { key: props.state.dialog.id, shell: props.shell, name: props.state.dialog.name, properties: properties.value, place: place.value }) : null)),
          ),
      );
  },
});

export const DevShellApp = defineComponent({
  name: 'DevShellApp',
  props: { options: { type: Object as PropType<VueDevShellOptions>, required: true } },
  setup(props) {
    const shell = new DevShell(props.options, vueRenderer);
    const state = shallowRef(shell.state);
    const stopListening = shell.subscribe(() => {
      state.value = shell.state;
    });
    onBeforeUnmount(stopListening);
    void shell.start();
    return () => {
      const current = state.value;
      if (current.stopNote) {
        return h(VAlert, { type: 'error', 'data-testid': 'dev-shell-stopped' }, () => current.stopNote);
      }
      const isPageOfAnEntry = current.route.page === 'userTask' || current.route.page === 'workflow';
      return h('div', { class: 'bc-dev-shell-frame' }, [
        h(VToolbar, { 'data-testid': 'dev-shell-bar', density: 'comfortable', style: { gap: '16px', padding: '0 16px' } }, () => [
          h(
            'a',
            {
              href: '/',
              'data-testid': 'dev-shell-start',
              onClick: (event: Event) => {
                event.preventDefault();
                shell.navigate('/');
              },
            },
            textOf('startPage', current.language),
          ),
          h(EntryPicker, { shell, state: current }),
          h(ChoiceOfUser, { shell, state: current }),
          h(ChoiceOfLanguage, { shell, state: current }),
        ]),
        h(HeaderOfTheCockpit, { shell, state: current }),
        h('div', { class: 'bc-dev-shell-content' }, [
          h('main', { class: 'bc-dev-shell-page', 'data-testid': 'dev-shell-page', 'data-page': current.route.page }, [
            current.route.page === 'start' ? h(StartPage, { shell, state: current }) : null,
            isPageOfAnEntry ? h(PageOfAnEntryView, { shell, state: current, page: current.page }) : null,
            current.route.page === 'columns' ? h(ColumnsPage, { state: current }) : null,
            current.route.page === 'devShellPage' ? h(DevShellPageView, { shell, state: current, pageId: current.route.pageId }) : null,
          ]),
        ]),
        h(Toasts, { shell, state: current }),
        h(DialogOfAPart, { shell, state: current }),
      ]);
    };
  },
});
