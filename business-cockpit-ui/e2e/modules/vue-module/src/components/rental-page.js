// The page of a rental case, one Vue component per area. The body lists the open user tasks of the
// case the current user may work on, which it asks for with `getUserTasks`.
import { defineComponent, h, ref, watch } from 'vue';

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
        h(
          'ul',
          { 'data-testid': 'tasks-of-the-case', 'aria-busy': String(tasks.value === undefined) },
          (tasks.value ?? []).map((userTask) => h('li', { key: userTask.id, 'data-user-task-id': userTask.id }, userTask.title?.en)),
        ),
      ]);
  },
});
export const RentalInformation = section('information');
export const RentalActions = section('actions');
export const RentalPageAll = section('case-page-all');
