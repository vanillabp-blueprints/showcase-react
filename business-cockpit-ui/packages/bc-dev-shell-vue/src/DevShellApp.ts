// The dev shell in Vue with Vuetify: a bar with the dev shell's own controls, the header with the
// buttons of the module, and the page of the address.
import { computed, defineComponent, h, onBeforeUnmount, shallowRef, type Component, type PropType } from 'vue';
import { VAlert, VDialog, VList, VListItem, VProgressCircular, VSnackbar, VCard, VCardText, VToolbar, VBtn } from 'vuetify/components';
import { DevShell, textOf, type DevShellOptions, type DevShellState, type PageOfAnEntry, type PartPlace } from './generated/shared';
import { ChoiceOfLanguage, ChoiceOfUser, EntryPicker } from './DevShellControls';
import { PartBox } from './PartBox';
import { vueRenderer } from './vueRenderer';

export type VueDevShellOptions = DevShellOptions<Component>;

type VueDevShell = DevShell<Component>;

const shellProps = {
  shell: { type: Object as PropType<VueDevShell>, required: true as const },
  state: { type: Object as PropType<DevShellState>, required: true as const },
};

const HeaderOfTheCockpit = defineComponent({
  props: shellProps,
  setup(props) {
    const properties = computed(() => ({ workflowModule: props.state.workflowModule, currentUser: props.state.currentUser, language: props.state.language }));
    const place: PartPlace = { area: 'header' };
    return () =>
      h(
        'header',
        { 'data-testid': 'cockpit-header', style: { display: 'flex', gap: '8px', padding: '8px' } },
        props.state.headerButtons.map((button) => h(PartBox, { key: button.element, shell: props.shell, name: button.element, properties: properties.value, place })),
      );
  },
});

const StartPage = defineComponent({
  props: shellProps,
  setup(props) {
    return () =>
      h('div', { style: { padding: '16px' } }, [
        props.state.chosenUserId === undefined ? h(VAlert, { type: 'info' }, () => textOf('chooseAUser', props.state.language)) : null,
        h('h2', textOf('partsOfTheModule', props.state.language)),
        h(VList, { 'data-testid': 'parts-of-the-module' }, () => Object.keys(props.shell.options.componentsByName).map((name) => h(VListItem, { key: name }, () => name))),
      ]);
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
      name ? h(PartBox, { shell: props.shell, name, properties: properties.value[area], place: places.value[area] }) : null;
    return () => {
      const page = props.page;
      const language = props.state.language;
      if (!page || page.status === 'loading') return h(VProgressCircular, { indeterminate: true, 'aria-label': 'loading' });
      if (page.status === 'no-user') return h(VAlert, { type: 'info' }, () => textOf('chooseAUser', language));
      if (page.status === 'missing') return h(VAlert, { type: 'warning' }, () => textOf('notFound', language));
      if (page.problems.length > 0) return page.problems.map((problem) => h(VAlert, { key: problem, type: 'error', 'data-testid': 'dev-shell-note' }, () => problem));
      if (page.parts.form === 'none') return h(VAlert, { type: 'info' }, () => textOf('notTheModules', language));
      if (page.parts.form === 'all-in-one') return part('all', page.parts.name);
      const { body, information, actions } = page.parts.areas;
      return h('div', { style: { display: 'flex', gap: '16px' }, 'data-layout': 'laid-out' }, [
        h('div', { style: { flex: '1', overflow: 'auto' } }, [part('body', body)]),
        h('aside', { style: { width: '320px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' } }, [
          h('div', [part('information', information)]),
          h('div', [part('actions', actions)]),
        ]),
      ]);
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
      const isPageOfAnEntry = current.route.page === 'userTask' || current.route.page === 'workflow';
      return h('div', { class: 'bc-dev-shell' }, [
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
        h('main', { 'data-testid': 'dev-shell-page', 'data-page': current.route.page }, [
          current.route.page === 'start' ? h(StartPage, { shell, state: current }) : null,
          isPageOfAnEntry ? h(PageOfAnEntryView, { shell, state: current, page: current.page }) : null,
        ]),
        h(Toasts, { shell, state: current }),
        h(DialogOfAPart, { shell, state: current }),
      ]);
    };
  },
});
