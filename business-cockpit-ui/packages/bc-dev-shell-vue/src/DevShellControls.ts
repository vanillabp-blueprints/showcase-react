// The dev shell's own controls: the drop-down of the user tasks and cases, the choice of the user
// and the choice of the language. They sit in the bar above the page, and none of their styles
// reach into a part.
import { defineComponent, h, ref, watch, type Component, type PropType } from 'vue';
import { VAutocomplete, VBtn, VBtnToggle, VListItem, VSelect } from 'vuetify/components';
import { languagesOfTheCockpit, textOf, type DevShell, type DevShellState, type EntryChoice, type EntryKind } from './generated/shared';

const shellProps = {
  shell: { type: Object as PropType<DevShell<Component>>, required: true as const },
  state: { type: Object as PropType<DevShellState>, required: true as const },
};

const noUser = '---';

export const EntryPicker = defineComponent({
  props: shellProps,
  setup(props) {
    const isOpen = ref(false);
    const text = ref('');
    const entries = ref<EntryChoice[]>([]);
    const hasMore = ref(false);
    let blockNumber = 0;
    let request = 0;

    const loadTheFirstBlock = async () => {
      if (!isOpen.value || props.state.chosenUserId === undefined) return;
      const thisRequest = ++request;
      try {
        const block = await props.shell.findEntries(props.state.entryKind, text.value ?? '', 0);
        if (thisRequest !== request) return;
        entries.value = block.entries;
        hasMore.value = block.hasMore;
        blockNumber = 0;
      } catch (error) {
        console.error('The simulator does not list the entries', error);
      }
    };
    watch(() => [isOpen.value, text.value, props.state.entryKind, props.state.chosenUserId, props.state.language], loadTheFirstBlock);

    const loadTheNextBlock = async () => {
      const block = await props.shell.findEntries(props.state.entryKind, text.value ?? '', blockNumber + 1);
      entries.value = [...entries.value, ...block.entries];
      hasMore.value = block.hasMore;
      blockNumber += 1;
    };

    return () => {
      const language = props.state.language;
      return [
        h(
          VBtnToggle,
          {
            modelValue: props.state.entryKind,
            mandatory: true,
            density: 'compact',
            'onUpdate:modelValue': (kind: unknown) => props.shell.chooseEntryKind(kind as EntryKind),
          },
          () => [h(VBtn, { value: 'userTask' }, () => textOf('userTasks', language)), h(VBtn, { value: 'workflow' }, () => textOf('cases', language))],
        ),
        h(
          VAutocomplete,
          {
            'data-testid': 'entry-picker',
            style: { width: '360px', flex: 'none' },
            density: 'compact',
            hideDetails: true,
            label: textOf('pickAnEntry', language),
            items: entries.value,
            itemTitle: 'title',
            itemValue: 'id',
            returnObject: true,
            noFilter: true,
            modelValue: null,
            search: text.value,
            menu: isOpen.value,
            noDataText: textOf('noEntries', language),
            'onUpdate:search': (typed: string) => {
              text.value = typed ?? '';
            },
            'onUpdate:menu': (open: boolean) => {
              isOpen.value = open;
            },
            'onUpdate:modelValue': (chosen: EntryChoice | null) => {
              if (!chosen) return;
              text.value = '';
              props.shell.openEntry(chosen);
            },
          },
          {
            'append-item': () =>
              hasMore.value ? h(VListItem, { role: 'option', onClick: () => void loadTheNextBlock() }, () => textOf('more', language)) : null,
          },
        ),
      ];
    };
  },
});

export const ChoiceOfUser = defineComponent({
  props: shellProps,
  setup(props) {
    return () =>
      h(VSelect, {
        'data-testid': 'user-choice',
        style: { width: '200px', flex: 'none' },
        density: 'compact',
        hideDetails: true,
        label: textOf('user', props.state.language),
        items: [{ title: textOf('noUser', props.state.language), value: noUser }, ...props.state.users.map((user) => ({ title: user.id, value: user.id }))],
        modelValue: props.state.chosenUserId ?? noUser,
        'onUpdate:modelValue': (userId: string) => void props.shell.chooseUser(userId === noUser ? undefined : userId),
      });
  },
});

export const ChoiceOfLanguage = defineComponent({
  props: shellProps,
  setup(props) {
    return () =>
      h(VSelect, {
        'data-testid': 'language-choice',
        style: { width: '120px', flex: 'none' },
        density: 'compact',
        hideDetails: true,
        label: textOf('language', props.state.language),
        items: [...languagesOfTheCockpit],
        modelValue: props.state.language,
        'onUpdate:modelValue': (language: string) => props.shell.chooseLanguage(language),
      });
  },
});
