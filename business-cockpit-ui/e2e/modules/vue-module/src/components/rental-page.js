// The page of a rental case, one Vue component per area. The body lists the open user tasks of the
// case the current user may work on, which it asks for with `getUserTasks`, and tells the actions
// with a message when the case is checked.
import { defineComponent, h, onBeforeUnmount, ref, watch } from 'vue';

const section = (testId) => ({ workflow, area }) => h('section', { 'data-testid': testId, 'data-area': area }, workflow?.title?.en);

export const RentalBody = defineComponent({
  inheritAttrs: false,
  setup(_, { attrs }) {
    const tasks = ref();
    // Each update brings a new wrapper of the same case, so the tasks are asked once per case.
    watch(
      () => attrs.workflow?.id,
      (workflowId) => {
        if (!workflowId) return;
        attrs.workflow.getUserTasks(true, true).then(
          (userTasks) => (tasks.value = userTasks),
          () => (tasks.value = []),
        );
      },
      { immediate: true },
    );
    return () =>
      h('section', { 'data-testid': 'case-page', 'data-area': attrs.area }, [
        h('h2', attrs.workflow?.title?.en),
        h('button', { type: 'button', 'data-testid': 'complete', onClick: () => attrs.sendTo('actions', { complete: true }) }, 'Checked'),
        h(
          'ul',
          { 'data-testid': 'tasks-of-the-case', 'aria-busy': String(tasks.value === undefined) },
          (tasks.value ?? []).map((userTask) => h('li', { key: userTask.id, 'data-user-task-id': userTask.id }, userTask.title?.en)),
        ),
      ]);
  },
});
export const RentalInformation = section('information');
export const RentalActions = defineComponent({
  inheritAttrs: false,
  setup(_, { attrs }) {
    const isComplete = ref(false);
    const subscription = attrs.receiveMessage((message) => (isComplete.value = Boolean(message?.complete)));
    onBeforeUnmount(() => void subscription.unsubscribe().catch(() => undefined));
    return () =>
      h('section', { 'data-testid': 'actions', 'data-area': attrs.area }, [
        attrs.workflow?.title?.en,
        h('button', { type: 'button', 'data-testid': 'approve', disabled: !isComplete.value }, 'Approve'),
      ]);
  },
});
export const RentalPageAll = section('case-page-all');
